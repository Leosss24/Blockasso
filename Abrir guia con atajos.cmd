@echo off
setlocal
set "MOSAICO_DIR=%~dp0"
powershell.exe -NoProfile -STA -WindowStyle Hidden -Command "$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Windows.Forms; try { $src=Join-Path $env:MOSAICO_DIR 'mosaico-minecraft/atajos-windows/Atajos.cs'; Add-Type -Path $src -ReferencedAssemblies 'System.Windows.Forms.dll','System.Drawing.dll'; [GuiaDeMosaicos.Atajos]::Ejecutar((Join-Path $env:MOSAICO_DIR 'guia-de-mosaicos.html')) } catch { [void][System.Windows.Forms.MessageBox]::Show($_.Exception.GetBaseException().Message, 'Guia de mosaicos'); exit 1 }"
