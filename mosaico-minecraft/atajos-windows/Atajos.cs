using System;
using System.ComponentModel;
using System.Diagnostics;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

namespace GuiaDeMosaicos
{
    public static class Atajos
    {
        public static void Ejecutar(string archivo)
        {
            if (!File.Exists(archivo))
                throw new FileNotFoundException("No se encontró guia-de-mosaicos.html.", archivo);

            bool primero;
            using (var instancia = new Mutex(true, @"Local\GuiaDeMosaicos.Atajos", out primero))
            {
                if (!primero)
                {
                    MessageBox.Show("Los atajos ya están en el área de notificación de Windows. Abre la guía desde su icono.", "Guía de mosaicos");
                    return;
                }

                Application.EnableVisualStyles();
                using (var puente = new PuenteLocal())
                using (var teclas = new TeclasGlobales(puente.Enviar))
                using (var menu = new ContextMenuStrip())
                using (var icono = new NotifyIcon())
                {
                    string enlace = new Uri(Path.GetFullPath(archivo)).AbsoluteUri + "#atajos=" + puente.Codigo;
                    menu.Items.Add("Abrir guía", null, (s, e) => AbrirGuia(enlace));
                    menu.Items.Add("Copiar enlace de la guía", null, (s, e) => Clipboard.SetText(enlace));
                    menu.Items.Add("Cerrar atajos", null, (s, e) => Application.ExitThread());
                    icono.Icon = SystemIcons.Application;
                    icono.Text = "Atajos · Guía de mosaicos";
                    icono.ContextMenuStrip = menu;
                    icono.DoubleClick += (s, e) => AbrirGuia(enlace);
                    icono.Visible = true;
                    AbrirGuia(enlace);
                    Application.Run();
                    icono.Visible = false;
                }
            }
        }

        private static void AbrirGuia(string enlace)
        {
            const string userChoice = @"HKEY_CURRENT_USER\Software\Microsoft\Windows\Shell\Associations\UrlAssociations\https\UserChoice";
            string browser = Registry.GetValue(userChoice, "ProgId", "") as string;
            if (string.Equals(browser, "ChromeHTML", StringComparison.OrdinalIgnoreCase))
            {
                try
                {
                    IniciarNavegador("chrome.exe", enlace);
                    return;
                }
                catch (Win32Exception)
                {
                    // Edge is available on supported Windows installations even if Chrome was removed.
                }
            }
            try
            {
                IniciarNavegador("msedge.exe", enlace);
            }
            catch (Win32Exception)
            {
                Clipboard.SetText(enlace);
                MessageBox.Show("Abre el enlace copiado en Chrome o Edge para conectar los atajos.", "Guía de mosaicos");
            }
        }

        private static void IniciarNavegador(string ejecutable, string enlace)
        {
            Process.Start(new ProcessStartInfo(ejecutable, "\"" + enlace + "\"") { UseShellExecute = true });
        }
    }

    internal sealed class TeclasGlobales : NativeWindow, IDisposable
    {
        private const int WmHotkey = 0x0312;
        private const uint CtrlAltSinRepetir = 0x0001 | 0x0002 | 0x4000;
        private static readonly string[] Acciones = { "previous", "play", "repeat", "next" };
        private readonly Action<string> enviar;
        private int registradas;

        [DllImport("user32.dll", SetLastError = true)]
        private static extern bool RegisterHotKey(IntPtr window, int id, uint modifiers, uint key);

        [DllImport("user32.dll")]
        private static extern bool UnregisterHotKey(IntPtr window, int id);

        public TeclasGlobales(Action<string> enviar)
        {
            this.enviar = enviar;
            CreateHandle(new CreateParams { Caption = "Guía de mosaicos · atajos" });
            try
            {
                for (int id = 0; id < Acciones.Length; id++)
                {
                    if (!RegisterHotKey(Handle, id, CtrlAltSinRepetir, (uint)Keys.F7 + (uint)id))
                        throw new InvalidOperationException("Ctrl+Alt+F" + (7 + id) + " ya está en uso o Windows no permitió registrarlo.");
                    registradas++;
                }
            }
            catch
            {
                Dispose();
                throw;
            }
        }

        protected override void WndProc(ref Message mensaje)
        {
            if (mensaje.Msg == WmHotkey)
            {
                int id = mensaje.WParam.ToInt32();
                if (id >= 0 && id < Acciones.Length)
                    enviar(Acciones[id]);
                return;
            }
            base.WndProc(ref mensaje);
        }

        public void Dispose()
        {
            for (int id = 0; id < registradas; id++)
                UnregisterHotKey(Handle, id);
            registradas = 0;
            if (Handle != IntPtr.Zero)
                DestroyHandle();
        }
    }

    internal sealed class PuenteLocal : IDisposable
    {
        private const string Permisos = "Access-Control-Allow-Origin: null\r\n" +
            "Access-Control-Allow-Methods: GET, OPTIONS\r\nAccess-Control-Allow-Private-Network: true\r\n";
        private readonly TcpListener puerto = new TcpListener(IPAddress.Loopback, 0);
        private readonly object sync = new object();
        private readonly string ruta;
        private readonly System.Threading.Timer pulso;
        private TcpClient conectado;
        private bool cerrado;

        public string Codigo { get; private set; }

        public PuenteLocal()
        {
            var bytes = new byte[24];
            using (var rng = RandomNumberGenerator.Create())
                rng.GetBytes(bytes);
            string token = BitConverter.ToString(bytes).Replace("-", "").ToLowerInvariant();
            ruta = "/atajos/" + token;
            puerto.Start();
            Codigo = ((IPEndPoint)puerto.LocalEndpoint).Port.ToString(CultureInfo.InvariantCulture) + "." + token;
            pulso = new System.Threading.Timer(_ => Publicar(": pulso\n\n"), null, 15000, 15000);
            new Thread(Escuchar) { IsBackground = true, Name = "Guía de mosaicos · puente local" }.Start();
        }

        private void Escuchar()
        {
            while (true)
            {
                TcpClient cliente;
                try { cliente = puerto.AcceptTcpClient(); }
                catch (SocketException) { return; }
                catch (ObjectDisposedException) { return; }
                cliente.ReceiveTimeout = 1500;
                cliente.SendTimeout = 500;
                cliente.NoDelay = true;
                bool conservar = false;
                try { conservar = Conectar(cliente); }
                catch (IOException) { }
                catch (SocketException) { }
                finally { if (!conservar) cliente.Close(); }
            }
        }

        private bool Conectar(TcpClient cliente)
        {
            var stream = cliente.GetStream();
            // Read only a bounded HTTP header. This endpoint accepts no request bodies.
            byte[] buffer = new byte[8192];
            for (int i = 0; i < buffer.Length; i++)
            {
                int value = stream.ReadByte();
                if (value == -1) return false;
                buffer[i] = (byte)value;
                if (i < 3 || buffer[i - 3] != 13 || buffer[i - 2] != 10 || buffer[i - 1] != 13 || value != 10)
                    continue;

                string[] lineas = Encoding.ASCII.GetString(buffer, 0, i + 1).Split(new[] { "\r\n" }, StringSplitOptions.None);
                bool origenLocal = Array.Exists(lineas, linea => linea.StartsWith("Origin:", StringComparison.OrdinalIgnoreCase) && linea.Substring(7).Trim() == "null");
                if (!origenLocal) return false;

                if (lineas[0] == "OPTIONS " + ruta + " HTTP/1.1")
                {
                    Escribir(stream, "HTTP/1.1 204 No Content\r\n" + Permisos + "Connection: close\r\n\r\n");
                    return false;
                }
                if (lineas[0] != "GET " + ruta + " HTTP/1.1") return false;

                lock (sync)
                {
                    if (cerrado) return false;
                    Escribir(stream, "HTTP/1.1 200 OK\r\n" + Permisos + "Content-Type: text/event-stream\r\nCache-Control: no-store\r\nConnection: close\r\n\r\nretry: 1500\n: conectado\n\n");
                    Publicar("event: reemplazado\ndata: 1\n\n");
                    if (conectado != null) conectado.Close();
                    conectado = cliente;
                    return true;
                }
            }
            return false;
        }

        private static void Escribir(NetworkStream stream, string texto)
        {
            byte[] bytes = Encoding.ASCII.GetBytes(texto);
            stream.Write(bytes, 0, bytes.Length);
        }

        public void Enviar(string accion)
        {
            Publicar("data: " + accion + "\n\n");
        }

        private void Publicar(string mensaje)
        {
            lock (sync)
            {
                if (conectado == null) return;
                try { Escribir(conectado.GetStream(), mensaje); }
                catch (IOException)
                {
                    conectado.Close();
                    conectado = null;
                }
            }
        }

        public void Dispose()
        {
            lock (sync)
            {
                cerrado = true;
                pulso.Dispose();
                puerto.Stop();
                if (conectado != null) conectado.Close();
                conectado = null;
            }
        }
    }
}
