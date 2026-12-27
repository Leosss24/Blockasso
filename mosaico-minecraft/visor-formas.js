"use strict";

globalThis.BlockassoShapeView = (() => {
  function grid(canvas, plane, direction, line) {
    const root = getComputedStyle(document.documentElement);
    const { width, height, data, rowAxis } = plane;
    const unit = 20;
    canvas.width = width * unit;
    canvas.height = height * unit;
    canvas.style.setProperty("--plane-aspect", width / height);
    canvas.style.setProperty("--plane-width", `${Math.max(120, width * 27)}px`);
    const ctx = canvas.getContext("2d");
    const row = direction === "row";
    const selected = row && rowAxis === "Y" ? height - line : line - 1;
    const block = root.getPropertyValue("--shape-voxel");
    const active = root.getPropertyValue("--shape-active");
    ctx.fillStyle = root.getPropertyValue("--shape-track");
    ctx.fillRect(row ? 0 : selected * unit, row ? selected * unit : 0,
      row ? width * unit : unit, row ? unit : height * unit);

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (!data[y * width + x]) continue;
        ctx.fillStyle = (row ? y : x) === selected ? active : block;
        ctx.fillRect(x * unit, y * unit, unit, unit);
      }
    }

    ctx.strokeStyle = root.getPropertyValue("--shape-grid");
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x < width; x++) {
      ctx.moveTo(x * unit + .5, 0);
      ctx.lineTo(x * unit + .5, canvas.height);
    }
    for (let y = 0; y < height; y++) {
      ctx.moveTo(0, y * unit + .5);
      ctx.lineTo(canvas.width, y * unit + .5);
    }
    ctx.stroke();
  }

  const views = [
    { turn: (x, z) => [x, z], right: [1, 0], front: [0, 1] },
    { turn: (x, z, v) => [z, v.x - 1 - x], right: [0, 1], front: [-1, 0] },
    { turn: (x, z, v) => [v.x - 1 - x, v.z - 1 - z], right: [-1, 0], front: [0, -1] },
    { turn: (x, z, v) => [v.z - 1 - z, x], right: [0, -1], front: [1, 0] },
  ];

  function isometric(canvas, volume, rotation, axis, layer) {
    canvas.width = 960;
    canvas.height = 670;
    const ctx = canvas.getContext("2d");
    const view = views[rotation];
    const width = rotation % 2 ? volume.z : volume.x;
    const depth = rotation % 2 ? volume.x : volume.z;
    const scale = Math.min(880 / (width + depth), 570 / ((width + depth) * .5 + volume.y));
    const startX = (960 - (width - depth) * scale) / 2;
    const startY = (670 + (volume.y - (width + depth) * .5) * scale) / 2;
    const project = ([x, y, z]) => [startX + (x - z) * scale, startY + ((x + z) * .5 - y) * scale];
    const light = document.documentElement.dataset.theme === "light";
    const base = light ? ["#5d997c", "#326a51", "#47856a"] : ["#8bc5a2", "#468066", "#629e80"];
    const selected = light ? ["#eac56c", "#ad7634", "#c89043"] : ["#f1ce7b", "#af793e", "#d4a557"];
    ctx.strokeStyle = light ? "#16352c50" : "#101c18a0";
    ctx.lineWidth = Math.min(.7, scale * .14);

    function face(points, color) {
      ctx.beginPath();
      ctx.moveTo(...project(points[0]));
      for (let i = 1; i < points.length; i++) ctx.lineTo(...project(points[i]));
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.stroke();
    }

    const buckets = Array.from({ length: width + depth + volume.y }, () => []);
    for (let y = 0; y < volume.y; y++) {
      for (let z = 0; z < volume.z; z++) {
        for (let x = 0; x < volume.x; x++) {
          if (!volume.has(x, y, z)) continue;
          const top = !volume.has(x, y + 1, z);
          const right = !volume.has(x + view.right[0], y, z + view.right[1]);
          const front = !volume.has(x + view.front[0], y, z + view.front[1]);
          if (!top && !right && !front) continue;
          const [u, v] = view.turn(x, z, volume);
          const accent = (axis === "x" ? x : axis === "y" ? y : z) + 1 === layer;
          buckets[u + y + v].push({ u, y, v, top, right, front, accent });
        }
      }
    }
    for (const group of buckets) {
      for (const { u: x, y, v: z, top, right, front, accent } of group) {
        const colors = accent ? selected : base;
        if (right) face([[x + 1, y + 1, z], [x + 1, y, z], [x + 1, y, z + 1], [x + 1, y + 1, z + 1]], colors[1]);
        if (front) face([[x, y + 1, z + 1], [x + 1, y + 1, z + 1], [x + 1, y, z + 1], [x, y, z + 1]], colors[2]);
        if (top) face([[x, y + 1, z], [x + 1, y + 1, z], [x + 1, y + 1, z + 1], [x, y + 1, z + 1]], colors[0]);
      }
    }
  }

  return { grid, isometric };
})();
