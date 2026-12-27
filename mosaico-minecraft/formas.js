"use strict";

(() => {
  const { flatShape, volumeShape, slice, lineRuns } = BlockassoGeometry;
  const { grid, orbit } = BlockassoShapeView;
  const { t, number } = BlockassoLanguage;
  const $ = id => document.getElementById(id);
  const names = {
    "2d": { circle: "Círculo", semicircle: "Semicírculo", arc: "Arco" },
    "3d": { sphere: "Esfera", dome: "Domo", torus: "Toro", cone: "Cono", cylinder: "Cilindro", pyramid: "Pirámide" },
  };
  const settings = {
    "2d": { type: "circle", radius: 12, start: 0, sweep: 120, filled: false },
    "3d": { type: "sphere", x: 25, y: 25, z: 25, hole: 40, filled: false },
  };
  const mosaicPage = $("mosaic-workspace");
  const shapesPage = $("shapes-workspace");
  const modelCanvas = $("shape-isometric");
  const joinBlocks = $("shape-join-blocks");
  const initialCamera = { yaw: Math.PI / 4, pitch: Math.PI / 6, zoom: 1, offsetX: 0, offsetY: 0 };
  const pitchLimit = 85 * Math.PI / 180;
  const minZoom = .5, maxZoom = 5;
  const modeButtons = [...document.querySelectorAll("[data-mode]")];
  const dimensionButtons = [...document.querySelectorAll("[data-shape-mode]")];
  const viewButtons = [...document.querySelectorAll("[data-shape-view]")];
  const directionButtons = [...document.querySelectorAll("[data-shape-direction]")];
  let dimension = "2d";
  let view = "plane";
  let direction = "row";
  let axis = "y";
  let layer = 1;
  let line = 1;
  let camera = { ...initialCamera };
  let drag;
  let geometry;
  let plane;
  let frame;
  let orbitFrame = null;

  const is3D = () => dimension === "3d";
  const lineLimit = () => direction === "row" ? plane.height : plane.width;
  const bounded = (input, fallback) => {
    const value = Number.isFinite(input.valueAsNumber) ? Math.round(input.valueAsNumber) : fallback;
    return Math.max(Number(input.min), Math.min(Number(input.max), value));
  };
  const blockCount = count => count === 1 ? t("1 bloque") : t("{count} bloques", { count: number(count) });

  function choose(buttons, key, value) {
    for (const button of buttons) button.setAttribute("aria-pressed", String(button.dataset[key] === value));
  }

  function geometryOptions() {
    const selected = settings[dimension];
    $("shape-2d-settings").hidden = is3D();
    $("shape-3d-settings").hidden = !is3D();
    $("shape-hole-field").hidden = selected.type !== "torus";
    $("shape-angle-settings").hidden = selected.type !== "arc" && selected.type !== "semicircle";
    $("shape-angle-note").hidden = $("shape-angle-settings").hidden;
    $("shape-sweep-field").hidden = selected.type !== "arc";
    $("shape-fill-field").hidden = selected.type === "arc";
    $("shape-join-field").hidden = selected.type === "pyramid" || (selected.type !== "arc" && selected.filled);
    $("shape-kind").value = selected.type;
    $("shape-fill").value = String(selected.filled);
  }

  function paintGuide() {
    const isRow = direction === "row";
    const lineAxis = isRow ? plane.rowAxis : plane.columnAxis;
    $("shape-line-label").textContent = `${t(isRow ? "Fila" : "Columna")} · ${lineAxis}`;
    $("shape-line").max = lineLimit();
    $("shape-line").value = line;
    $("shape-line-prev").disabled = line <= 1;
    $("shape-line-next").disabled = line >= lineLimit();
    choose(directionButtons, "shapeDirection", direction);
    const result = lineRuns(plane, direction, line);
    $("shape-line-count").textContent = t("{blocks} en esta línea", { blocks: blockCount(result.count) });
    $("shape-runs").replaceChildren(...result.ranges.map(([first, last]) => {
      const item = document.createElement("li");
      const range = document.createElement("strong");
      const count = document.createElement("span");
      range.textContent = `${result.axis} ${first === last ? first : `${first}–${last}`}`;
      count.textContent = blockCount(last - first + 1);
      item.append(range, count);
      return item;
    }));
    $("shape-runs").hidden = result.ranges.length === 0;
  }

  function render() {
    if (shapesPage.hidden || !geometry) return;
    const model = is3D() && view === "model";
    const selected = settings[dimension];
    $("shape-title").textContent = t(names[dimension][selected.type]);
    $("shape-dimensions").textContent = is3D()
      ? `X ${geometry.x} × Y ${geometry.y} × Z ${geometry.z}`
      : t("{width} columnas × {height} filas", geometry);
    $("shape-total").textContent = t("{blocks} en total", { blocks: blockCount(geometry.count) });
    $("shape-plane-status").textContent = is3D()
      ? t("{axis} {layer} de {size} · {blocks} en el plano",
        { axis: axis.toUpperCase(), layer, size: geometry[axis], blocks: blockCount(plane.count) })
      : `${t(direction === "row" ? "Fila" : "Columna")} ${line}`;
    $("shape-view-options").hidden = !is3D();
    $("shape-layer-controls").hidden = !is3D();
    $("shape-plane").hidden = model;
    $("shape-model").hidden = !model;
    choose(viewButtons, "shapeView", view);

    if (is3D()) {
      $("shape-layer-label").textContent = t(axis === "y" ? "Capa {axis}" : "Corte {axis}", { axis: axis.toUpperCase() });
      for (const id of ["shape-layer", "shape-layer-slider"]) {
        $(id).max = geometry[axis];
        $(id).value = layer;
      }
    }

    if (model) requestOrbit();
    else {
      $("shape-horizontal-axis").textContent = `${plane.columnAxis} →`;
      $("shape-vertical-axis").textContent = `${plane.rowAxis === "Y" ? "↑" : "↓"} ${plane.rowAxis}`;
      grid($("shape-grid"), plane, direction, line);
    }
    paintGuide();
  }

  function updatePlane(centerLine = false) {
    if (is3D()) {
      layer = Math.min(layer, geometry[axis]);
      plane = slice(geometry, axis, layer);
    } else plane = geometry;
    line = centerLine ? Math.ceil(lineLimit() / 2) : Math.min(line, lineLimit());
    render();
  }

  function rebuild(centerLine = false) {
    const options = { ...settings[dimension], joinBlocks: joinBlocks.checked };
    geometry = is3D() ? volumeShape(options) : flatShape(options);
    updatePlane(centerLine);
  }

  function localizeOptions() {
    $("shape-kind").replaceChildren(...Object.entries(names[dimension]).map(([value, name]) => new Option(t(name), value)));
    $("shape-fill").replaceChildren(new Option(t(is3D() ? "Hueca" : "Contorno"), "false"),
      new Option(t(is3D() ? "Maciza" : "Relleno"), "true"));
    geometryOptions();
  }

  function setDimension(next) {
    dimension = next;
    view = is3D() ? "model" : "plane";
    layer = 1;
    choose(dimensionButtons, "shapeMode", dimension);
    localizeOptions();
    rebuild(true);
  }

  for (const button of modeButtons) button.addEventListener("click", () => {
    const shapes = button.dataset.mode === "shapes";
    if (shapes === !shapesPage.hidden) return;
    choose(modeButtons, "mode", button.dataset.mode);
    mosaicPage.hidden = shapes;
    $("mosaic-files").hidden = shapes;
    shapesPage.hidden = !shapes;
    if (!shapes) return;
    document.dispatchEvent(new Event("blockasso:shapes"));
    if (geometry) render();
    else setDimension(dimension);
  });

  for (const button of dimensionButtons) button.addEventListener("click", () => {
    if (dimension !== button.dataset.shapeMode) setDimension(button.dataset.shapeMode);
  });
  for (const button of viewButtons) button.addEventListener("click", () => {
    view = button.dataset.shapeView;
    render();
  });
  for (const button of directionButtons) button.addEventListener("click", () => {
    if (direction === button.dataset.shapeDirection) return;
    direction = button.dataset.shapeDirection;
    line = Math.ceil(lineLimit() / 2);
    view = "plane";
    render();
  });

  $("shape-kind").addEventListener("change", event => {
    settings[dimension].type = event.target.value;
    geometryOptions();
    rebuild(true);
  });
  $("shape-fill").addEventListener("change", event => {
    settings[dimension].filled = event.target.value === "true";
    geometryOptions();
    rebuild();
  });
  joinBlocks.addEventListener("change", () => rebuild());
  for (const key of ["start", "sweep", "x", "y", "z", "hole"]) {
    $(`shape-${key}`).addEventListener("change", event => {
      const input = event.target;
      settings[dimension][key] = bounded(input, settings[dimension][key]);
      input.value = settings[dimension][key];
      rebuild();
    });
  }

  function setRadius(input) {
    const config = settings["2d"];
    config.radius = bounded(input, config.radius);
    $("shape-radius").value = $("shape-radius-slider").value = config.radius;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => { if (!is3D()) rebuild(); });
  }
  $("shape-radius").addEventListener("change", event => setRadius(event.target));
  $("shape-radius-slider").addEventListener("input", event => setRadius(event.target));

  function setLayer(input) {
    layer = bounded(input, layer);
    view = "plane";
    updatePlane();
  }
  $("shape-layer").addEventListener("change", event => setLayer(event.target));
  $("shape-layer-slider").addEventListener("input", event => setLayer(event.target));
  $("shape-axis").addEventListener("change", event => {
    axis = event.target.value;
    layer = 1;
    view = "plane";
    updatePlane(true);
  });

  function setLine(value) {
    line = Math.max(1, Math.min(lineLimit(), value));
    view = "plane";
    render();
  }
  $("shape-line").addEventListener("change", event => setLine(bounded(event.target, line)));
  $("shape-line-prev").addEventListener("click", () => setLine(line - 1));
  $("shape-line-next").addEventListener("click", () => setLine(line + 1));
  $("shape-grid").addEventListener("click", event => {
    const rect = event.currentTarget.getBoundingClientRect();
    const row = direction === "row";
    const position = row ? (event.clientY - rect.top) / rect.height : (event.clientX - rect.left) / rect.width;
    const index = Math.floor(position * lineLimit());
    setLine(row && plane.rowAxis === "Y" ? plane.height - index : index + 1);
  });
  function requestOrbit() {
    if (orbitFrame !== null) return;
    orbitFrame = requestAnimationFrame(() => {
      orbitFrame = null;
      if (shapesPage.hidden || !is3D() || view !== "model") return;
      orbit(modelCanvas, geometry, camera, axis, layer);
      $("shape-zoom-out").disabled = camera.zoom <= minZoom;
      $("shape-zoom-in").disabled = camera.zoom >= maxZoom;
    });
  }

  function rotate(yaw, pitch = 0) {
    camera.yaw = (camera.yaw + yaw) % (2 * Math.PI);
    camera.pitch = Math.max(-pitchLimit, Math.min(pitchLimit, camera.pitch + pitch));
    requestOrbit();
  }

  function zoomBy(factor, anchorX = 0, anchorY = 0) {
    const zoom = Math.max(minZoom, Math.min(maxZoom, camera.zoom * factor));
    const ratio = zoom / camera.zoom;
    const limit = Math.max(0, zoom - 1) * .5;
    const offset = (current, anchor) => Math.max(-limit, Math.min(limit, current * ratio + anchor * (1 - ratio)));
    camera.offsetX = offset(camera.offsetX, anchorX);
    camera.offsetY = offset(camera.offsetY, anchorY);
    camera.zoom = zoom;
    requestOrbit();
  }

  function resetCamera() {
    camera = { ...initialCamera };
    requestOrbit();
  }

  modelCanvas.addEventListener("pointerdown", event => {
    if (drag || event.button !== 0) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    modelCanvas.setPointerCapture(event.pointerId);
    modelCanvas.classList.add("dragging");
  });
  window.addEventListener("pointermove", event => {
    if (drag?.id !== event.pointerId) return;
    if (!(event.buttons & 1)) {
      stopDrag(event);
      return;
    }
    rotate((drag.x - event.clientX) * .008, (event.clientY - drag.y) * .008);
    drag.x = event.clientX;
    drag.y = event.clientY;
  });
  function stopDrag(event) {
    if (!drag || (event.type !== "blur" && drag.id !== event.pointerId)) return;
    drag = null;
    modelCanvas.classList.remove("dragging");
  }
  for (const name of ["pointerup", "pointercancel", "blur"]) {
    window.addEventListener(name, stopDrag);
  }
  modelCanvas.addEventListener("lostpointercapture", stopDrag);
  modelCanvas.addEventListener("wheel", event => {
    if (event.ctrlKey || !event.deltaY) return;
    event.preventDefault();
    const rect = modelCanvas.getBoundingClientRect();
    const units = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1;
    zoomBy(Math.exp(-event.deltaY * units * .0018),
      (event.clientX - rect.left) / rect.width - .5, (event.clientY - rect.top) / rect.height - .5);
  }, { passive: false });

  const arrowStep = Math.PI / 12;
  const cameraKeys = {
    ArrowLeft: () => rotate(arrowStep), ArrowRight: () => rotate(-arrowStep),
    ArrowUp: () => rotate(0, arrowStep), ArrowDown: () => rotate(0, -arrowStep),
    "+": () => zoomBy(1.25), "-": () => zoomBy(.8), Home: resetCamera,
  };
  modelCanvas.addEventListener("keydown", event => {
    if (event.ctrlKey || event.altKey || event.metaKey || !Object.hasOwn(cameraKeys, event.key)) return;
    event.preventDefault();
    cameraKeys[event.key]();
  });
  $("shape-turn-left").addEventListener("click", () => rotate(Math.PI / 2));
  $("shape-turn-right").addEventListener("click", () => rotate(-Math.PI / 2));
  $("shape-zoom-in").addEventListener("click", () => zoomBy(1.25));
  $("shape-zoom-out").addEventListener("click", () => zoomBy(.8));
  $("shape-reset-view").addEventListener("click", resetCamera);
  new ResizeObserver(requestOrbit).observe(modelCanvas);
  document.addEventListener("blockasso:language", () => {
    if (!geometry) return;
    localizeOptions();
    render();
  });
  $("theme").addEventListener("click", render);
})();
