"use strict";

(() => {
  const { flatShape, volumeShape, slice, lineRuns, blockParts } = BlockassoGeometry;
  const { grid, labelPlanRuns, orbit, planeLayout, pickSphereDirection } = BlockassoShapeView;
  const { t, number, percent } = BlockassoLanguage;
  const $ = id => document.getElementById(id);
  const names = {
    "2d": { circle: "Círculo", semicircle: "Semicírculo", arc: "Arco" },
    "3d": {
      sphere: "Esfera", dome: "Domo", torus: "Toro", cone: "Cono", cylinder: "Cilindro",
      pyramid: "Pirámide", arcade: "Arcada", column: "Columna decorativa",
    },
  };
  const settings = {
    "2d": { type: "circle", diameter: 25, radius: 12, start: 0, sweep: 120, filled: false },
    "3d": { type: "sphere", x: 25, y: 25, z: 25, hole: 40, sides: 0, filled: false },
  };
  const arcade = { profile: "round", span: 13, support: 8, wall: 2, archDepth: 3, archCount: 3, gap: 0 };
  const archRises = { segmental: 4, pointed: 10, horseshoe: 10 };
  const column = { style: "smooth", x: 15, y: 30, z: 15, turns: 1, trim: true, base: "auto", capital: "auto" };
  const dish = { size: 44, cutDepth: 35, direction: undefined };
  const archFields = { span: "span", support: "support", wall: "wall", depth: "archDepth", count: "archCount", gap: "gap" };
  const mosaicPage = $("mosaic-workspace");
  const shapesPage = $("shapes-workspace");
  const modelCanvas = $("shape-isometric");
  const planCanvas = $("shape-grid");
  const planCounts = $("shape-plan-counts");
  const joinBlocks = $("shape-join-blocks");
  const useParts = $("shape-use-parts");
  const deathStar = $("shape-death-star");
  const material = $("shape-material");
  const initialCamera = { yaw: Math.PI / 4, pitch: Math.PI / 6, zoom: 1, offsetX: 0, offsetY: 0 };
  const initialPlanCamera = { zoom: 1, offsetX: 0, offsetY: 0 };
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
  let planCamera = { ...initialPlanCamera };
  let drag;
  let planDrag;
  let geometry;
  let plane;
  let frame;
  let orbitFrame = null;
  let planFrame = null;
  let placingDish = false;

  const is3D = () => dimension === "3d";
  const hasDish = () => is3D() && settings[dimension].type === "sphere" && deathStar.checked;
  const lineLimit = () => direction === "row" ? plane.height : plane.width;
  const bounded = (input, fallback) => {
    const value = Number.isFinite(input.valueAsNumber) ? Math.round(input.valueAsNumber) : fallback;
    return Math.max(Number(input.min), Math.min(Number(input.max), value));
  };
  const blockCount = count => count === 1 ? t("1 bloque") : t("{count} bloques", { count: number(count) });

  function choose(buttons, key, value) {
    for (const button of buttons) button.setAttribute("aria-pressed", String(button.dataset[key] === value));
  }

  function archRiseLimits() {
    const half = arcade.span / 2;
    switch (arcade.profile) {
      case "segmental": return { min: 1, max: Math.max(1, Math.ceil(half) - 1) };
      case "pointed": return { min: Math.floor(half) + 1, max: 35 };
      case "horseshoe": return { min: 3, max: 35 };
      default: return { min: Math.ceil(half), max: Math.ceil(half) };
    }
  }

  function arcRise() {
    const { min, max } = archRiseLimits();
    return Math.max(min, Math.min(max, archRises[arcade.profile] ?? min));
  }

  function syncArcRise() {
    const input = $("shape-arch-rise");
    const { min, max } = archRiseLimits();
    input.min = min;
    input.max = max;
    input.readOnly = arcade.profile === "round";
    input.value = arcRise();
  }

  function geometryOptions() {
    const selected = settings[dimension];
    const architectural = selected.type === "arcade" || selected.type === "column";
    $("shape-2d-settings").hidden = is3D();
    $("shape-3d-settings").hidden = !is3D();
    $("shape-hole-field").hidden = selected.type !== "torus";
    $("shape-death-star-field").hidden = selected.type !== "sphere";
    $("shape-dome-field").hidden = selected.type !== "dome";
    $("shape-size-fields").hidden = selected.type === "arcade";
    $("shape-arcade-settings").hidden = selected.type !== "arcade";
    $("shape-column-settings").hidden = selected.type !== "column";
    $("shape-parts-field").hidden = !architectural;
    $("shape-column-turns-field").hidden = column.style !== "spiral";
    $("shape-column-trims").hidden = !column.trim;
    $("shape-diameter-field").hidden = selected.type === "arc";
    $("shape-radius-field").hidden = selected.type !== "arc";
    $("shape-angle-settings").hidden = selected.type !== "arc" && selected.type !== "semicircle";
    $("shape-angle-note").hidden = $("shape-angle-settings").hidden;
    $("shape-sweep-field").hidden = selected.type !== "arc";
    $("shape-fill-field").hidden = selected.type === "arc" || architectural;
    $("shape-join-field").hidden = architectural || selected.type === "pyramid" || (selected.type !== "arc" && selected.filled);
    $("shape-kind").value = selected.type;
    $("shape-fill").value = String(selected.filled);
    if (is3D() && selected.type !== "arcade") {
      const { type, sides } = selected;
      const size = type === "column" ? column : selected;
      const round = ["sphere", "cylinder", "cone"].includes(type) || (type === "dome" && !sides);
      const labels = {
        x: type === "torus" ? "X · Diámetro exterior" : round ? "X · Diámetro" : "X · Ancho",
        y: type === "sphere" ? "Y · Diámetro" : "Y · Altura",
        z: type === "torus" ? "Z · Diámetro exterior" : round ? "Z · Diámetro" : "Z · Fondo",
      };
      for (const [axis, label] of Object.entries(labels)) {
        const input = $(`shape-${axis}`);
        input.min = type === "column" && axis !== "y" ? 2 : 3;
        input.value = size[axis];
        $(`shape-${axis}-label`).textContent = t(label);
      }
    }
    if (selected.type === "arcade") syncArcRise();
  }

  function pieceLabel(id) {
    const piece = blockParts[id];
    if (piece.kind === "block") return t("Bloque entero");
    if (piece.kind === "slab") return t(piece.top ? "Losa superior" : "Losa inferior");
    const direction = piece.dx < 0 ? "X− ←" : piece.dx > 0 ? "X+ →" : piece.dz < 0 ? "Z− ↑" : "Z+ ↓";
    return `${t(piece.top ? "Escalera invertida" : "Escalera normal")} · ${direction}`;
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
    $("shape-runs").replaceChildren(...result.ranges.map(([first, last, piece]) => {
      const item = document.createElement("li");
      const range = document.createElement("strong");
      const count = document.createElement("span");
      range.textContent = `${result.axis} ${first === last ? first : `${first}–${last}`}`;
      count.textContent = blockCount(last - first + 1);
      item.append(range, count);
      if (piece) {
        const label = document.createElement("small");
        label.className = "shape-run-piece";
        label.textContent = pieceLabel(piece);
        item.append(label);
      }
      return item;
    }));
    $("shape-runs").hidden = result.ranges.length === 0;
  }

  function render() {
    if (shapesPage.hidden || !geometry) return;
    const model = is3D() && view === "model";
    const selected = settings[dimension];
    $("shape-title").textContent = t(hasDish() ? "Estrella de la Muerte" : names[dimension][selected.type]);
    $("shape-dimensions").textContent = is3D()
      ? `X ${geometry.x} × Y ${geometry.y} × Z ${geometry.z}`
      : t("{width} columnas × {height} filas", geometry);
    $("shape-total").textContent = t("{blocks} en total", { blocks: blockCount(geometry.count) });
    const materials = geometry.materialCounts;
    $("shape-materials").hidden = !materials;
    $("shape-piece-note").hidden = !materials?.stair;
    if (materials) {
      for (const [kind, count] of Object.entries(materials)) {
        const label = $(`shape-${kind}-count`);
        label.parentElement.hidden = count === 0;
        label.textContent = number(count);
      }
    }
    $("shape-plane-status").textContent = is3D()
      ? t("{axis} {layer} de {size} · {blocks} en el plano",
        { axis: axis.toUpperCase(), layer, size: geometry[axis], blocks: blockCount(plane.count) })
      : `${t(direction === "row" ? "Fila" : "Columna")} ${line}`;
    $("shape-view-options").hidden = !is3D();
    $("shape-layer-controls").hidden = !is3D();
    $("shape-plan-controls").hidden = is3D();
    $("shape-plan-hint").hidden = is3D();
    $("shape-plane").hidden = model;
    $("shape-plane").classList.toggle("zoomable", !is3D());
    planCanvas.tabIndex = is3D() ? -1 : 0;
    if (is3D()) planCanvas.removeAttribute("aria-describedby");
    else planCanvas.setAttribute("aria-describedby", "shape-plan-hint shape-plan-keys");
    $("shape-model").hidden = !model;
    $("shape-dish-settings").hidden = !hasDish();
    if (!model || !hasDish()) placingDish = false;
    $("shape-dish-place").setAttribute("aria-pressed", String(placingDish));
    modelCanvas.classList.toggle("placing-dish", placingDish);
    modelCanvas.setAttribute("aria-describedby", placingDish
      ? "shape-orbit-hint shape-orbit-keys shape-dish-note" : "shape-orbit-hint shape-orbit-keys");
    choose(viewButtons, "shapeView", view);

    if (is3D()) {
      paintMaterialSwatch();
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
      requestPlan();
    }
    paintGuide();
  }

  function paintMaterialSwatch() {
    const swatch = $("shape-material-swatch");
    const ctx = swatch.getContext("2d");
    const preview = BlockassoMaterials.appearance(material.value);
    if (preview) ctx.drawImage(preview.tiles[0], 0, 0);
    else {
      ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--shape-voxel");
      ctx.fillRect(0, 0, swatch.width, swatch.height);
    }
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
    const options = { ...settings[dimension], joinBlocks: joinBlocks.checked, useParts: useParts.checked, deathStar: deathStar.checked, dish };
    if (options.type === "arcade") Object.assign(options, arcade, { rise: arcRise() });
    if (options.type === "column") Object.assign(options, column);
    const updated = is3D() ? volumeShape(options) : flatShape(options);
    if (!is3D() && (centerLine || updated.width !== geometry?.width || updated.height !== geometry?.height)) {
      planCamera = { ...initialPlanCamera };
    }
    geometry = updated;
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
  useParts.addEventListener("change", () => rebuild());
  deathStar.addEventListener("change", () => rebuild());
  material.addEventListener("change", render);
  for (const [id, key] of Object.entries({ size: "size", depth: "cutDepth" })) {
    $(`shape-dish-${id}`).addEventListener("change", event => {
      dish[key] = bounded(event.target, dish[key]);
      event.target.value = dish[key];
      rebuild();
    });
  }
  $("shape-dish-place").addEventListener("click", () => {
    if (!hasDish()) return;
    placingDish = !placingDish;
    view = "model";
    render();
    if (placingDish) {
      modelCanvas.scrollIntoView({ block: "nearest" });
      modelCanvas.focus({ preventScroll: true });
    }
  });
  for (const key of ["start", "sweep", "x", "y", "z", "hole"]) {
    $(`shape-${key}`).addEventListener("change", event => {
      const input = event.target;
      const selected = settings[dimension].type === "column" ? column : settings[dimension];
      selected[key] = bounded(input, selected[key]);
      input.value = selected[key];
      rebuild();
    });
  }
  $("shape-dome-sides").addEventListener("change", event => {
    settings["3d"].sides = Number(event.target.value);
    geometryOptions();
    rebuild();
  });
  for (const [id, key] of Object.entries(archFields)) {
    $(`shape-arch-${id}`).addEventListener("change", event => {
      arcade[key] = bounded(event.target, arcade[key]);
      event.target.value = arcade[key];
      syncArcRise();
      rebuild();
    });
  }
  $("shape-arch-profile").addEventListener("change", event => {
    arcade.profile = event.target.value;
    syncArcRise();
    rebuild();
  });
  $("shape-arch-rise").addEventListener("change", event => {
    if (event.target.readOnly) return;
    archRises[arcade.profile] = bounded(event.target, arcRise());
    syncArcRise();
    rebuild();
  });
  $("shape-column-style").addEventListener("change", event => {
    column.style = event.target.value;
    $("shape-column-turns-field").hidden = column.style !== "spiral";
    rebuild();
  });
  $("shape-column-turns").addEventListener("change", event => {
    column.turns = bounded(event.target, column.turns);
    event.target.value = column.turns;
    rebuild();
  });
  $("shape-column-trim").addEventListener("change", event => {
    column.trim = event.target.checked;
    $("shape-column-trims").hidden = !column.trim;
    rebuild();
  });
  for (const end of ["base", "capital"]) {
    $(`shape-column-${end}`).addEventListener("change", event => {
      column[end] = event.target.value;
      rebuild();
    });
  }

  function setPlanSize(key, input) {
    const config = settings["2d"];
    config[key] = bounded(input, config[key]);
    $(`shape-${key}`).value = $(`shape-${key}-slider`).value = config[key];
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => { if (!is3D()) rebuild(); });
  }
  for (const key of ["diameter", "radius"]) {
    $(`shape-${key}`).addEventListener("change", event => setPlanSize(key, event.target));
    $(`shape-${key}-slider`).addEventListener("input", event => setPlanSize(key, event.target));
  }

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
    if (!is3D()) {
      const layout = planeLayout(planCanvas, plane, planCamera);
      const row = direction === "row";
      const size = row ? layout.height : layout.width;
      const position = (row ? layout.y : layout.x) + (line - .5) * layout.scale;
      if (position < 0 || position >= size) {
        const distance = size / 2 - position;
        panPlan(row ? 0 : distance, row ? distance : 0);
      }
    }
    render();
  }
  $("shape-line").addEventListener("change", event => setLine(bounded(event.target, line)));
  $("shape-line-prev").addEventListener("click", () => setLine(line - 1));
  $("shape-line-next").addEventListener("click", () => setLine(line + 1));
  planCanvas.addEventListener("click", event => {
    if (!is3D()) return;
    const rect = planCanvas.getBoundingClientRect();
    const row = direction === "row";
    const position = row ? (event.clientY - rect.top) / rect.height : (event.clientX - rect.left) / rect.width;
    const index = Math.floor(position * lineLimit());
    setLine(row && plane.rowAxis === "Y" ? plane.height - index : index + 1);
  });

  function selectPlanLine(event) {
    const rect = planCanvas.getBoundingClientRect();
    const layout = planeLayout(planCanvas, plane, planCamera);
    const x = Math.floor((event.clientX - rect.left - layout.x) / layout.scale);
    const y = Math.floor((event.clientY - rect.top - layout.y) / layout.scale);
    if (x >= 0 && x < plane.width && y >= 0 && y < plane.height) setLine((direction === "row" ? y : x) + 1);
  }

  function requestPlan() {
    if (planFrame !== null) return;
    planFrame = requestAnimationFrame(() => {
      planFrame = null;
      if (shapesPage.hidden || $("shape-plane").hidden || !plane) return;
      const layout = is3D() ? undefined : planeLayout(planCanvas, plane, planCamera);
      grid(planCanvas, plane, direction, line, layout);
      labelPlanRuns(planCounts, planCanvas, plane, direction, line, layout);
      if (!layout) return;
      $("shape-plan-scale").textContent = percent(layout.zoom);
      $("shape-plan-out").disabled = layout.zoom <= 1;
      $("shape-plan-in").disabled = layout.zoom >= layout.maxZoom;
    });
  }

  function movePlanCamera(zoom, offsetX, offsetY) {
    const bounded = planeLayout(planCanvas, plane, { zoom, offsetX, offsetY });
    planCamera = { zoom: bounded.zoom, offsetX: bounded.offsetX, offsetY: bounded.offsetY };
    requestPlan();
  }

  function zoomPlan(factor, anchorX = 0, anchorY = 0) {
    const layout = planeLayout(planCanvas, plane, planCamera);
    const zoom = Math.max(1, Math.min(layout.maxZoom, layout.zoom * factor));
    const shift = 1 / (layout.base * zoom) - 1 / layout.scale;
    movePlanCamera(zoom, layout.offsetX + anchorX * shift, layout.offsetY + anchorY * shift);
  }

  function zoomPlanFromGuide(factor) {
    const layout = planeLayout(planCanvas, plane, planCamera);
    const row = direction === "row";
    const across = row ? layout.height : layout.width;
    const along = row ? layout.width : layout.height;
    const position = (row ? layout.y : layout.x) + (line - .5) * layout.scale;
    if (position < 0 || position >= across) { zoomPlan(factor); return; }
    const start = row ? layout.x : layout.y;
    let anchor = along / 2;
    let distance = Infinity;
    for (const [first, last] of lineRuns(plane, direction, line).ranges) {
      const low = Math.max(0, start + (first - .5) * layout.scale);
      const high = Math.min(along, start + (last - .5) * layout.scale);
      if (low > high) continue;
      const candidate = Math.max(low, Math.min(high, along / 2));
      const difference = Math.abs(candidate - along / 2);
      if (difference < distance) {
        anchor = candidate;
        distance = difference;
      }
    }
    const x = (row ? anchor : position) - layout.width / 2;
    const y = (row ? position : anchor) - layout.height / 2;
    zoomPlan(factor, x, y);
  }

  function panPlan(dx, dy) {
    const layout = planeLayout(planCanvas, plane, planCamera);
    movePlanCamera(layout.zoom, layout.offsetX + dx / layout.scale, layout.offsetY + dy / layout.scale);
  }

  function fitPlan() {
    planCamera = { ...initialPlanCamera };
    requestPlan();
  }

  planCanvas.addEventListener("pointerdown", event => {
    if (is3D() || planDrag || event.button !== 0) return;
    planDrag = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
    planCanvas.setPointerCapture(event.pointerId);
  });
  window.addEventListener("pointermove", event => {
    if (planDrag?.id !== event.pointerId) return;
    if (is3D() || !(event.buttons & 1)) { stopPlanDrag(event); return; }
    const dx = event.clientX - planDrag.x, dy = event.clientY - planDrag.y;
    if (!planDrag.moved && Math.hypot(dx, dy) < 4) return;
    planDrag.moved = true;
    planCanvas.classList.add("dragging");
    panPlan(dx, dy);
    planDrag.x = event.clientX;
    planDrag.y = event.clientY;
  });
  function stopPlanDrag(event) {
    if (!planDrag || (event.type !== "blur" && planDrag.id !== event.pointerId)) return;
    const select = event.type === "pointerup" && !planDrag.moved && !is3D() && !shapesPage.hidden;
    planDrag = null;
    planCanvas.classList.remove("dragging");
    if (select) selectPlanLine(event);
  }
  for (const name of ["pointerup", "pointercancel", "blur"]) window.addEventListener(name, stopPlanDrag);
  planCanvas.addEventListener("lostpointercapture", stopPlanDrag);
  planCanvas.addEventListener("wheel", event => {
    if (is3D() || event.ctrlKey || !event.deltaY) return;
    event.preventDefault();
    const rect = planCanvas.getBoundingClientRect();
    const units = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1;
    zoomPlan(Math.exp(-event.deltaY * units * .0024),
      event.clientX - rect.left - rect.width / 2, event.clientY - rect.top - rect.height / 2);
  }, { passive: false });

  const planKeys = {
    ArrowLeft: () => panPlan(40, 0), ArrowRight: () => panPlan(-40, 0),
    ArrowUp: () => panPlan(0, 40), ArrowDown: () => panPlan(0, -40),
    "+": () => zoomPlanFromGuide(1.5), "-": () => zoomPlanFromGuide(1 / 1.5), Home: fitPlan,
  };
  planCanvas.addEventListener("keydown", event => {
    if (is3D() || event.ctrlKey || event.altKey || event.metaKey || !Object.hasOwn(planKeys, event.key)) return;
    event.preventDefault();
    planKeys[event.key]();
  });
  $("shape-plan-in").addEventListener("click", () => zoomPlanFromGuide(1.5));
  $("shape-plan-out").addEventListener("click", () => zoomPlanFromGuide(1 / 1.5));
  $("shape-plan-reset").addEventListener("click", fitPlan);
  new ResizeObserver(requestPlan).observe(planCanvas);

  function requestOrbit() {
    if (orbitFrame !== null) return;
    orbitFrame = requestAnimationFrame(() => {
      orbitFrame = null;
      if (shapesPage.hidden || !is3D() || view !== "model") return;
      orbit(modelCanvas, geometry, camera, axis, layer, BlockassoMaterials.appearance(material.value));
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

  function placeDishAt(x, y) {
    const direction = pickSphereDirection(modelCanvas, geometry, camera, x, y);
    if (!direction) return;
    dish.direction = direction;
    placingDish = false;
    rebuild();
  }

  modelCanvas.addEventListener("pointerdown", event => {
    if (drag || event.button !== 0) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
    modelCanvas.setPointerCapture(event.pointerId);
  });
  window.addEventListener("pointermove", event => {
    if (drag?.id !== event.pointerId) return;
    if (!(event.buttons & 1)) {
      stopDrag(event);
      return;
    }
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true;
    modelCanvas.classList.add("dragging");
    rotate(-dx * .008, dy * .008);
    drag.x = event.clientX;
    drag.y = event.clientY;
  });
  function stopDrag(event) {
    if (!drag || (event.type !== "blur" && drag.id !== event.pointerId)) return;
    const place = event.type === "pointerup" && !drag.moved && placingDish && hasDish() && !shapesPage.hidden;
    drag = null;
    modelCanvas.classList.remove("dragging");
    if (place) {
      const rect = modelCanvas.getBoundingClientRect();
      placeDishAt(event.clientX - rect.left, event.clientY - rect.top);
    }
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
    if (placingDish && (event.key === "Escape" || event.key === "Enter")) {
      event.preventDefault();
      if (event.key === "Enter") placeDishAt(modelCanvas.clientWidth / 2, modelCanvas.clientHeight / 2);
      else { placingDish = false; render(); }
      return;
    }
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
