"use strict";

globalThis.BlockassoLanguage = (() => {
  const english = {
    // Header and appearance
    "Modo de Blockasso": "Blockasso mode", Mosaico: "Mosaic", Formas: "Shapes", Idioma: "Language",
    "Cambiar al modo claro": "Switch to light mode", "Cambiar al modo oscuro": "Switch to dark mode",
    Claro: "Light", Oscuro: "Dark", "Ver ejemplo": "Open example", "Abrir NBT": "Open NBT",
    // Mosaic viewer and progress
    "Mosaico de ejemplo": "Example mosaic", "Cargando mosaico…": "Loading mosaic…",
    "Vista del mosaico": "Mosaic view", Todo: "All", Fila: "Row", Columna: "Column", Progreso: "Progress",
    Filas: "Rows", Columnas: "Columns", "Por fila": "By row", "Por columna": "By column",
    "Imagen del mosaico": "Mosaic image", "Mosaico de bloques colocados": "Mosaic of placed blocks",
    "{width} columnas × {height} filas": "{width} columns × {height} rows",
    "Abre una estructura .nbt para ver el mosaico.": "Open an .nbt structure to see the mosaic.",
    "Saltar a un bloque de esta línea": "Jump to a block in this line",
    "Vista completa de la línea": "Full view of the line",
    "Bloque actual": "Current block", Colocado: "Placed", "Bloques colocados": "Placed blocks",
    "Los bloques colocados aparecerán aquí.": "Placed blocks will appear here.",
    "Pulsa un bloque para ir a él": "Click a block to jump to it",
    "Fila {row} · Columna {col}": "Row {row} · Column {col}", "Fila 1 · Columna 1": "Row 1 · Column 1",
    Avance: "Progress", "0 bloques colocados": "0 blocks placed", "{placed} de {total} bloques": "{placed} of {total} blocks",
    "Guardado en este navegador": "Saved in this browser", "Vuelve a abrir el NBT para retomar": "Reopen the NBT to resume",
    "El navegador no pudo guardar": "Could not save in this browser",
    "Bloques pendientes": "Blocks remaining", "Mosaico completado.": "Mosaic complete.",
    "Marcar filas o columnas": "Mark rows or columns", "Selección": "Selection", "Números o rangos": "Numbers or ranges",
    "Del 1 al {lines}. Puedes combinar números y rangos con comas.": "From 1 to {lines}. Separate numbers and ranges with commas.",
    "Marcar como hechas": "Mark as complete", Desmarcar: "Unmark",
    "1 bloque marcado.": "1 block marked.", "{count} bloques marcados.": "{count} blocks marked.",
    "1 bloque desmarcado.": "1 block unmarked.", "{count} bloques desmarcados.": "{count} blocks unmarked.",
    "Escribe números o rangos separados por comas, por ejemplo 1, 4-8.": "Enter comma-separated numbers or ranges, for example 1, 4-8.",
    "Selecciona números del 1 al {limit} y escribe los rangos de menor a mayor.": "Choose numbers from 1 to {limit} and enter ranges in ascending order.",
    // Route and playback
    Recorrido: "Route", "Dirección del recorrido": "Route direction", "Ir al bloque": "Go to block",
    "La fila 1 está arriba y la columna 1 a la izquierda.": "Row 1 is at the top and column 1 is on the left.",
    "Continuar en zigzag": "Continue in a zigzag", "De derecha a izquierda": "Right to left",
    "De izquierda a derecha": "Left to right", "De abajo arriba": "Bottom to top", "De arriba abajo": "Top to bottom",
    "Colores por tanda": "Colors per batch", "Intervalo entre colores": "Time between colors",
    "Espera tras cada tanda": "Pause after each batch", "Segundos entre colores": "Seconds between colors",
    "Segundos de espera tras cada tanda": "Seconds to wait after each batch",
    "En pausa": "Paused", "Siguiente bloque": "Next block", "Bloque anterior": "Previous block",
    "Reproducir": "Play", "Pausar": "Pause", "OK, continuar": "OK, continue", "Reproducción": "Playback",
    Dictando: "Reading colors", "En marcha": "Playing", "Esperando OK": "Waiting for confirmation",
    "Fin del recorrido": "End of route", "Línea completada": "Line complete",
    "Marcar y avanzar": "Mark and advance", "Marcar último bloque": "Mark last block",
    "Marcar y pasar a la siguiente fila": "Mark and go to the next row",
    "Marcar y pasar a la siguiente columna": "Mark and go to the next column",
    "Repetir color": "Repeat color", "Audio del dictado": "Spoken colors", "Voz del dictado": "Dictation voice",
    "Introduce un tiempo entre 1 y 120 segundos, en pasos de 0,1.": "Enter a time from 1 to 120 seconds, in increments of 0.1.",
    "Introduce un número entero de colores entre 1 y {max}.": "Enter a whole number of colors from 1 to {max}.",
    "No se pudo iniciar el audio. Comprueba el sonido del navegador y vuelve a activar el dictado.":
      "Could not start audio. Check your browser sound and turn spoken colors back on.",
    // Colors
    hueco: "empty", blanco: "white", naranja: "orange", magenta: "magenta", "azul claro": "light blue",
    amarillo: "yellow", "verde lima": "lime green", rosa: "pink", "gris oscuro": "dark gray", "gris claro": "light gray",
    cian: "cyan", morado: "purple", azul: "blue", "marrón": "brown", verde: "green", rojo: "red", negro: "black",
    "{count} {color}": "{count} {color} blocks",
    // NBT import
    "Leyendo el mosaico…": "Reading mosaic…", "El archivo supera el límite de 32 MB.": "The file exceeds the 32 MB limit.",
    "No se pudo leer el archivo NBT.": "Could not read the NBT file.",
    "El archivo está vacío o supera los 32 MB.": "The file is empty or exceeds 32 MB.",
    "La estructura supera los 32 MB al descomprimirla.": "The structure exceeds 32 MB when decompressed.",
    "El archivo NBT está incompleto.": "The NBT file is incomplete.",
    "El archivo NBT tiene demasiados niveles.": "The NBT file is nested too deeply.",
    "El archivo NBT contiene una lista no válida o demasiado grande.": "The NBT file contains an invalid or oversized list.",
    "El archivo contiene un tipo de dato NBT no válido.": "The file contains an invalid NBT data type.",
    "El archivo no es un NBT de estructura de Minecraft Java.": "The file is not a Minecraft Java structure NBT.",
    "Selecciona un .nbt de estructura de Minecraft Java que incluya bloques y una paleta.":
      "Choose a Minecraft Java structure .nbt file containing blocks and a palette.",
    "Las dimensiones de la estructura no son válidas o el mosaico es demasiado grande.":
      "The structure dimensions are invalid or the mosaic is too large.",
    "El archivo contiene un bloque sin posición o sin material válido.": "A block in the file is missing a position or a valid material.",
    "El archivo contiene bloques fuera de las dimensiones de la estructura.": "The file contains blocks outside the structure bounds.",
    "No se encontraron alfombras, lana, hormigón ni cemento de colores en la superficie del mosaico.":
      "No colored carpet, wool, concrete, or concrete powder was found on the mosaic surface.",
    "El archivo está dañado o este navegador no puede leer su formato NBT.": "The file is damaged or this browser cannot read its NBT format.",
    // Windows shortcuts
    "Atajos de Windows": "Windows shortcuts", "Atajos de teclado": "Keyboard shortcuts",
    "Actívalos antes de volver a Minecraft.": "Enable them before returning to Minecraft.", "Activar atajos": "Enable shortcuts",
    "Reproducir, pausar o confirmar": "Play, pause, or confirm",
    "Para usarlos desde Minecraft, abre la guía con el lanzador de Windows.": "To use them from Minecraft, open the guide with the Windows launcher.",
    "Atajos globales desconectados.": "Global shortcuts disconnected.", Desconectar: "Disconnect",
    "Conectando con el lanzador de Windows…": "Connecting to the Windows launcher…",
    "Atajos activos. Puedes volver a Minecraft.": "Shortcuts enabled. You can return to Minecraft.",
    "Los atajos están conectados a otra pestaña de la guía.": "Shortcuts are connected to another guide tab.",
    "Conexión interrumpida. Comprueba que el lanzador sigue abierto.": "Connection interrupted. Check that the launcher is still open.",
    // Shapes
    Forma: "Shape", "Dimensiones de la forma": "Shape dimensions", "Vista de la forma": "Shape view", "Tipo de forma": "Shape type",
    "Círculo": "Circle", "Semicírculo": "Semicircle", Arco: "Arc", Esfera: "Sphere", Domo: "Dome", Toro: "Torus",
    Cono: "Cone", Cilindro: "Cylinder", "Pirámide": "Pyramid", Plano: "Plan", "Vista 3D": "3D view",
    Arcada: "Arcade", "Columna decorativa": "Decorative column",
    "Estrella de la Muerte": "Death Star",
    "Hueco (% del diámetro)": "Dish size (% of diameter)", "Profundidad (% del radio)": "Depth (% of radius)",
    "Colocar hueco": "Place dish", "Gira la esfera y pulsa el punto donde quieres centrar el hueco.":
      "Rotate the sphere and click where you want the center of the dish.",
    "Base de la cúpula": "Dome base", Circular: "Circular",
    "5 lados": "5 sides", "6 lados": "6 sides", "7 lados": "7 sides", "8 lados": "8 sides", "10 lados": "10 sides", "12 lados": "12 sides",
    "Perfil del arco": "Arch profile", "Medio punto": "Round", Rebajado: "Segmental", Ojival: "Pointed", Herradura: "Horseshoe",
    "Anchura del hueco": "Opening width", "Altura de la curva": "Arch rise", "Altura de los pilares": "Pier height",
    "Grosor del arco": "Arch thickness", "Fondo en Z": "Depth along Z", "Número de arcos": "Number of arches",
    "Separación en X": "Gap along X", "Con separación 0, los arcos comparten pilares.": "Set the gap to 0 to share piers between arches.",
    "Estilo de columna": "Column style", Lisa: "Smooth", Estriada: "Fluted", "Salomónica": "Spiral",
    "Cuadrada escalonada": "Stepped square", "Vueltas de la espiral": "Spiral turns", "Base y capitel": "Base and capital",
    Octogonal: "Octagonal", Anillada: "Ringed", "Con ménsulas": "Bracketed", Base: "Base", Capitel: "Capital",
    "Según el estilo": "Match style", "Del mismo perfil": "Match shaft", "Plinto cuadrado": "Square plinth", Biselada: "Beveled",
    "Sin base": "No base", "Ábaco cuadrado": "Square abacus", Acampanado: "Bell-shaped", "Sin capitel": "No capital",
    Material: "Material", "Vista neutra": "Neutral view", Piedra: "Stone", "Ladrillos de piedra": "Stone bricks",
    Cuarzo: "Quartz", Arenisca: "Sandstone", "Tablones de roble": "Oak planks", Ladrillos: "Bricks", "Pizarra profunda": "Deepslate",
    "Usar escaleras y losas": "Use stairs and slabs", "Piezas para construir": "Building pieces",
    "Bloques enteros": "Full blocks", Losas: "Slabs", Escaleras: "Stairs", "Bloque entero": "Full block",
    "Losa inferior": "Bottom slab", "Losa superior": "Top slab", "Escalera normal": "Bottom stair", "Escalera invertida": "Upside-down stair",
    "En las escaleras, la flecha indica hacia dónde mira la cara entera.": "On stairs, the arrow points in the direction of the full side.",
    "Cuadrícula de la forma": "Shape grid", "Vista 3D de los bloques": "3D view of the blocks",
    "Controles de la vista 3D": "3D view controls", "Girar a la izquierda": "Rotate left", "Girar a la derecha": "Rotate right",
    Alejar: "Zoom out", Acercar: "Zoom in", Restablecer: "Reset", "Restablecer la vista 3D": "Reset 3D view",
    "Zoom del plano": "Plan zoom controls", "Nivel de zoom": "Zoom level", Encuadrar: "Fit", "Encuadrar la figura": "Fit the shape",
    "Arrastra para desplazar · Rueda o +/− para acercar y alejar": "Drag to pan · Scroll or use +/− to zoom",
    "Con el plano seleccionado, usa las flechas para desplazar, más y menos para el zoom e Inicio para encuadrar.":
      "With the plan focused, use the arrows to pan, plus and minus to zoom, and Home to fit the shape.",
    "Arrastra para girar · Rueda o +/− para acercar y alejar": "Drag to rotate · Scroll or use +/− to zoom",
    "Con el visor seleccionado, usa las flechas para girar, más y menos para el zoom e Inicio para restablecer la vista.":
      "With the viewer focused, use the arrows to rotate, plus and minus to zoom, and Home to reset the view.",
    "Diámetro en bloques": "Diameter in blocks", "Ajustar diámetro": "Adjust diameter",
    "Radio en bloques": "Radius in blocks", "Ajustar radio": "Adjust radius", "Inicio (°)": "Start (°)", "Apertura (°)": "Sweep (°)",
    "0° apunta a la derecha y 90° hacia arriba.": "0° points right and 90° points up.",
    "Medidas en bloques": "Dimensions in blocks", "X · Ancho": "X · Width", "Y · Altura": "Y · Height", "Z · Fondo": "Z · Depth",
    "X · Diámetro": "X · Diameter", "Y · Diámetro": "Y · Diameter", "Z · Diámetro": "Z · Diameter",
    "X · Diámetro exterior": "X · Outer diameter", "Z · Diámetro exterior": "Z · Outer diameter",
    "Abertura del toro (%)": "Torus opening (%)", "Construcción": "Construction",
    Hueca: "Hollow", Maciza: "Solid", Contorno: "Outline", Relleno: "Filled",
    "Bloques de unión": "Connecting blocks",
    "Guía de colocación": "Placement guide", "Eje del corte": "Slice axis",
    "Y · Capas horizontales": "Y · Horizontal layers", "X · Cortes de ancho": "X · Width slices", "Z · Cortes de fondo": "Z · Depth slices",
    "Capa Y": "Y layer", "Capa {axis}": "{axis} layer", "Corte {axis}": "{axis} slice", "Elegir capa o corte": "Choose a layer or slice",
    "Orientación de la guía": "Guide direction", "Línea anterior": "Previous line", "Línea siguiente": "Next line",
    "1 bloque": "1 block", "{count} bloques": "{count} blocks", "{blocks} en total": "{blocks} total",
    "{blocks} en esta línea": "{blocks} in this line", "{axis} {layer} de {size} · {blocks} en el plano": "{axis} {layer} of {size} · {blocks} in the plan",
  };
  const preference = "guia-mosaicos:idioma";
  const select = document.getElementById("language");
  const staticText = [];
  const staticAttributes = [];
  const boundText = new Map();
  const numbers = {};
  const percents = {};
  let language;
  const locale = () => language === "en" ? "en-US" : "es-ES";
  const number = value => (numbers[language] ??= new Intl.NumberFormat(locale())).format(value);
  const percent = value => (percents[language] ??= new Intl.NumberFormat(locale(), { style: "percent", maximumFractionDigits: 1 })).format(value);

  function t(source, values = {}) {
    const message = language === "en" && Object.hasOwn(english, source) ? english[source] : source;
    return message.replace(/\{(\w+)\}/g, (match, key) => {
      if (!Object.hasOwn(values, key)) return match;
      return typeof values[key] === "number" ? number(values[key]) : values[key];
    });
  }

  function localizeText(node, source, values) {
    if (source) boundText.set(node, { source, values });
    else boundText.delete(node);
    node.textContent = t(source, values);
  }

  class LocalizedError extends Error {
    constructor(source, values) {
      super(t(source, values));
      this.source = source;
      this.values = values;
    }
  }

  // Capture the shipped labels once, before app scripts replace text with live state.
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.parentElement.matches("script, style")) continue;
    const source = node.data.trim();
    if (Object.hasOwn(english, source)) {
      staticText.push({ node, source, leading: node.data.match(/^\s*/)[0], trailing: node.data.match(/\s*$/)[0] });
    }
  }
  for (const node of document.querySelectorAll("[aria-label], [title]")) {
    for (const name of ["aria-label", "title"]) {
      const source = node.getAttribute(name);
      if (Object.hasOwn(english, source)) staticAttributes.push({ node, name, source });
    }
  }

  function setLanguage(next) {
    language = next === "en" ? "en" : "es";
    document.documentElement.lang = language === "en" ? "en" : "es-ES";
    select.value = language;
    for (const { node, source, leading, trailing } of staticText) {
      if (node.isConnected) node.data = leading + t(source) + trailing;
    }
    for (const { node, name, source } of staticAttributes) node.setAttribute(name, t(source));
    for (const [node, { source, values }] of boundText) node.textContent = t(source, values);
    document.dispatchEvent(new Event("blockasso:language"));
  }

  let saved;
  try { saved = localStorage.getItem(preference); }
  catch { /* The selector still works when storage is disabled. */ }
  setLanguage(saved);
  select.addEventListener("change", () => {
    setLanguage(select.value);
    try { localStorage.setItem(preference, language); }
    catch { /* Keep the active language until the page closes. */ }
  });

  return { t, localizeText, LocalizedError, language: () => language, locale, number, percent };
})();
