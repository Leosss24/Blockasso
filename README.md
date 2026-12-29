# Blockasso

Guía para construir mosaicos en Minecraft sin mods. Lee estructuras `.nbt` de Minecraft Java con alfombras, lana, hormigón o cemento de colores y dicta los bloques en castellano. El avance se guarda en el navegador.

## Abrir la guía

[Abrir Blockasso en la web](https://leosss24.github.io/Blockasso/). También puedes abrir `guia-de-mosaicos.html` en Chrome o Edge para usarlo sin conexión.

Puedes cargar un NBT o probar el mosaico incluido. La fila 1 es la de arriba y la columna 1 es la de la izquierda. Elige el intervalo y si quieres recorrer el dibujo por filas o columnas.

El NBT se procesa en el navegador y cada perfil de navegador guarda su propio avance.

**Continuar en zigzag** cambia de sentido al pasar a la siguiente línea. La vista **Progreso** muestra el mosaico formado por los bloques ya colocados. Puedes silenciar el dictado y seguir con el temporizador o avanzar a mano.

En **Fila** y **Columna**, las rachas de seis bloques o más se marcan con su longitud y su intervalo de posiciones. El total incluye los bloques que quedan fuera de la vista. La barra de la línea también marca las rachas que están más lejos.

Al avanzar a mano en zigzag, sigue la flecha resaltada. Durante el dictado, el audio avisa al terminar cada fila o columna y espera a que pulses **OK, continuar** o **Ctrl + Alt + F8**.

En **Recorrido** puedes configurar **Colores por tanda** y **Espera tras cada tanda**. Por ejemplo, con 3 colores y 2 segundos, la voz lee los tres seguidos y luego espera dos segundos. El avance se registra al terminar la tanda. Si pausas durante una tanda, el dictado vuelve a empezarla al reanudar. Las tandas terminan en el borde de la fila o columna.

En **Voz del dictado** puedes elegir entre Dora y Álex. Ambas voces neuronales en castellano funcionan sin conexión. Puedes escucharlas pulsando **Repetir color**. [Modelo Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M)

El selector de idioma de la cabecera cambia la interfaz y el dictado entre español e inglés. En inglés puedes elegir Heart o Michael. La preferencia se guarda en el navegador.

En **Avance**, abre **Marcar filas o columnas** para registrar bloques ya colocados. Puedes indicar una línea o una selección como `2, 5-8, 12`. Usa **Desmarcar** para corregir una selección. El selector de la cabecera cambia entre los modos claro y oscuro.

**Bloques pendientes**, dentro de **Avance**, muestra el total y los bloques que faltan de cada color en el NBT abierto. Las cantidades se actualizan con cada marca o corrección.

## Formas

En **2D**, ajusta el diámetro del círculo o semicírculo entre 10 y 501 bloques, o el radio del arco entre 5 y 250. Acerca o aleja el plano con la rueda o los botones de zoom. Arrastra para desplazarte y pulsa **Encuadrar** para volver a ver la figura completa. El ángulo inicial permite orientar el semicírculo o el arco, y la apertura define cuánto gira el arco.

En **3D** puedes generar esferas, domos, toros, conos, cilindros y pirámides con dimensiones independientes en X, Y y Z. Arrastra la vista 3D para girar la cámara y usa la rueda o los botones de zoom para acercarte. Pulsa **Restablecer** para recuperar el encuadre inicial. Elige un corte para ver el plano exacto. Los valores Y se cuentan desde la base.

La esfera indica el diámetro en cada eje. Los cilindros, conos y domos circulares indican los diámetros X y Z de la base y la altura Y. En el toroide, los diámetros X y Z se miden por el exterior.

En **Domo**, la base puede ser circular o tener 5, 6, 7, 8, 10 o 12 lados. En **Arcada** puedes repetir hasta diez arcos de medio punto, rebajados, ojivales o de herradura. Ajusta la anchura del hueco, la altura de los pilares, el grosor, el fondo y la separación. Con separación cero, los arcos comparten pilares. La altura de la curva de medio punto se calcula a partir de la anchura.

En **Columna decorativa** puedes elegir entre lisa, estriada, salomónica, cuadrada escalonada, octogonal, anillada y con ménsulas. Selecciona la base y el capitel por separado. El estilo salomónico también admite ajustar las vueltas de la espiral.

Las arcadas y columnas decorativas usan escaleras y losas para ajustar los perfiles a medio bloque. La guía indica si una losa va arriba o abajo y hacia dónde mira la cara entera de cada escalera. En **Usar escaleras y losas** puedes volver al diseño con bloques enteros.

En **Esfera**, la opción **Estrella de la Muerte** añade un rebaje circular. Ajusta el tamaño sobre el diámetro y la profundidad sobre el radio. Pulsa **Colocar hueco**, gira la esfera y haz clic donde quieras centrarlo.

El selector **Material** cambia el acabado del visor 3D con texturas pixeladas originales. En el plano, los colores permiten distinguir las piezas de construcción.

Cada tramo resaltado de la fila o columna elegida muestra su número de bloques en el plano. La **Guía de colocación** lista todos los tramos con sus coordenadas, incluso si al alejar el plano falta espacio para alguna cifra. Todas las posiciones empiezan en 1 dentro de la forma.

## Usar los atajos desde Minecraft

En Windows, extrae el proyecto completo y ejecuta `Abrir guia con atajos.cmd`. En el navegador, pulsa **Activar atajos** antes de volver al juego. El lanzador se queda en el área de notificación de Windows. Desde su icono puedes volver a abrir la guía o cerrar los atajos.

Si ya tenías avance en otro navegador, usa **Copiar enlace de la guía** en el menú del icono y abre el enlace allí.

| Teclas | Acción |
|---|---|
| Ctrl + Alt + F7 | Retroceder un bloque |
| Ctrl + Alt + F8 | Reproducir, pausar o confirmar |
| Ctrl + Alt + F9 | Repetir el color |
| Ctrl + Alt + F10 | Marcar el bloque y avanzar |

Retroceder o avanzar a mano pausa el recorrido. Repetir el color durante la reproducción reinicia el intervalo del bloque actual. El lanzador se comunica con la guía por una conexión local y funciona sin conexión a internet.

## Editar la guía

Los archivos de la interfaz están en `mosaico-minecraft`. Regenera con Node.js el HTML portable y `docs/index.html`, que GitHub Pages publica desde la rama `main`.

```powershell
node .\mosaico-minecraft\compilar.mjs
```

## Ejecutar las pruebas

Desde la raíz del repositorio, con Node.js 22.12 o posterior, instala las dependencias de desarrollo y Chromium para Playwright.

```sh
npm ci
npx playwright install --only-shell chromium
npm test
```

`npm run test:geometry` comprueba la geometría, los recuentos, los cortes y los HTML generados. `npm run test:browser` comprueba el mosaico y el visor en Chromium. Playwright compila la guía en memoria y la sirve en un puerto local para cada ejecución.
