"use strict";

globalThis.BlockassoShapeView = (() => {
  function resizeCanvas(canvas, width, height) {
    const density = Math.min(devicePixelRatio || 1, 2, Math.sqrt(4_000_000 / (width * height)));
    const pixelWidth = Math.round(width * density), pixelHeight = Math.round(height * density);
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    const ctx = canvas.getContext("2d");
    ctx.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0);
    ctx.clearRect(0, 0, width, height);
    return ctx;
  }

  function planeLayout(canvas, plane, camera) {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    const usableWidth = Math.max(1, width - 36), usableHeight = Math.max(1, height - 36);
    const base = Math.min(27, usableWidth / plane.width, usableHeight / plane.height);
    const maxZoom = 64 / base;
    const zoom = Math.max(1, Math.min(maxZoom, camera.zoom));
    const scale = base * zoom;
    const limitX = Math.max(0, (plane.width - usableWidth / scale) / 2);
    const limitY = Math.max(0, (plane.height - usableHeight / scale) / 2);
    const offsetX = Math.max(-limitX, Math.min(limitX, camera.offsetX));
    const offsetY = Math.max(-limitY, Math.min(limitY, camera.offsetY));
    return {
      width, height, zoom, maxZoom, base, scale, offsetX, offsetY,
      x: width / 2 + (offsetX - plane.width / 2) * scale,
      y: height / 2 + (offsetY - plane.height / 2) * scale,
    };
  }

  function grid(canvas, plane, direction, line, layout) {
    const root = getComputedStyle(document.documentElement);
    const { width, height, data, rowAxis } = plane;
    let ctx;
    if (layout) {
      if (!layout.width || !layout.height) return;
      ctx = resizeCanvas(canvas, layout.width, layout.height);
    } else {
      const scale = Math.min(20, 4096 / Math.max(width, height), Math.sqrt(4_000_000 / (width * height)));
      canvas.width = Math.ceil(width * scale);
      canvas.height = Math.ceil(height * scale);
      canvas.style.setProperty("--plane-aspect", width / height);
      canvas.style.setProperty("--plane-width", `${Math.max(120, width * 27)}px`);
      layout = { width: canvas.width, height: canvas.height, scale, x: 0, y: 0 };
      ctx = canvas.getContext("2d");
    }

    const { x, y, scale, width: viewportWidth, height: viewportHeight } = layout;
    const firstX = Math.max(0, Math.floor(-x / scale));
    const lastX = Math.min(width, Math.ceil((viewportWidth - x) / scale));
    const firstY = Math.max(0, Math.floor(-y / scale));
    const lastY = Math.min(height, Math.ceil((viewportHeight - y) / scale));
    const pixelX = canvas.width / viewportWidth, pixelY = canvas.height / viewportHeight;
    const screenX = col => Math.round((x + col * scale) * pixelX) / pixelX;
    const screenY = row => Math.round((y + row * scale) * pixelY) / pixelY;
    const rect = (col, row, endCol, endRow) => {
      const left = screenX(col), top = screenY(row);
      ctx.fillRect(left, top, screenX(endCol) - left, screenY(endRow) - top);
    };

    const row = direction === "row";
    const selected = row && rowAxis === "Y" ? height - line : line - 1;
    ctx.fillStyle = root.getPropertyValue("--input");
    rect(0, 0, width, height);
    ctx.fillStyle = root.getPropertyValue("--shape-track");
    if (row && selected >= firstY && selected < lastY) rect(firstX, selected, lastX, selected + 1);
    if (!row && selected >= firstX && selected < lastX) rect(selected, firstY, selected + 1, lastY);

    // Paint each occupied run together, including on densely filled large planes.
    ctx.fillStyle = root.getPropertyValue("--shape-voxel");
    for (let r = firstY; r < lastY; r++) {
      let start = firstX;
      while (start < lastX) {
        if (!data[r * width + start]) { start++; continue; }
        let end = start + 1;
        while (end < lastX && data[r * width + end]) end++;
        rect(start, r, end, r + 1);
        start = end;
      }
    }
    ctx.fillStyle = root.getPropertyValue("--shape-active");
    if (row && selected >= firstY && selected < lastY) {
      for (let c = firstX; c < lastX; c++) {
        if (data[selected * width + c]) rect(c, selected, c + 1, selected + 1);
      }
    }
    if (!row && selected >= firstX && selected < lastX) {
      for (let r = firstY; r < lastY; r++) {
        if (data[r * width + selected]) rect(selected, r, selected + 1, r + 1);
      }
    }

    ctx.strokeStyle = root.getPropertyValue("--shape-grid");
    ctx.lineWidth = 1 / pixelX;
    if (scale < 5) {
      ctx.strokeRect(screenX(0), screenY(0), screenX(width) - screenX(0), screenY(height) - screenY(0));
      return;
    }
    ctx.beginPath();
    for (let c = firstX; c <= lastX; c++) {
      const px = screenX(c) + .5 / pixelX;
      ctx.moveTo(px, screenY(firstY));
      ctx.lineTo(px, screenY(lastY));
    }
    for (let r = firstY; r <= lastY; r++) {
      const py = screenY(r) + .5 / pixelY;
      ctx.moveTo(screenX(firstX), py);
      ctx.lineTo(screenX(lastX), py);
    }
    ctx.stroke();
  }

  const surfaces = new WeakMap();
  // Each corner index stores its x, y and z offsets in three bits.
  const cubeFaces = [[0, 2, 6, 4], [1, 5, 7, 3], [0, 4, 5, 1], [2, 3, 7, 6], [0, 1, 3, 2], [4, 6, 7, 5]];
  const faceShades = [1, 1, 0, 0, 2, 2];

  function exposedVoxels(volume) {
    const { has } = volume;
    const voxels = [];
    for (let y = 0; y < volume.y; y++) {
      for (let z = 0; z < volume.z; z++) {
        for (let x = 0; x < volume.x; x++) {
          if (!has(x, y, z)) continue;
          const mask = Number(!has(x - 1, y, z)) | (!has(x + 1, y, z) << 1)
            | (!has(x, y - 1, z) << 2) | (!has(x, y + 1, z) << 3)
            | (!has(x, y, z - 1) << 4) | (!has(x, y, z + 1) << 5);
          if (mask) voxels.push({ x, y, z, mask });
        }
      }
    }
    return voxels;
  }

  function depthGroups(volume, facing) {
    let surface = surfaces.get(volume);
    if (!surface) {
      surface = { voxels: exposedVoxels(volume), orders: new Map() };
      surfaces.set(volume, surface);
    }
    const [xFront, yFront, zFront] = facing.map(normal => normal >= 0);
    const key = Number(xFront) | (yFront << 1) | (zFront << 2);
    if (!surface.orders.has(key)) {
      const groups = Array.from({ length: volume.x + volume.y + volume.z - 2 }, () => []);
      for (const voxel of surface.voxels) {
        const { x, y, z } = voxel;
        const depth = (xFront ? x : volume.x - 1 - x) + (yFront ? y : volume.y - 1 - y) + (zFront ? z : volume.z - 1 - z);
        groups[depth].push(voxel);
      }
      surface.orders.set(key, groups);
    }
    return surface.orders.get(key);
  }

  function orbit(canvas, volume, camera, axis, layer) {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    const ctx = resizeCanvas(canvas, width, height);

    const sinYaw = Math.sin(camera.yaw), cosYaw = Math.cos(camera.yaw);
    const sinPitch = Math.sin(camera.pitch), cosPitch = Math.cos(camera.pitch);
    const scale = camera.zoom * Math.min(width * .94 / Math.hypot(volume.x, volume.z),
      height * .92 / Math.hypot(volume.x, volume.y, volume.z));
    const alongX = cosYaw * scale, alongZ = -sinYaw * scale;
    const downX = sinYaw * sinPitch * scale, downY = -cosPitch * scale, downZ = cosYaw * sinPitch * scale;
    const startX = width * (.5 + camera.offsetX) - (volume.x * alongX + volume.z * alongZ) / 2;
    const startY = height * (.5 + camera.offsetY) - (volume.x * downX + volume.y * downY + volume.z * downZ) / 2;
    const corners = Array.from({ length: 8 }, (_, corner) => {
      const x = corner & 1, y = (corner >> 1) & 1, z = corner >> 2;
      return [x * alongX + z * alongZ, x * downX + y * downY + z * downZ];
    });
    const facing = [sinYaw, sinPitch, cosYaw];
    const visible = facing.flatMap((normal, index) => Math.abs(normal) < 1e-8 ? [] : [index * 2 + Number(normal > 0)]);
    const light = document.documentElement.dataset.theme === "light";
    const base = light ? ["#5d997c", "#326a51", "#47856a"] : ["#8bc5a2", "#468066", "#629e80"];
    const selected = light ? ["#eac56c", "#ad7634", "#c89043"] : ["#f1ce7b", "#af793e", "#d4a557"];
    const palette = [...base, ...selected];
    ctx.strokeStyle = light ? "#16352c50" : "#101c18a0";
    ctx.lineWidth = Math.min(.7, scale * .14);

    // Voxels on the same depth diagonal cannot occlude one another, so draw them together.
    for (const group of depthGroups(volume, facing)) {
      const paths = [];
      for (const { x, y, z, mask } of group) {
        const px = startX + x * alongX + z * alongZ;
        const py = startY + x * downX + y * downY + z * downZ;
        if (px < -scale * 2 || px > width + scale * 2 || py < -scale * 2 || py > height + scale * 2) continue;
        const highlight = (axis === "x" ? x : axis === "y" ? y : z) + 1 === layer;
        for (const face of visible) {
          if (!(mask & (1 << face))) continue;
          const shade = faceShades[face] + (highlight ? 3 : 0);
          const path = paths[shade] ??= new Path2D();
          const [a, b, c, d] = cubeFaces[face];
          path.moveTo(px + corners[a][0], py + corners[a][1]);
          path.lineTo(px + corners[b][0], py + corners[b][1]);
          path.lineTo(px + corners[c][0], py + corners[c][1]);
          path.lineTo(px + corners[d][0], py + corners[d][1]);
          path.closePath();
        }
      }
      paths.forEach((path, shade) => {
        ctx.fillStyle = palette[shade];
        ctx.fill(path);
        ctx.stroke(path);
      });
    }
  }

  return { grid, orbit, planeLayout };
})();
