"use strict";

globalThis.BlockassoShapeView = (() => {
  const { blockParts, lineRuns, subcells } = BlockassoGeometry;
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
    const pieceColors = ["", root.getPropertyValue("--shape-voxel"),
      root.getPropertyValue("--shape-slab"), root.getPropertyValue("--shape-stair")];
    const cells = plane.parts ?? data;
    const colorIndex = id => id >= 4 ? 3 : id >= 2 ? 2 : id;
    for (let r = firstY; r < lastY; r++) {
      let start = firstX;
      while (start < lastX) {
        const color = colorIndex(cells[r * width + start]);
        if (!color) { start++; continue; }
        let end = start + 1;
        while (end < lastX && colorIndex(cells[r * width + end]) === color) end++;
        ctx.fillStyle = pieceColors[color];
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

  function labelPlanRuns(overlay, canvas, plane, direction, line, layout) {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    const { x, y } = layout ?? { x: 0, y: 0 };
    const cellWidth = layout?.scale ?? width / plane.width;
    const cellHeight = layout?.scale ?? height / plane.height;
    const cellSize = Math.min(cellWidth, cellHeight);
    overlay.replaceChildren();
    if (cellSize < 6) return;

    overlay.style.left = `${canvas.offsetLeft + canvas.clientLeft}px`;
    overlay.style.top = `${canvas.offsetTop + canvas.clientTop}px`;
    overlay.style.width = `${width}px`;
    overlay.style.height = `${height}px`;
    const compact = cellSize < 19;
    overlay.classList.toggle("compact", compact);

    const row = direction === "row";
    const reversed = plane.rowAxis === "Y";
    const cross = row
      ? y + (reversed ? plane.height - line + .5 : line - .5) * cellHeight
      : x + (line - .5) * cellWidth;
    const crossLimit = row ? height : width;
    if (cross < 0 || cross >= crossLimit) return;

    const alongStart = row ? x : y;
    const alongSize = row ? cellWidth : cellHeight;
    const alongLimit = row ? width : height;
    const { ranges } = lineRuns(plane, direction, line);
    if (!row && reversed) ranges.reverse();
    let previousEnd = -2;
    for (const [first, last] of ranges) {
      const start = !row && reversed ? plane.height - last : first - 1;
      const end = !row && reversed ? plane.height - first + 1 : last;
      const visibleStart = Math.max(0, alongStart + start * alongSize);
      const visibleEnd = Math.min(alongLimit, alongStart + end * alongSize);
      if (visibleEnd - visibleStart < 3) continue;

      const count = String(last - first + 1);
      const badgeWidth = compact ? 7 * count.length + 4 : 8 * count.length + 10;
      const badgeHeight = compact ? 13 : 18;
      const halfAlong = (row ? badgeWidth : badgeHeight) / 2;
      const halfCross = (row ? badgeHeight : badgeWidth) / 2;
      const center = Math.max(halfAlong, Math.min(alongLimit - halfAlong, (visibleStart + visibleEnd) / 2));
      if (center - halfAlong < previousEnd + 2) continue;
      previousEnd = center + halfAlong;
      const crossCenter = Math.max(halfCross, Math.min(crossLimit - halfCross, cross));

      const badge = document.createElement("span");
      badge.textContent = count;
      badge.style.width = `${badgeWidth}px`;
      badge.style.height = `${badgeHeight}px`;
      badge.style.left = `${row ? center : crossCenter}px`;
      badge.style.top = `${row ? crossCenter : center}px`;
      overlay.append(badge);
    }
  }

  const surfaces = new WeakMap();
  const partialSurfaces = new WeakMap();
  // Each corner index stores its x, y and z offsets in three bits.
  const cubeFaces = [[0, 2, 6, 4], [1, 5, 7, 3], [0, 4, 5, 1], [2, 3, 7, 6], [0, 1, 3, 2], [4, 6, 7, 5]];
  const faceSteps = [[-1, 0, 0], [1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1]];
  const faceShades = [1, 1, 0, 0, 2, 2];
  const faceEdges = cubeFaces.map((corners, face) => corners.map((corner, i) => {
    const tangent = corner ^ corners[(i + 1) % 4];
    const side = 7 ^ tangent ^ (1 << (face >> 1));
    const direction = corner & side ? 1 : -1;
    return [side === 1 ? direction : 0, side === 2 ? direction : 0, side === 4 ? direction : 0];
  }));
  // Side textures run horizontally and downwards. Top and bottom use X and Z.
  const tileCorners = [[2, 6, 0], [3, 7, 1], [0, 1, 4], [2, 3, 6], [2, 3, 0], [6, 7, 4]];

  function renderVolume(volume) {
    if (!volume.parts) return volume;
    if (partialSurfaces.has(volume)) return partialSurfaces.get(volume);
    const { x, y, z, parts } = volume;
    const expanded = {
      x: 2 * x, y: 2 * y, z: 2 * z,
      has(i, j, k) {
        if (i < 0 || j < 0 || k < 0 || i >= 2 * x || j >= 2 * y || k >= 2 * z) return false;
        const id = parts[((j >> 1) * z + (k >> 1)) * x + (i >> 1)];
        const bit = (i & 1) | ((j & 1) << 1) | ((k & 1) << 2);
        return Boolean(blockParts[id].mask & (1 << bit));
      },
      forEachSolid(visit) {
        for (let j = 0; j < y; j++) {
          for (let k = 0; k < z; k++) {
            for (let i = 0; i < x; i++) {
              const id = parts[(j * z + k) * x + i];
              if (!id) continue;
              const mask = blockParts[id].mask;
              for (let bit = 0; bit < subcells.length; bit++) {
                if (!(mask & (1 << bit))) continue;
                const [dx, dy, dz] = subcells[bit];
                visit(2 * i + dx, 2 * j + dy, 2 * k + dz);
              }
            }
          }
        }
      },
    };
    partialSurfaces.set(volume, expanded);
    return expanded;
  }

  function exposedVoxels(volume) {
    const { has } = volume;
    const voxels = [];
    function add(x, y, z) {
      const mask = Number(!has(x - 1, y, z)) | (!has(x + 1, y, z) << 1)
        | (!has(x, y - 1, z) << 2) | (!has(x, y + 1, z) << 3)
        | (!has(x, y, z - 1) << 4) | (!has(x, y, z + 1) << 5);
      if (!mask) return;
      const edges = volume.forEachSolid ? faceSteps.map(([fx, fy, fz], face) => {
        if (!(mask & (1 << face))) return 0;
        let visible = 0;
        for (const [edge, [dx, dy, dz]] of faceEdges[face].entries()) {
          const i = x + dx, j = y + dy, k = z + dz;
          const sameBlock = (i >> 1) === (x >> 1) && (j >> 1) === (y >> 1) && (k >> 1) === (z >> 1);
          if (!sameBlock || !has(i, j, k) || has(i + fx, j + fy, k + fz)) visible |= 1 << edge;
        }
        return visible;
      }) : undefined;
      const recessed = volume.inRecess ? faceSteps.reduce((result, [dx, dy, dz], face) =>
        volume.inRecess(x + dx, y + dy, z + dz) ? result | (1 << face) : result, 0) : 0;
      voxels.push({ x, y, z, mask, edges, recessed });
    }

    if (volume.forEachSolid) {
      volume.forEachSolid(add);
      return voxels;
    }
    for (let y = 0; y < volume.y; y++) {
      for (let z = 0; z < volume.z; z++) {
        for (let x = 0; x < volume.x; x++) {
          if (has(x, y, z)) add(x, y, z);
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

  function orbitProjection(width, height, model, camera) {
    const sinYaw = Math.sin(camera.yaw), cosYaw = Math.cos(camera.yaw);
    const sinPitch = Math.sin(camera.pitch), cosPitch = Math.cos(camera.pitch);
    const scale = camera.zoom * Math.min(width * .94 / Math.hypot(model.x, model.z),
      height * .92 / Math.hypot(model.x, model.y, model.z));
    return {
      scale,
      right: [cosYaw, 0, -sinYaw],
      down: [sinYaw * sinPitch, -cosPitch, cosYaw * sinPitch],
      front: [sinYaw * cosPitch, sinPitch, cosYaw * cosPitch],
      centerX: width * (.5 + camera.offsetX),
      centerY: height * (.5 + camera.offsetY),
    };
  }

  function pickSphereDirection(canvas, volume, camera, x, y) {
    const projection = orbitProjection(canvas.clientWidth, canvas.clientHeight, volume, camera);
    if (!projection.scale) return null;
    const right = (x - projection.centerX) / projection.scale;
    const down = (y - projection.centerY) / projection.scale;
    const radii = [volume.x / 2, volume.y / 2, volume.z / 2];
    const origin = radii.map((radius, i) => (right * projection.right[i] + down * projection.down[i]) / radius);
    const ray = radii.map((radius, i) => projection.front[i] / radius);
    const dot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);
    const a = dot(ray, ray), b = dot(origin, ray);
    const discriminant = b * b - a * (dot(origin, origin) - 1);
    if (discriminant < 0) return null;
    const near = (-b + Math.sqrt(discriminant)) / a;
    return origin.map((value, i) => value + near * ray[i]);
  }

  function orbit(canvas, volume, camera, axis, layer, material) {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    const ctx = resizeCanvas(canvas, width, height);
    const subdivision = volume.parts ? 2 : 1;
    const model = renderVolume(volume);
    const { scale, right, down, front: facing, centerX, centerY } = orbitProjection(width, height, model, camera);
    const alongX = right[0] * scale, alongZ = right[2] * scale;
    const [downX, downY, downZ] = down.map(value => value * scale);
    const startX = centerX - (model.x * alongX + model.z * alongZ) / 2;
    const startY = centerY - (model.x * downX + model.y * downY + model.z * downZ) / 2;
    const corners = Array.from({ length: 8 }, (_, corner) => {
      const x = corner & 1, y = (corner >> 1) & 1, z = corner >> 2;
      return [x * alongX + z * alongZ, x * downX + y * downY + z * downZ];
    });
    const visible = facing.flatMap((normal, index) => Math.abs(normal) < 1e-8 ? [] : [index * 2 + Number(normal > 0)]);
    const light = document.documentElement.dataset.theme === "light";
    const base = light ? ["#5d997c", "#326a51", "#47856a"] : ["#8bc5a2", "#468066", "#629e80"];
    const selected = light ? ["#eac56c", "#ad7634", "#c89043"] : ["#f1ce7b", "#af793e", "#d4a557"];
    const shadow = light ? ["#487761", "#274e40", "#356650"] : ["#598e76", "#2d5747", "#3b7059"];
    const palette = material ? [...material.colors.slice(0, 3), ...selected, ...material.colors.slice(3)]
      : [...base, ...selected, ...shadow];
    ctx.strokeStyle = light ? "#16352c50" : "#101c18a0";
    ctx.lineWidth = Math.min(.7, scale * subdivision * .14);
    ctx.imageSmoothingEnabled = false;
    const pixelX = canvas.width / width, pixelY = canvas.height / height;
    const textureSize = BlockassoMaterials.size / subdivision;
    const textures = material && scale * subdivision >= 8 ? tileCorners.map(([a, b, d]) => {
      const [x, y] = corners[a];
      const [ux, uy] = [corners[b][0] - x, corners[b][1] - y];
      const [vx, vy] = [corners[d][0] - x, corners[d][1] - y];
      if (Math.abs(ux * vy - uy * vx) * subdivision ** 2 < 40) return null;
      return { x, y, ux: ux * pixelX, uy: uy * pixelY, vx: vx * pixelX, vy: vy * pixelY };
    }) : [];

    // Voxels on the same depth diagonal cannot occlude one another, so draw them together.
    for (const group of depthGroups(model, facing)) {
      const paths = [];
      const strokes = [];
      const tiles = [];
      for (const { x, y, z, mask, edges, recessed } of group) {
        const px = startX + x * alongX + z * alongZ;
        const py = startY + x * downX + y * downY + z * downZ;
        if (px < -scale * 2 || px > width + scale * 2 || py < -scale * 2 || py > height + scale * 2) continue;
        const position = axis === "x" ? x : axis === "y" ? y : z;
        const highlight = Math.floor(position / subdivision) + 1 === layer;
        for (const face of visible) {
          if (!(mask & (1 << face))) continue;
          const shade = faceShades[face] + (highlight ? 3 : recessed & (1 << face) ? 6 : 0);
          const path = paths[shade] ??= new Path2D();
          const [a, b, c, d] = cubeFaces[face];
          path.moveTo(px + corners[a][0], py + corners[a][1]);
          path.lineTo(px + corners[b][0], py + corners[b][1]);
          path.lineTo(px + corners[c][0], py + corners[c][1]);
          path.lineTo(px + corners[d][0], py + corners[d][1]);
          path.closePath();
          const texture = textures[face];
          if (texture && !highlight) {
            const horizontal = face === 2 || face === 3;
            const u = (face < 2 ? z : x) % subdivision;
            const v = horizontal ? z % subdivision : subdivision - 1 - y % subdivision;
            tiles.push({ texture, px, py, u, v, image: material.tiles[shade < 6 ? shade : shade - 3] });
          }
          if (edges?.[face]) {
            const stroke = strokes[shade] ??= new Path2D();
            const faceCorners = cubeFaces[face];
            for (let edge = 0; edge < 4; edge++) {
              if (!(edges[face] & (1 << edge))) continue;
              const [ax, ay] = corners[faceCorners[edge]];
              const [bx, by] = corners[faceCorners[(edge + 1) % 4]];
              stroke.moveTo(px + ax, py + ay);
              stroke.lineTo(px + bx, py + by);
            }
          }
        }
      }
      paths.forEach((path, shade) => {
        ctx.fillStyle = palette[shade];
        ctx.fill(path);
      });
      for (const { texture, px, py, u, v, image } of tiles) {
        ctx.setTransform(texture.ux, texture.uy, texture.vx, texture.vy,
          (px + texture.x) * pixelX, (py + texture.y) * pixelY);
        ctx.drawImage(image, u * textureSize, v * textureSize, textureSize, textureSize, 0, 0, 1, 1);
      }
      if (tiles.length) ctx.setTransform(pixelX, 0, 0, pixelY, 0, 0);
      paths.forEach((path, shade) => {
        if (subdivision === 1) ctx.stroke(path);
        else if (strokes[shade]) ctx.stroke(strokes[shade]);
      });
    }
  }

  return { grid, labelPlanRuns, orbit, planeLayout, pickSphereDirection };
})();
