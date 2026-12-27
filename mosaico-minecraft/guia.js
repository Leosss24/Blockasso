"use strict";

(() => {
  const { colors, load, validSize, encodeBytes, decodeBytes, maxBytes } = window.MosaicNBT;
  const { example, voices, sampleRate } = window.MosaicResources;
  const { t, localizeText, LocalizedError, language, locale, number, percent } = BlockassoLanguage;
  const storageKey = "guia-mosaicos:v1:";
  const $ = id => document.getElementById(id);
  const pendingColorOrder = colors.slice(1).map((color, index) => ({ color, id: index + 1 }));
  const lineColorNames = {
    white: "blancos", orange: "naranjas", magenta: "magenta", light_blue: "azules claros",
    yellow: "amarillos", lime: "verde lima", pink: "rosas", gray: "grises oscuros",
    light_gray: "grises claros", cyan: "cian", purple: "morados", blue: "azules",
    brown: "marrones", green: "verdes", red: "rojos", black: "negros",
  };
  const placementTint = [130, 199, 150];
  const completedColors = colors.map(color => {
    if (!color.rgb) return color;
    const preserveHue = color.key === "yellow" || color.key === "lime";
    const rgb = color.rgb.map((value, channel) => Math.round(
      preserveHue ? value * .74 : value * .59 + placementTint[channel] * .41
    ));
    return { rgb, css: `rgb(${rgb.join(" ")})` };
  });
  const routeButtons = [...document.querySelectorAll("[data-route]")];
  const viewButtons = [...document.querySelectorAll("[data-view]")];
  const mapContext = $("art").getContext("2d");
  const lineContext = $("line-art").getContext("2d");
  const transport = $("transport");
  const bulkAxis = $("bulk-axis");
  const bulkLines = $("bulk-lines");
  const inputs = [
    $("row"), $("column"), $("go"), $("interval"), $("batch-size"), $("auto-next"), $("audio-enabled"), $("voice"),
    bulkAxis, bulkLines, $("bulk-mark"), $("bulk-unmark"), ...routeButtons, ...viewButtons,
  ];
  const minInterval = Number($("interval").min);
  const maxInterval = Number($("interval").max);
  const buffers = new Map();
  let mosaic;
  let state;
  let audio;
  let preview;
  let run;
  let audioIntent = 0;
  let loadIntent = 0;
  let locationDirty = false;
  let currentCached = true;
  let routeFinished = false;
  let muted = storageGet("audio-muted") === true;
  let audioLanguage = language();
  let voiceId;

  const voiceNames = { dora: "Dora", alex: "Álex", heart: "Heart", michael: "Michael" };
  const availableVoices = () => audioLanguage === "en" ? MosaicResources.englishVoices : voices;
  const voiceStorageKey = () => audioLanguage === "en" ? "audio-voice-en" : "audio-voice";

  function loadVoicePreference() {
    const available = availableVoices();
    const savedVoice = storageGet(voiceStorageKey());
    const ids = Object.keys(available);
    voiceId = Object.hasOwn(available, savedVoice) ? savedVoice : ids[0];
    $("voice").replaceChildren(...ids.map(id => new Option(voiceNames[id], id)));
    $("voice").value = voiceId;
  }

  function notice(element, message, error = false, values) {
    localizeText(element, message, values);
    element.hidden = !message;
    element.dataset.error = String(error);
  }

  function storageGet(key) {
    try {
      return JSON.parse(localStorage.getItem(storageKey + key));
    } catch {
      return null;
    }
  }

  function storageSet(key, value) {
    try {
      localStorage.setItem(storageKey + key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }

  function canUseInterval(value) {
    return Number.isFinite(value) && value >= minInterval && value <= maxInterval;
  }

  function canUseBatchSize(value) {
    return Number.isInteger(value) && value >= 1 && value <= Math.max(mosaic.width, mosaic.height);
  }

  function restoreMosaic(saved) {
    if (!saved || typeof saved.key !== "string" || typeof saved.name !== "string" ||
        typeof saved.cells !== "string" || !validSize(saved.width, saved.height)) return null;
    try {
      const cells = decodeBytes(saved.cells);
      if (cells.length !== saved.width * saved.height || cells.some(id => id >= colors.length)) return null;
      const blocks = cells.reduce((sum, id) => sum + Number(id !== 0), 0);
      return blocks ? { ...saved, cells, blocks } : null;
    } catch {
      return null;
    }
  }

  function restoreState() {
    const saved = storageGet("avance:" + mosaic.key) || {};
    const done = new Uint8Array(Math.ceil(mosaic.cells.length / 8));
    if (typeof saved.done === "string") {
      try {
        const previous = decodeBytes(saved.done);
        if (previous.length === done.length) done.set(previous);
      } catch {
        // A damaged record can be replaced as soon as the user resumes work.
      }
    }
    const pending = new Uint32Array(colors.length);
    let placed = 0;
    for (let index = 0; index < mosaic.cells.length; index++) {
      const color = mosaic.cells[index];
      if (!color) continue;
      if (done[index >> 3] & (1 << (index & 7))) placed++;
      else pending[color]++;
    }
    const direction = saved.direction === "column" ? "column" : "row";
    const lineCount = direction === "row" ? mosaic.height : mosaic.width;
    const view = saved.view === "sequence" ? "progress" : saved.view;
    return {
      done,
      placed,
      pending,
      index: Number.isInteger(saved.index) && saved.index >= 0 && saved.index < mosaic.cells.length ? saved.index : 0,
      direction,
      view: ["all", "row", "column", "progress"].includes(view) ? view : "all",
      seconds: canUseInterval(saved.seconds) ? saved.seconds : 2,
      batchSize: canUseBatchSize(saved.batchSize) ? saved.batchSize : 1,
      autoNext: saved.autoNext === true,
      awaitingLine: saved.awaitingLine === true,
      anchorLine: Number.isInteger(saved.anchorLine) && saved.anchorLine >= 0 && saved.anchorLine < lineCount ? saved.anchorLine : null,
    };
  }

  function save() {
    if (!state) return;
    const saved = storageSet("avance:" + mosaic.key, {
      index: state.index, direction: state.direction, view: state.view, seconds: state.seconds, done: encodeBytes(state.done),
      autoNext: state.autoNext, anchorLine: state.anchorLine, awaitingLine: state.awaitingLine, batchSize: state.batchSize,
    });
    localizeText($("save-status"), saved
      ? currentCached ? "Guardado en este navegador" : "Vuelve a abrir el NBT para retomar"
      : "El navegador no pudo guardar");
  }

  function coordinates(index) {
    return { row: Math.floor(index / mosaic.width), col: index % mosaic.width };
  }

  function isDone(index) {
    return Boolean(state.done[index >> 3] & (1 << (index & 7)));
  }

  function mapPixel(index) {
    const palette = isDone(index) ? completedColors : colors;
    return palette[mosaic.cells[index]].css;
  }

  function updateDone(index, done) {
    const color = mosaic.cells[index];
    if (!color || isDone(index) === done) return false;
    const byte = index >> 3;
    state.done[byte] ^= 1 << (index & 7);
    state.placed += done ? 1 : -1;
    state.pending[color] += done ? -1 : 1;
    if (!done && state.awaitingLine && index === state.index) {
      state.awaitingLine = false;
      stopPreview();
    }
    return true;
  }

  function setDone(index, done) {
    if (!updateDone(index, done)) return;
    const { row, col } = coordinates(index);
    const completedOnly = state.view === "progress";
    if (completedOnly && !done) {
      mapContext.clearRect(col, row, 1, 1);
      return;
    }
    mapContext.fillStyle = completedOnly ? colors[mosaic.cells[index]].css : mapPixel(index);
    mapContext.fillRect(col, row, 1, 1);
  }

  function linePosition(from = state.index, direction = state.direction) {
    const { row, col } = coordinates(from);
    return direction === "row"
      ? { line: row, position: col, length: mosaic.width, lines: mosaic.height, step: 1 }
      : { line: col, position: row, length: mosaic.height, lines: mosaic.width, step: mosaic.width };
  }

  function selectedLines(value, lineCount) {
    const selection = new Uint8Array(lineCount);
    for (const piece of value.split(",")) {
      const bounds = /^\s*(\d+)(?:\s*[-–—]\s*(\d+))?\s*$/.exec(piece);
      if (!bounds) throw new LocalizedError("Escribe números o rangos separados por comas, por ejemplo 1, 4-8.");
      const first = Number(bounds[1]);
      const last = Number(bounds[2] ?? bounds[1]);
      if (first < 1 || last < first || last > lineCount) {
        throw new LocalizedError("Selecciona números del 1 al {limit} y escribe los rangos de menor a mayor.", { limit: lineCount });
      }
      selection.fill(1, first - 1, last);
    }
    return selection;
  }

  function resetBulkFeedback() {
    bulkLines.removeAttribute("aria-invalid");
    notice($("bulk-status"), "");
  }

  function refreshBulkHint() {
    const { lines } = linePosition(state.index, bulkAxis.value);
    localizeText($("bulk-hint"), "Del 1 al {lines}. Puedes combinar números y rangos con comas.", { lines });
    resetBulkFeedback();
  }

  function setBulkDone(done) {
    const { length, lines, step } = linePosition(state.index, bulkAxis.value);
    let selection;
    try {
      selection = selectedLines(bulkLines.value, lines);
    } catch (error) {
      bulkLines.setAttribute("aria-invalid", "true");
      notice($("bulk-status"), error.source, true, error.values);
      bulkLines.focus();
      return;
    }

    const stride = bulkAxis.value === "row" ? mosaic.width : 1;
    let changed = 0;
    for (let line = 0; line < selection.length; line++) {
      if (!selection[line]) continue;
      const end = line * stride + length * step;
      for (let index = line * stride; index < end; index += step) {
        if (updateDone(index, done)) changed++;
      }
    }
    if (changed) {
      if (!done && !isDone(state.index)) routeFinished = false;
      paintMap();
      render();
      save();
    }
    bulkLines.removeAttribute("aria-invalid");
    const message = done ? changed === 1 ? "1 bloque marcado." : "{count} bloques marcados."
      : changed === 1 ? "1 bloque desmarcado." : "{count} bloques desmarcados.";
    notice($("bulk-status"), message, false, { count: changed });
  }

  function traversal() {
    const { line, position, length, lines } = linePosition();
    const horizontal = state.direction === "row";
    const width = mosaic.width;
    const autoNext = state.autoNext;
    const origin = state.anchorLine ?? line;
    const reverse = currentLine => autoNext && (currentLine - origin) % 2 !== 0;
    const place = (currentLine, offset) => reverse(currentLine) ? length - 1 - offset : offset;
    return {
      ordinal: line * length + place(line, position),
      start: autoNext ? 0 : line * length,
      end: (autoNext ? lines : line + 1) * length,
      endOfLine: (line + 1) * length,
      reversed: reverse(line),
      indexAt(ordinal) {
        const nextLine = Math.floor(ordinal / length);
        const offset = place(nextLine, ordinal % length);
        return horizontal ? nextLine * width + offset : offset * width + nextLine;
      },
    };
  }

  function anchorRoute() {
    if (state.autoNext && state.anchorLine === null) state.anchorLine = linePosition().line;
  }

  function positionLabel(index) {
    const { row, col } = coordinates(index);
    return t("Fila {row} · Columna {col}", { row: row + 1, col: col + 1 });
  }

  function colorName({ word }) {
    const label = t(word);
    return label[0].toLocaleUpperCase(locale()) + label.slice(1);
  }

  function sortPendingColors() {
    pendingColorOrder.sort((a, b) => t(a.color.word).localeCompare(t(b.color.word), locale()));
  }

  function renderPendingBlocks() {
    const items = [];
    for (const { color, id } of pendingColorOrder) {
      const remaining = state.pending[id];
      if (!remaining) continue;
      const item = document.createElement("li");
      item.style.setProperty("--pending-swatch", color.css);
      const label = document.createElement("span");
      label.textContent = colorName(color);
      const count = document.createElement("strong");
      count.textContent = number(remaining);
      item.append(label, count);
      items.push(item);
    }
    $("pending-blocks").hidden = false;
    $("pending-total").textContent = number(mosaic.blocks - state.placed);
    $("pending-list").replaceChildren(...items);
    $("pending-list").hidden = items.length === 0;
    $("pending-empty").hidden = items.length !== 0;
  }

  function paintMap() {
    const { width, height, cells } = mosaic;
    const canvas = $("art");
    canvas.width = width;
    canvas.height = height;
    const image = mapContext.createImageData(width, height);
    const completedOnly = state.view === "progress";
    for (let index = 0; index < cells.length; index++) {
      const done = isDone(index);
      if (completedOnly && !done) continue;
      const palette = done && !completedOnly ? completedColors : colors;
      const { rgb } = palette[cells[index]];
      if (!rgb) continue;
      const offset = index * 4;
      image.data.set(rgb, offset);
      image.data[offset + 3] = 255;
    }
    mapContext.putImageData(image, 0, 0);
    $("map").style.setProperty("--aspect", width / height);
    $("map-cursor").style.width = `${100 / width}%`;
    $("map-cursor").style.height = `${100 / height}%`;
    $("row").max = height;
    $("column").max = width;
    paintRuler($("horizontal-ruler"), width, "left");
    paintRuler($("vertical-ruler"), height, "top");
  }

  function paintRuler(element, size, axis) {
    const positions = new Set([0, ...[.25, .5, .75].map(fraction => Math.ceil(size * fraction) - 1), size - 1]);
    element.replaceChildren(...Array.from(positions, position => {
      const tick = document.createElement("span");
      tick.textContent = position + 1;
      tick.style[axis] = `${100 * (position + .5) / size}%`;
      return tick;
    }));
  }

  function findLineRuns(base, step, length) {
    const runs = [];
    let start = 0;
    for (let stop = 1; stop <= length; stop++) {
      const color = mosaic.cells[base + start * step];
      if (stop < length && color === mosaic.cells[base + stop * step]) continue;
      if (color && stop - start >= 6) runs.push({ start, stop, color: colors[color] });
      start = stop;
    }
    return runs;
  }

  function paintLineRuns(runs, length, first, count, horizontal) {
    const labels = [];
    const tracks = [];
    const markers = [];
    const axis = t(horizontal ? "Columnas" : "Filas");
    const end = first + count;
    for (const { start, stop, color } of runs) {
      const total = t("{count} {color}", {
        count: stop - start, color: language() === "en" ? t(color.word) : lineColorNames[color.key],
      });
      const range = `${start + 1}–${stop}`;
      const description = `${total} · ${axis} ${range}`;

      const marker = document.createElement("span");
      marker.title = description;
      marker.style[horizontal ? "left" : "top"] = `${100 * start / length}%`;
      marker.style[horizontal ? "width" : "height"] = `${100 * (stop - start) / length}%`;
      markers.push(marker);

      const from = Math.max(start, first);
      const to = Math.min(stop, end);
      if (from >= to) continue;

      const label = document.createElement("span");
      label.className = "line-run-label";
      label.title = description;
      label.style.setProperty("--run-color", color.css);
      const name = document.createElement("strong");
      name.textContent = total;
      const positions = document.createElement("span");
      positions.textContent = range;
      label.append(name, positions);
      labels.push(label);

      const track = document.createElement("span");
      track.className = "line-run-track";
      track.dataset.before = String(start < first);
      track.dataset.after = String(stop > end);
      track.style[horizontal ? "gridColumn" : "gridRow"] = `${from - first + 1} / ${to - first + 1}`;
      tracks.push(track);
    }
    const labelsContainer = $("line-run-labels");
    labelsContainer.replaceChildren(...labels);
    labelsContainer.hidden = labels.length === 0;
    const tracksContainer = $("line-run-tracks");
    tracksContainer.replaceChildren(...tracks);
    tracksContainer.hidden = tracks.length === 0;
    $("line-overview-runs").replaceChildren(...markers);
  }

  function paintLine() {
    const horizontal = state.view === "row";
    const { row, col } = coordinates(state.index);
    const { step, position, length } = linePosition(state.index, state.view);
    const base = state.index - step * position;
    const line = $("line");
    line.dataset.direction = state.view;
    $("line-caption").textContent = horizontal ? `${t("Fila")} ${row + 1}` : `${t("Columna")} ${col + 1}`;
    const count = Math.min(length, horizontal ? 11 : 9);
    const first = Math.max(0, Math.min(position - Math.floor(count / 2), length - count));
    const items = $("line-detail");
    const focused = items.contains(document.activeElement) ? document.activeElement.dataset.index : null;
    line.style.setProperty("--visible", count);
    paintLineRuns(findLineRuns(base, step, length), length, first, count, horizontal);

    const buttons = [];
    for (let spot = first; spot < first + count; spot++) {
      const index = base + step * spot;
      const pixel = colors[mosaic.cells[index]];
      const button = document.createElement("button");
      button.type = "button";
      button.className = "line-cell";
      button.dataset.index = index;
      button.dataset.current = String(state.index === index);
      button.dataset.done = String(isDone(index));
      button.setAttribute("aria-label", `${t(horizontal ? "Columna" : "Fila")} ${spot + 1}, ${t(pixel.word)}`);
      if (state.index === index) button.setAttribute("aria-current", "true");
      const square = document.createElement("span");
      square.className = "pixel-sample";
      square.style.setProperty("--pixel", pixel.css);
      button.append(square, String(spot + 1));
      buttons.push(button);
    }
    items.replaceChildren(...buttons);
    if (focused !== null) {
      const keep = buttons.find(button => button.dataset.index === focused) || buttons.find(button => button.dataset.current === "true");
      keep?.focus({ preventScroll: true });
    }

    const mini = $("line-art");
    mini.width = horizontal ? length : 1;
    mini.height = horizontal ? 1 : length;
    for (let spot = 0; spot < length; spot++) {
      lineContext.fillStyle = mapPixel(base + step * spot);
      lineContext.fillRect(horizontal ? spot : 0, horizontal ? 0 : spot, 1, 1);
    }
    const cursor = $("line-cursor");
    const start = `${100 * (position + .5) / length}%`;
    const size = `${100 / length}%`;
    cursor.style.cssText = horizontal ? `left:${start};width:${size}` : `top:${start};height:${size}`;
  }

  function renderSteps(path) {
    const previous = $("previous");
    const next = $("next");
    const horizontal = state.direction === "row";
    const arrows = horizontal ? ["←", "→"] : ["↑", "↓"];
    transport.dataset.zigzag = String(state.autoNext);
    previous.textContent = arrows[path.reversed ? 1 : 0];
    next.textContent = arrows[path.reversed ? 0 : 1];
    previous.disabled = path.ordinal === path.start;

    const following = path.ordinal + 1;
    const last = following === path.end;
    let nextLabel = "Marcar y avanzar";
    if (last) nextLabel = "Marcar último bloque";
    else if (following === path.endOfLine) {
      nextLabel = horizontal ? "Marcar y pasar a la siguiente fila" : "Marcar y pasar a la siguiente columna";
    }
    next.title = t(nextLabel);
    next.setAttribute("aria-label", t(nextLabel));
    next.disabled = state.awaitingLine || (!run && last && routeFinished);

    const mirror = path.reversed;
    const first = mirror ? next : previous;
    if (transport.firstElementChild !== first) {
      const focused = document.activeElement;
      transport.insertBefore(first, $("play"));
      transport.append(mirror ? previous : next);
      if (focused === previous || focused === next) focused.focus({ preventScroll: true });
    }
  }

  function render() {
    for (const element of inputs) element.disabled = !mosaic;
    for (const id of ["play", "repeat", "previous", "next"]) $(id).disabled = !mosaic;
    if (!mosaic) return;
    const { row, col } = coordinates(state.index);
    const path = traversal();
    const pixel = colors[mosaic.cells[state.index]];
    const showProgress = state.view === "progress";
    $("empty").hidden = true;
    $("map").hidden = state.view !== "all" && !showProgress;
    $("line").hidden = state.view !== "row" && state.view !== "column";
    $("map-cursor").hidden = showProgress;
    $("map-legend").hidden = showProgress;
    $("progress-caption").hidden = !showProgress;
    $("progress-caption").textContent = t(state.placed ? "Bloques colocados" : "Los bloques colocados aparecerán aquí.");
    $("art").setAttribute("aria-label", t(showProgress ? "Mosaico de bloques colocados" : "Imagen del mosaico"));
    $("playback-title").textContent = t(showProgress ? "Reproducción" : "Bloque actual");
    for (const button of routeButtons) button.setAttribute("aria-pressed", String(button.dataset.route === state.direction));
    for (const button of viewButtons) button.setAttribute("aria-pressed", String(button.dataset.view === state.view));
    $("artwork-title").textContent = mosaic.isExample ? t("Mosaico de ejemplo") : mosaic.name;
    $("dimensions").textContent = t("{width} columnas × {height} filas", mosaic);
    $("open-example").hidden = mosaic.isExample;
    $("auto-next").checked = state.autoNext;
    $("audio-enabled").checked = !muted;
    $("voice").value = voiceId;
    const grouped = !muted && state.batchSize > 1;
    $("interval-label").textContent = t(grouped ? "Espera tras cada tanda" : "Intervalo entre colores");
    $("interval").setAttribute("aria-label", t(grouped ? "Segundos de espera tras cada tanda" : "Segundos entre colores"));
    $("route-sense").textContent = t(state.direction === "row"
      ? path.reversed ? "De derecha a izquierda" : "De izquierda a derecha"
      : path.reversed ? "De abajo arriba" : "De arriba abajo");
    if (!locationDirty) {
      $("row").value = row + 1;
      $("column").value = col + 1;
    }
    $("map-cursor").style.left = `${100 * (col + .5) / mosaic.width}%`;
    $("map-cursor").style.top = `${100 * (row + .5) / mosaic.height}%`;
    if (!$("line").hidden) paintLine();
    $("swatch").style.setProperty("--swatch", pixel.css);
    $("swatch").dataset.solid = String(Boolean(pixel.rgb));
    $("color-name").textContent = colorName(pixel);
    $("block-position").textContent = positionLabel(state.index);
    $("playback-status").textContent = t(run
      ? run.audible ? "Dictando" : "En marcha"
      : state.awaitingLine ? "Esperando OK"
      : routeFinished ? state.autoNext ? "Fin del recorrido" : "Línea completada" : "En pausa");
    $("playback-status").dataset.active = String(Boolean(run));
    $("playback-status").dataset.waiting = String(state.awaitingLine);
    $("play").dataset.playing = String(Boolean(run));
    $("play-label").textContent = t(run ? "Pausar" : state.awaitingLine ? "OK, continuar" : "Reproducir");
    $("line-confirmation").hidden = !state.awaitingLine;
    if (state.awaitingLine) {
      $("next-line-position").textContent = positionLabel(path.indexAt(path.ordinal + 1));
      $("play").setAttribute("aria-describedby", "line-confirmation");
    } else {
      $("play").removeAttribute("aria-describedby");
    }
    renderSteps(path);
    $("repeat").disabled = muted;
    $("unmark").hidden = Boolean(run) || !isDone(state.index);
    $("progress").max = mosaic.blocks;
    $("progress").value = state.placed;
    $("percent").textContent = percent(state.placed / mosaic.blocks);
    $("count").textContent = t("{placed} de {total} bloques", { placed: state.placed, total: mosaic.blocks });
    renderPendingBlocks();
  }

  function mount(artwork) {
    pause();
    mosaic = artwork;
    state = restoreState();
    if (state.awaitingLine) {
      const { ordinal, end, endOfLine } = traversal();
      state.awaitingLine = endOfLine < end && ordinal + 1 === endOfLine;
    }
    const { cells, ...metadata } = mosaic;
    currentCached = storageSet("actual", { ...metadata, cells: encodeBytes(cells) });
    locationDirty = false;
    routeFinished = false;
    $("interval").value = state.seconds;
    $("batch-size").max = Math.max(mosaic.width, mosaic.height);
    $("batch-size").value = state.batchSize;
    $("bulk-progress").reset();
    refreshBulkHint();
    paintMap();
    render();
    save();
  }

  async function importMosaic(file) {
    const intent = ++loadIntent;
    pause();
    render();
    notice($("file-status"), "Leyendo el mosaico…");
    try {
      if (file?.size > maxBytes) throw new LocalizedError("El archivo supera el límite de 32 MB.");
      const bytes = file ? new Uint8Array(await file.arrayBuffer()) : decodeBytes(example);
      const artwork = await load(bytes);
      if (intent !== loadIntent) return;
      mount({ ...artwork, name: file ? file.name.replace(/\.nbt$/i, "") : "Mosaico de ejemplo", isExample: !file });
      notice($("file-status"), "");
    } catch (error) {
      if (intent === loadIntent) notice($("file-status"), error.source || "No se pudo leer el archivo NBT.", true, error.values);
    }
  }

  function stopPreview() {
    if (preview) {
      preview.stop();
      preview = null;
    }
  }

  function voiceBuffer(key) {
    if (!buffers.has(key)) {
      const bytes = decodeBytes(availableVoices()[voiceId][key]);
      const samples = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const buffer = audio.createBuffer(1, bytes.byteLength / 2, sampleRate);
      const channel = buffer.getChannelData(0);
      for (let i = 0; i < channel.length; i++) channel[i] = samples.getInt16(i * 2, true) / 32768;
      buffers.set(key, buffer);
    }
    return buffers.get(key);
  }

  function playClip(key, at, interval = Infinity) {
    const source = audio.createBufferSource();
    source.buffer = voiceBuffer(key);
    source.playbackRate.value = Math.max(1, source.buffer.duration / (interval - .08));
    source.connect(audio.destination);
    source.start(at);
    return source;
  }

  function playPreview(key, at = audioClock() + .065) {
    stopPreview();
    const clip = playClip(key, at);
    preview = clip;
    clip.onended = () => { if (preview === clip) preview = null; };
  }

  const wallClock = () => performance.now() / 1000;
  const audioClock = () => audio.currentTime;

  function changeClock(current, now) {
    const elapsed = current.now() - current.startTime;
    current.now = now;
    current.startTime = now() - elapsed;
  }

  function clearVoice(current) {
    for (const source of current.sources) source.stop();
    current.sources.clear();
  }

  function stopRun() {
    const current = run;
    if (!current) return;
    run = null;
    clearInterval(current.timer);
    clearVoice(current);
  }

  function queueVoiceClip(current, key, at, interval) {
    const source = playClip(key, at, interval);
    current.sources.add(source);
    source.onended = () => current.sources.delete(source);
  }

  function scheduleSingleColors(current, now, horizon) {
    while (current.scheduled < current.count) {
      const start = current.startTime + current.scheduled * current.seconds;
      if (start > horizon) break;
      const at = Math.max(start, now + .012);
      const remaining = start + current.seconds - at;
      if (remaining >= .35) {
        const index = current.indexAt(current.first + current.scheduled);
        queueVoiceClip(current, colors[mosaic.cells[index]].key, at, remaining);
      }
      current.scheduled++;
    }
    return current.scheduled === current.count ? current.startTime + current.count * current.seconds : null;
  }

  function makeBatches(current) {
    const batches = [];
    let start = 0;
    for (let first = 0; first < current.count; first += state.batchSize) {
      const through = Math.min(first + state.batchSize, current.count);
      const clips = [];
      let offset = 0;
      for (let i = first; i < through; i++) {
        const index = current.indexAt(current.first + i);
        const key = colors[mosaic.cells[index]].key;
        clips.push({ key, offset });
        offset += voiceBuffer(key).duration;
        if (i + 1 < through) offset += .14;
      }
      const end = start + offset + current.seconds;
      batches.push({ start, end, through, clips });
      start = end;
    }
    return batches;
  }

  function scheduleBatches(current, now, horizon) {
    const { batches } = current;
    while (current.scheduled < batches.length) {
      const batch = batches[current.scheduled];
      const start = current.startTime + batch.start;
      if (start > horizon) break;
      const at = Math.max(start, now + .012);
      // If the tab missed its scheduling window, play the whole next batch together.
      current.startTime += at - start;
      for (const clip of batch.clips) queueVoiceClip(current, clip.key, at + clip.offset);
      current.scheduled++;
    }
    return current.scheduled === batches.length ? current.startTime + batches.at(-1).end : null;
  }

  function scheduleVoice(current, now) {
    // Queue beyond the browser's background timer interval without retaining the whole mosaic in audio nodes.
    const horizon = now + 75;
    const lineEnd = current.batches
      ? scheduleBatches(current, now, horizon)
      : scheduleSingleColors(current, now, horizon);
    if (current.confirmAtEnd && !current.promptQueued && lineEnd !== null && lineEnd <= horizon) {
      // Schedule the prompt on the audio clock as well, so it plays in a background tab.
      playPreview("confirm_line", Math.max(lineEnd, now + .012));
      current.promptQueued = true;
    }
  }

  function completedBlocks(current, now) {
    if (current.batches) {
      const elapsed = now - current.startTime;
      while (current.completedBatches < current.scheduled && current.batches[current.completedBatches].end <= elapsed) {
        current.completedBatches++;
      }
      return current.completedBatches ? current.batches[current.completedBatches - 1].through : 0;
    }
    let elapsed = Math.floor((now - current.startTime) / current.seconds);
    if (current.audible && elapsed > current.scheduled && current.scheduled < current.count) {
      // If the tab was suspended past the queue, resume at the first unread block.
      current.startTime = now + .065 - current.scheduled * current.seconds;
      elapsed = current.scheduled;
    }
    return Math.max(0, Math.min(current.count, elapsed));
  }

  function tick() {
    const current = run;
    if (!current) return;
    const now = current.now();
    const placed = completedBlocks(current, now);
    if (placed !== current.placed) {
      for (let i = current.placed; i < placed; i++) setDone(current.indexAt(current.first + i), true);
      current.placed = placed;
      state.index = current.indexAt(current.first + Math.min(placed, current.count - 1));
      if (placed === current.count) {
        state.awaitingLine = current.confirmAtEnd;
        routeFinished = !state.awaitingLine;
        stopRun();
        if (state.awaitingLine && !current.promptQueued) playPreview("confirm_line");
      }
      render();
      save();
    }
    if (run && current.audible) scheduleVoice(current, now);
  }

  function pause() {
    audioIntent++;
    tick();
    stopPreview();
    stopRun();
  }

  async function withAudio(action) {
    const intent = ++audioIntent;
    stopPreview();
    notice($("audio-status"), "");
    try {
      audio ??= new AudioContext();
      await audio.resume();
      if (intent === audioIntent && !muted) action();
    } catch {
      if (intent === audioIntent) {
        notice($("audio-status"), "No se pudo iniciar el audio. Comprueba el sonido del navegador y vuelve a activar el dictado.", true);
      }
    }
  }

  function limitRunToLine(current, path) {
    const stop = current.audible ? path.endOfLine : path.end;
    current.count = stop - current.first;
    current.confirmAtEnd = stop < path.end;
    current.promptQueued = false;
  }

  function beginRun(audible) {
    anchorRoute();
    const path = traversal();
    const now = audible ? audioClock : wallClock;
    routeFinished = false;
    const current = {
      now, audible, indexAt: path.indexAt, first: path.ordinal, seconds: state.seconds,
      placed: 0, scheduled: 0, completedBatches: 0, sources: new Set(),
    };
    limitRunToLine(current, path);
    current.batches = audible && state.batchSize > 1 ? makeBatches(current) : null;
    current.startTime = now() + .065;
    run = current;
    current.timer = setInterval(tick, 75);
    tick();
    render();
    save();
  }

  function startPlayback() {
    pause();
    if (state.awaitingLine) return;
    if (muted) beginRun(false);
    else void withAudio(() => beginRun(true));
  }

  function move(index) {
    pause();
    state.index = index;
    state.awaitingLine = false;
    locationDirty = false;
    routeFinished = false;
    render();
    save();
  }

  function goToLocation() {
    if (!$("location").reportValidity()) return false;
    const row = $("row").valueAsNumber - 1;
    const col = $("column").valueAsNumber - 1;
    move(row * mosaic.width + col);
    return true;
  }

  function fraction(coordinate, start, size, length) {
    return Math.max(0, Math.min(length - 1, Math.floor((coordinate - start) / size * length)));
  }

  $("open-file").addEventListener("click", () => $("file").click());
  $("file").addEventListener("change", event => {
    const [file] = event.target.files;
    if (file) void importMosaic(file);
    event.target.value = "";
  });
  $("open-example").addEventListener("click", () => void importMosaic(null));
  $("location").addEventListener("input", () => { locationDirty = true; });
  $("location").addEventListener("submit", event => {
    event.preventDefault();
    goToLocation();
  });
  $("interval").addEventListener("change", event => {
    const input = event.target;
    if (!canUseInterval(input.valueAsNumber) || !input.validity.valid) {
      input.value = state.seconds;
      notice($("audio-status"), "Introduce un tiempo entre 1 y 120 segundos, en pasos de 0,1.", true);
      return;
    }
    const playing = Boolean(run);
    pause();
    state.seconds = input.valueAsNumber;
    notice($("audio-status"), "");
    render();
    save();
    if (playing) startPlayback();
  });
  $("batch-size").addEventListener("change", event => {
    const input = event.target;
    if (!canUseBatchSize(input.valueAsNumber)) {
      input.value = state.batchSize;
      notice($("audio-status"), "Introduce un número entero de colores entre 1 y {max}.", true, { max: Number(input.max) });
      return;
    }
    const playing = Boolean(run) && !muted;
    if (playing) pause();
    state.batchSize = input.valueAsNumber;
    notice($("audio-status"), "");
    render();
    save();
    if (playing) startPlayback();
  });
  $("auto-next").addEventListener("change", event => {
    const enabled = event.target.checked;
    const playing = Boolean(run);
    pause();
    state.autoNext = enabled;
    state.anchorLine = null;
    state.awaitingLine = false;
    routeFinished = false;
    render();
    save();
    if (playing) startPlayback();
  });
  $("audio-enabled").addEventListener("change", event => {
    const nextMuted = !event.target.checked;
    audioIntent++;
    notice($("audio-status"), "");
    tick();
    stopPreview();
    muted = nextMuted;
    const current = run;
    if (current && state.batchSize > 1) {
      startPlayback();
    } else if (current && muted && current.audible) {
      clearVoice(current);
      changeClock(current, wallClock);
      current.audible = false;
      limitRunToLine(current, traversal());
    } else if (current && !muted && !current.audible) {
      void withAudio(() => {
        tick();
        if (run !== current) return;
        changeClock(current, audioClock);
        current.audible = true;
        current.scheduled = current.placed;
        limitRunToLine(current, traversal());
        tick();
        render();
      });
    } else if (!muted) {
      void withAudio(() => {});
    }
    render();
    storageSet("audio-muted", muted);
  });
  $("voice").addEventListener("change", event => {
    const selection = event.target.value;
    if (selection === voiceId || !Object.hasOwn(availableVoices(), selection)) return;
    const playing = Boolean(run?.audible);
    if (playing) pause();
    else {
      audioIntent++;
      stopPreview();
    }
    voiceId = selection;
    buffers.clear();
    storageSet(voiceStorageKey(), voiceId);
    render();
    if (playing) startPlayback();
  });
  for (const button of routeButtons) button.addEventListener("click", () => {
    if (state.direction === button.dataset.route) return;
    pause();
    state.direction = button.dataset.route;
    state.anchorLine = null;
    state.awaitingLine = false;
    routeFinished = false;
    render();
    save();
  });
  for (const button of viewButtons) button.addEventListener("click", () => {
    const previousView = state.view;
    state.view = button.dataset.view;
    if (state.view !== previousView && (state.view === "progress" || previousView === "progress")) paintMap();
    render();
    save();
  });
  $("image-plane").addEventListener("click", event => {
    const rect = $("image-plane").getBoundingClientRect();
    const col = fraction(event.clientX, rect.left, rect.width, mosaic.width);
    const row = fraction(event.clientY, rect.top, rect.height, mosaic.height);
    move(row * mosaic.width + col);
  });
  $("line-detail").addEventListener("click", event => {
    const button = event.target.closest("button[data-index]");
    if (button) move(Number(button.dataset.index));
  });
  $("line-overview").addEventListener("click", event => {
    const rect = $("line-overview").getBoundingClientRect();
    const { position, step, length } = linePosition(state.index, state.view);
    const spot = state.view === "row"
      ? fraction(event.clientX, rect.left, rect.width, length)
      : fraction(event.clientY, rect.top, rect.height, length);
    move(state.index + (spot - position) * step);
  });
  $("play").addEventListener("click", () => {
    const wasPlaying = Boolean(run);
    tick();
    if (run) {
      pause();
      render();
      save();
      return;
    }
    if (wasPlaying && !state.awaitingLine) return;
    if (locationDirty && !goToLocation()) return;
    if (state.awaitingLine) {
      const { ordinal, indexAt } = traversal();
      move(indexAt(ordinal + 1));
    }
    startPlayback();
  });
  $("repeat").addEventListener("click", () => {
    if (run) {
      startPlayback();
      return;
    }
    void withAudio(() => playPreview(colors[mosaic.cells[state.index]].key));
  });
  $("connect-shortcuts").addEventListener("click", () => {
    if (!muted && !run && $("connect-shortcuts").dataset.connected !== "true") {
      void withAudio(() => {});
    }
  });
  $("previous").addEventListener("click", () => {
    pause();
    const { ordinal, start, indexAt } = traversal();
    if (ordinal > start) {
      anchorRoute();
      move(indexAt(ordinal - 1));
    } else {
      render();
    }
  });
  $("next").addEventListener("click", () => {
    pause();
    anchorRoute();
    const { ordinal, end, indexAt } = traversal();
    setDone(state.index, true);
    if (ordinal + 1 < end) move(indexAt(ordinal + 1));
    else {
      routeFinished = true;
      render();
      save();
    }
  });
  $("unmark").addEventListener("click", () => {
    setDone(state.index, false);
    routeFinished = false;
    render();
    save();
  });
  bulkAxis.addEventListener("change", refreshBulkHint);
  bulkLines.addEventListener("input", resetBulkFeedback);
  $("bulk-progress").addEventListener("submit", event => {
    event.preventDefault();
    setBulkDone(event.submitter?.value !== "unmark");
  });

  document.addEventListener("visibilitychange", tick);
  window.addEventListener("focus", tick);
  window.addEventListener("pagehide", () => { pause(); save(); });
  document.addEventListener("blockasso:shapes", () => {
    pause();
    render();
    save();
  });

  document.addEventListener("blockasso:language", () => {
    pause();
    audioLanguage = language();
    buffers.clear();
    loadVoicePreference();
    sortPendingColors();
    render();
  });

  loadVoicePreference();
  sortPendingColors();
  const last = restoreMosaic(storageGet("actual"));
  if (last) mount(last);
  else {
    render();
    void importMosaic(null);
  }
})();
