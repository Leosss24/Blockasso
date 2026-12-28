"use strict";

globalThis.BlockassoGeometry = (() => {
  const steps3D = [[-1, 0, 0], [1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1]];
  // Rounded outlines may meet diagonally. A diagonal gap does not expose a block face.
  const steps2D = steps3D.filter(([, y]) => y === 0).map(([x, , z]) => [x, z]);
  // Closing edge gaps connects adjacent steps along block faces.
  const joinedSteps3D = [-1, 0, 1].flatMap(x => [-1, 0, 1].flatMap(y =>
    [-1, 0, 1].filter(z => (x || y || z) && !(x && y && z)).map(z => [x, y, z])));
  const joinedSteps2D = joinedSteps3D.filter(([, y]) => y === 0).map(([x, , z]) => [x, z]);
  const epsilon = 1e-9;
  const modulo = (value, limit) => ((value % limit) + limit) % limit;
  const subcells = Array.from({ length: 8 }, (_, bit) => [bit & 1, (bit >> 1) & 1, bit >> 2]);
  const maskFor = test => subcells.reduce((mask, point, bit) => mask | (test(...point) ? 1 << bit : 0), 0);
  const stairDirections = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const blockParts = [
    { kind: "empty", mask: 0 },
    { kind: "block", mask: 255 },
    { kind: "slab", top: false, mask: maskFor((x, y) => y === 0) },
    { kind: "slab", top: true, mask: maskFor((x, y) => y === 1) },
    ...[false, true].flatMap(top => stairDirections.map(([dx, dz]) => ({
      kind: "stair", top, dx, dz,
      mask: maskFor((x, y, z) => y === Number(top) || dx * (2 * x - 1) + dz * (2 * z - 1) > 0),
    }))),
  ];
  const bitCount = Array.from({ length: 256 }, (_, mask) => subcells.reduce((sum, _, bit) => sum + ((mask >> bit) & 1), 0));
  // Prefer an open space at ties, so a detail is never filled merely to round up.
  const partError = (mask, id) => bitCount[mask ^ blockParts[id].mask] * 10 + bitCount[blockParts[id].mask & ~mask];
  const closestParts = Array.from({ length: 256 }, (_, mask) => {
    let best = 0, simple = 0;
    for (let id = 1; id < blockParts.length; id++) {
      if (partError(mask, id) < partError(mask, best)) best = id;
      if (id < 4 && partError(mask, id) < partError(mask, simple)) simple = id;
    }
    return { best, simple };
  });

  function heading(x, y) {
    return modulo(Math.atan2(-y, x) * 180 / Math.PI, 360);
  }

  function arcIntersectsCell(x, y, start, sweep) {
    if (sweep === 360) return true;
    const center = heading(x, y);
    const corners = [-.5, .5].flatMap(dx => [-.5, .5].map(dy =>
      modulo(heading(x + dx, y + dy) - center + 180, 360) - 180));
    const relative = modulo(center - start, 360);
    const first = relative + Math.min(...corners);
    const last = relative + Math.max(...corners);
    return (first <= sweep + epsilon && last >= -epsilon) || last >= 360 - epsilon;
  }

  function flatShape({ type, diameter, radius, start, sweep, filled, joinBlocks }) {
    const arc = type === "arc";
    const size = arc ? radius * 2 + 1 : diameter ?? radius * 2 + 1;
    const center = (size - 1) / 2;
    const profile = radialProfile(size, size);
    const disk = (x, y) => Math.abs(x) <= center && Math.abs(y) <= center
      && profile[(y + center) * size + x + center] <= 1 + epsilon;
    const angle = start * Math.PI / 180;
    const sin = Math.sin(angle), cos = Math.cos(angle);
    const reach = (Math.abs(sin) + Math.abs(cos)) / 2;
    // At even diameters the cut can lie between two rows. Keep only the row it enters.
    const cut = reach + (size % 2 ? epsilon : -epsilon);
    const half = (x, y) => disk(x, y) && x * sin + y * cos <= cut;
    const inside = type === "semicircle" ? half : disk;
    const neighbors = joinBlocks ? joinedSteps2D : steps2D;
    const cells = new Uint8Array(size * size);
    let count = 0;
    let left = size, top = size, right = 0, bottom = 0;

    for (let row = 0; row < size; row++) {
      const y = row - center;
      for (let col = 0; col < size; col++) {
        const x = col - center;
        if (!inside(x, y)) continue;
        if ((arc || !filled) && !neighbors.some(([dx, dy]) => !inside(x + dx, y + dy))) continue;
        if (arc && !arcIntersectsCell(x, y, start, sweep)) continue;
        cells[row * size + col] = 1;
        left = Math.min(left, col);
        top = Math.min(top, row);
        right = Math.max(right, col);
        bottom = Math.max(bottom, row);
        count++;
      }
    }

    const axes = { columnAxis: "X", rowAxis: "Z" };
    if (!count) return { width: 1, height: 1, data: Uint8Array.of(1), count: 1, ...axes };
    const width = right - left + 1, height = bottom - top + 1;
    if (width === size && height === size) return { width, height, data: cells, count, ...axes };
    const data = new Uint8Array(width * height);
    for (let row = 0; row < height; row++) {
      const start = (top + row) * size + left;
      data.set(cells.subarray(start, start + width), row * width);
    }
    return { width, height, data, count, ...axes };
  }

  function profile(length) {
    // Keep an exact middle on odd sizes and a two-block middle on even sizes.
    const center = (length - 1) / 2;
    const inset = length % 2 ? 0 : .5;
    return Float64Array.from({ length }, (_, i) => Math.max(0, Math.abs(i - center) - inset) / (center - inset));
  }

  // Measure from the footprint of each grid cell, including the curved edges of the shape.
  function radialProfile(width, depth, hole) {
    const torus = hole !== undefined;
    const centerCorner = Math.hypot((width % 2 ? 1 : 2) / width, (depth % 2 ? 1 : 2) / depth);
    const major = torus ? Math.max((1 + hole / 100) / 2, centerCorner) : 0;
    const minor = 1 - major;
    const distances = new Float64Array(width * depth);
    for (let z = 0; z < depth; z++) {
      const dz = Math.abs(2 * z + 1 - depth);
      for (let x = 0; x < width; x++) {
        const dx = Math.abs(2 * x + 1 - width);
        const index = z * width + x;
        const closest = Math.hypot(Math.max(0, dx - 1) / width, Math.max(0, dz - 1) / depth);
        if (!torus) {
          distances[index] = closest;
          continue;
        }
        if (dx <= 1 && dz <= 1) {
          // Keep the opening even when it is narrower than a block.
          distances[index] = Infinity;
          continue;
        }
        const farthest = Math.hypot((dx + 1) / width, (dz + 1) / depth);
        distances[index] = Math.max(0, closest - major, major - farthest) / minor;
      }
    }
    return distances;
  }

  function polygonProfile(width, depth, sides) {
    const step = 2 * Math.PI / sides;
    const start = -Math.PI / 2;
    const vertices = Array.from({ length: sides }, (_, i) =>
      [Math.cos(start + step * i), Math.sin(start + step * i)]);
    const xs = vertices.map(([x]) => x), zs = vertices.map(([, z]) => z);
    const left = Math.min(...xs), right = Math.max(...xs), near = Math.min(...zs), far = Math.max(...zs);
    const cellX = (right - left) / width, cellZ = (far - near) / depth;
    const apothem = Math.cos(step / 2);
    const sidesWithCellReach = vertices.map((_, i) => {
      const angle = start + step * (i + .5);
      const x = Math.cos(angle), z = Math.sin(angle);
      return { x, z, reach: (Math.abs(x) * cellX + Math.abs(z) * cellZ) / 2 };
    });
    const distances = new Float64Array(width * depth);
    for (let z = 0; z < depth; z++) {
      const startZ = near + z * cellZ, endZ = startZ + cellZ;
      const cz = (startZ + endZ) / 2;
      for (let x = 0; x < width; x++) {
        const startX = left + x * cellX, endX = startX + cellX;
        const cx = (startX + endX) / 2;
        // Find the smallest scaled polygon that overlaps this block's footprint.
        let radius = Math.max(0, startX / right, endX / left, startZ / far, endZ / near);
        for (const side of sidesWithCellReach) {
          radius = Math.max(radius, (side.x * cx + side.z * cz - side.reach) / apothem);
        }
        distances[z * width + x] = radius;
      }
    }
    return distances;
  }

  function volumeData(width, height, depth, data, count, parts) {
    return {
      x: width, y: height, z: depth, data, count, parts,
      has(x, y, z) {
        return x >= 0 && x < width && y >= 0 && y < height && z >= 0 && z < depth
          && Boolean(data[(y * depth + z) * width + x]);
      },
    };
  }

  function mixedVolume(width, height, depth, sample) {
    const data = new Uint8Array(width * height * depth);
    const target = new Uint8Array(data.length);
    const parts = new Uint8Array(data.length);
    for (let y = 0; y < height; y++) {
      for (let z = 0; z < depth; z++) {
        for (let x = 0; x < width; x++) {
          const index = (y * depth + z) * width + x;
          const mask = maskFor((dx, dy, dz) => sample(2 * x + dx, 2 * y + dy, 2 * z + dz));
          target[index] = mask;
          parts[index] = closestParts[mask].best;
        }
      }
    }

    function keepStairsStraight(first, second) {
      if (parts[first] < 4 || parts[second] < 4) return;
      const a = blockParts[parts[first]], b = blockParts[parts[second]];
      if (a.top !== b.top || a.dx * b.dx + a.dz * b.dz !== 0) return;
      // Neighboring perpendicular stairs can automatically turn into corners in Minecraft.
      const firstSimple = closestParts[target[first]].simple;
      const secondSimple = closestParts[target[second]].simple;
      const firstLoss = partError(target[first], firstSimple) - partError(target[first], parts[first]);
      const secondLoss = partError(target[second], secondSimple) - partError(target[second], parts[second]);
      if (firstLoss < secondLoss) parts[first] = firstSimple;
      else parts[second] = secondSimple;
    }

    let count = 0;
    const materialCounts = { block: 0, slab: 0, stair: 0 };
    for (let y = 0; y < height; y++) {
      for (let z = 0; z < depth; z++) {
        for (let x = 0; x < width; x++) {
          const index = (y * depth + z) * width + x;
          if (x + 1 < width) keepStairsStraight(index, index + 1);
          if (z + 1 < depth) keepStairsStraight(index, index + width);
          if (parts[index]) {
            data[index] = 1;
            count++;
            materialCounts[blockParts[parts[index]].kind]++;
          }
        }
      }
    }
    return { ...volumeData(width, height, depth, data, count, parts), materialCounts };
  }

  function arcadeFacade({ profile, span, rise, support, wall, archCount, gap }) {
    const archWidth = span + 2 * wall;
    const height = support + rise + wall;
    const pitch = gap ? archWidth + gap : span + wall;
    const width = archWidth + (archCount - 1) * pitch;
    const half = span / 2;
    const segmentRadius = (half ** 2 + rise ** 2) / (2 * rise);
    const pointedOffset = (rise ** 2 - half ** 2) / (2 * half);
    const horseshoeCenter = Math.floor(rise * .44);
    const horseshoeRadius = rise - horseshoeCenter;
    const opening = new Uint8Array(archWidth * height);
    const openingStarts = new Uint8Array(support + rise);
    const openingEnds = new Uint8Array(support + rise);
    const arch = new Uint8Array(opening.length);

    for (let y = 0; y < support + rise; y++) {
      const aboveSpring = Math.max(0, y - support);
      let clearHalf = half;
      switch (profile) {
        case "segmental":
          clearHalf = Math.sqrt(Math.max(0, segmentRadius ** 2 - (aboveSpring + segmentRadius - rise) ** 2));
          break;
        case "pointed":
          clearHalf = Math.sqrt(Math.max(0, (half + pointedOffset) ** 2 - aboveSpring ** 2)) - pointedOffset;
          break;
        case "horseshoe":
          clearHalf = half * Math.sqrt(Math.max(0, 1 - ((aboveSpring - horseshoeCenter) / horseshoeRadius) ** 2));
          break;
        default: clearHalf = half * Math.sqrt(1 - (aboveSpring / rise) ** 2);
      }
      const center = archWidth / 2 - .5;
      clearHalf = Math.max(.5, clearHalf) + epsilon;
      const left = Math.max(wall, Math.ceil(center - clearHalf));
      const right = Math.min(wall + span, Math.floor(center + clearHalf) + 1);
      openingStarts[y] = left;
      openingEnds[y] = right;
      opening.fill(1, y * archWidth + left, y * archWidth + right);
    }

    // Expand the opening by the wall thickness to build a curved frame around it.
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < archWidth; x++) {
        const index = y * archWidth + x;
        if (opening[index]) continue;
        if (y < support) { arch[index] = 1; continue; }
        for (let dy = -wall; dy <= wall; dy++) {
          const row = y + dy;
          if (row < 0 || row >= support + rise) continue;
          const reach = Math.floor(Math.sqrt(wall ** 2 - dy ** 2));
          if (x + reach >= openingStarts[row] && x - reach < openingEnds[row]) {
            arch[index] = 1;
            break;
          }
        }
      }
    }

    const facade = new Uint8Array(width * height);
    for (let bay = 0; bay < archCount; bay++) {
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < archWidth; x++) {
          if (arch[y * archWidth + x]) facade[y * width + bay * pitch + x] = 1;
        }
      }
    }
    return { width, height, facade };
  }

  function arcadeVolume(options) {
    const { archDepth, useParts } = options;
    if (useParts) {
      const { span, rise, support, wall, gap } = options;
      const { width, height, facade } = arcadeFacade({
        ...options, span: 2 * span, rise: 2 * rise, support: 2 * support, wall: 2 * wall, gap: 2 * gap,
      });
      return mixedVolume(width / 2, height / 2, archDepth, (x, y) => facade[y * width + x]);
    }
    const { width, height, facade } = arcadeFacade(options);
    const data = new Uint8Array(width * height * archDepth);
    for (let y = 0; y < height; y++) {
      const row = facade.subarray(y * width, (y + 1) * width);
      for (let z = 0; z < archDepth; z++) data.set(row, (y * archDepth + z) * width);
    }
    const count = facade.reduce((total, cell) => total + cell, 0) * archDepth;
    return volumeData(width, height, archDepth, data, count);
  }

  function columnVolume({ x, y, z, style, turns, trim, useParts, base = "auto", capital = "auto" }) {
    const resolution = useParts ? 2 : 1;
    const width = x * resolution, height = y * resolution, depth = z * resolution;
    const shaft = style === "stepped" ? "square" : style === "octagonal" || style === "bracketed" ? "octagon" : "round";
    const ribbed = style === "fluted" || style === "spiral";
    const edges = Array.from({ length: width * depth }, (_, i) => {
      const x = (2 * (i % width) + 1 - width) / width;
      const z = (2 * Math.floor(i / width) + 1 - depth) / depth;
      const nearX = Math.max(0, Math.abs(x) - 1 / width);
      const nearZ = Math.max(0, Math.abs(z) - 1 / depth);
      const square = Math.max(nearX, nearZ);
      return {
        square, round: Math.hypot(nearX, nearZ),
        octagon: Math.max(square, (nearX + nearZ) / Math.SQRT2),
        cross: Math.min(Math.max(nearX, nearZ / .58), Math.max(nearX / .58, nearZ)),
        angle: Math.atan2(z, x),
      };
    });
    const basePresets = { octagonal: "beveled", banded: "plinth", bracketed: "plinth" };
    const capitalPresets = { octagonal: "abacus", banded: "bell", bracketed: "brackets" };
    const foot = base === "auto" ? basePresets[style] ?? "matching" : base;
    const top = capital === "auto" ? capitalPresets[style] ?? "matching" : capital;
    const originalBand = Math.min(4, Math.floor(y / 4)) * resolution;
    const bandFor = end => !trim || end === "none" ? 0
      : end === "matching" ? originalBand : Math.max(resolution, originalBand);
    const footBand = bandFor(foot), topBand = bandFor(top);
    const shaftHeight = Math.max(1, height - footBand - topBand - 1);
    const data = new Uint8Array(width * height * depth);
    let count = 0;
    for (let level = 0; level < height; level++) {
      const atBase = level < footBand;
      const fromTop = height - 1 - level;
      const atTop = fromTop < topBand;
      const molding = atBase || atTop;
      const fraction = Math.max(0, Math.min(1, (level - footBand) / shaftHeight));
      let radius = (footBand || topBand ? .76 : 1) * (1 - .08 * fraction);
      let section = shaft;
      if (molding) {
        const preset = atBase ? foot : top;
        const edge = atBase ? level / footBand : fromTop / topBand;
        radius = 1 - .2 * edge;
        if (preset === "plinth" || preset === "abacus") {
          section = "square";
          radius = edge < .4 ? 1 : .82;
        } else if (preset === "beveled") {
          section = "octagon";
        } else if (preset === "bell") {
          section = "round";
          radius = .75 + .25 * (1 - edge) ** 2;
        } else if (preset === "brackets") {
          section = edge < .35 ? "square" : "cross";
          radius = 1 - .16 * edge;
        }
      } else if (style === "banded" && (fraction < .2 || fraction > .8)) {
        radius = Math.min(1, radius + .14);
      }
      const phase = style === "spiral" ? 2 * Math.PI * turns * fraction : 0;
      const ribs = style === "spiral" ? 4 : 8;
      for (let i = 0; i < edges.length; i++) {
        const cell = edges[i];
        let limit = radius;
        if (ribbed && !molding) {
          limit *= .88 + .12 * Math.cos(ribs * (cell.angle - phase));
        }
        if (cell[section] <= limit + epsilon) {
          data[level * edges.length + i] = 1;
          count++;
        }
      }
    }
    if (useParts) {
      return mixedVolume(x, y, z, (dx, dy, dz) => data[(dy * depth + dz) * width + dx]);
    }
    return volumeData(width, height, depth, data, count);
  }

  function dishProfile(width, height, depth, { size = 44, cutDepth = 35, direction = [0, .35, Math.sqrt(1 - .35 ** 2)] }) {
    const normal = Math.hypot(...direction);
    const [nx, ny, nz] = direction.map(value => value / normal);
    const radiusSquared = (size / 100) ** 2;
    const drop = cutDepth / 100;
    const reach = Math.abs(nx) / width + Math.abs(ny) / height + Math.abs(nz) / depth;

    return (x, y, z) => {
      const px = (2 * x + 1 - width) / width;
      const py = (2 * y + 1 - height) / height;
      const pz = (2 * z + 1 - depth) / depth;
      const along = px * nx + py * ny + pz * nz;
      if (along <= 0) return false;
      const radialSquared = Math.max(0, px * px + py * py + pz * pz - along * along);
      if (radialSquared >= radiusSquared) return false;
      // Recess successive rows toward the center while keeping the rim on the sphere.
      const surface = Math.sqrt(1 - radialSquared);
      const floor = surface - drop * (1 - radialSquared / radiusSquared);
      return along + reach > floor + epsilon;
    };
  }

  function volumeShape(options) {
    const { type, x: width, y: height, z: depth, hole, sides, filled, joinBlocks, deathStar, dish } = options;
    if (type === "arcade") return arcadeVolume(options);
    if (type === "column") return columnVolume(options);
    const pyramid = type === "pyramid";
    const cut = type === "sphere" && deathStar ? dishProfile(width, height, depth, dish ?? {}) : null;
    const xAxis = pyramid ? profile(width) : null;
    const zAxis = pyramid ? profile(depth) : null;
    // Keep a connected cap even at the tip of a tall or narrow rounded shape.
    const minCapRadius = Math.max((width % 2) / width, (depth % 2) / depth);
    const horizontalProfile = pyramid ? null : type === "dome" && sides ? polygonProfile(width, depth, sides)
      : radialProfile(width, depth, type === "torus" ? hole : undefined);

    const offset = (x, y, z) => (y * depth + z) * width + x;
    const valid = (x, y, z) => x >= 0 && x < width && y >= 0 && y < height && z >= 0 && z < depth;
    const solid = new Uint8Array(width * height * depth);
    const recess = cut ? new Uint8Array(solid.length) : null;
    let count = 0;
    for (let y = 0; y < height; y++) {
      const elevation = y / (height - 1);
      const fromMiddle = Math.abs(2 * y + 1 - height);
      let radius = 1;
      switch (type) {
        case "sphere": radius = Math.max(minCapRadius, Math.sqrt(1 - (Math.max(0, fromMiddle - 1) / height) ** 2)); break;
        case "dome": radius = Math.max(minCapRadius, Math.sqrt(1 - (y / height) ** 2)); break;
        case "cone": radius = Math.max(minCapRadius, 1 - elevation); break;
        case "torus": radius = Math.sqrt(1 - (fromMiddle <= 1 ? 0 : fromMiddle / height) ** 2); break;
      }
      for (let z = 0; z < depth; z++) {
        for (let x = 0; x < width; x++) {
          const inside = pyramid ? Math.max(xAxis[x], zAxis[z]) <= 1 - elevation + epsilon
            : horizontalProfile[z * width + x] <= radius + epsilon;
          if (!inside) continue;
          if (cut?.(x, y, z)) {
            recess[offset(x, y, z)] = 1;
            continue;
          }
          solid[offset(x, y, z)] = 1;
          count++;
        }
      }
    }

    let data = solid;
    if (!filled) {
      data = new Uint8Array(solid.length);
      count = 0;
      const openBase = ["dome", "cone", "pyramid", "cylinder"].includes(type);
      const neighbors = joinBlocks && !pyramid ? joinedSteps3D : steps3D;
      for (let y = 0; y < height; y++) {
        for (let z = 0; z < depth; z++) {
          for (let x = 0; x < width; x++) {
            const index = offset(x, y, z);
            if (!solid[index]) continue;
            const exposed = neighbors.some(([dx, dy, dz]) => {
              const nextY = y + dy;
              if ((nextY < 0 && openBase) || (nextY >= height && type === "cylinder")) return false;
              return !valid(x + dx, nextY, z + dz) || !solid[offset(x + dx, nextY, z + dz)];
            });
            if (exposed) { data[index] = 1; count++; }
          }
        }
      }
    }
    const volume = volumeData(width, height, depth, data, count);
    if (recess) volume.inRecess = (x, y, z) => valid(x, y, z) && Boolean(recess[offset(x, y, z)]);
    return volume;
  }

  function slice(volume, axis, layer) {
    const width = axis === "x" ? volume.z : volume.x;
    const height = axis === "y" ? volume.z : volume.y;
    const data = new Uint8Array(width * height);
    const parts = volume.parts ? new Uint8Array(data.length) : undefined;
    let count = 0;
    for (let row = 0; row < height; row++) {
      for (let col = 0; col < width; col++) {
        const x = axis === "x" ? layer - 1 : col;
        const y = axis === "y" ? layer - 1 : height - 1 - row;
        const z = axis === "z" ? layer - 1 : axis === "y" ? row : col;
        if (!volume.has(x, y, z)) continue;
        const index = row * width + col;
        data[index] = 1;
        if (parts) parts[index] = volume.parts[(y * volume.z + z) * volume.x + x];
        count++;
      }
    }
    return { width, height, data, count, parts, columnAxis: axis === "x" ? "Z" : "X", rowAxis: axis === "y" ? "Z" : "Y" };
  }

  function lineRuns(plane, direction, line) {
    const row = direction === "row";
    const reversed = plane.rowAxis === "Y";
    const length = row ? plane.width : plane.height;
    const screenLine = row && reversed ? plane.height - line : line - 1;
    const ranges = [];
    let count = 0;
    let first = 0;
    let previous = 0;
    for (let position = 1; position <= length + 1; position++) {
      const x = row ? position - 1 : screenLine;
      const y = row ? screenLine : reversed ? plane.height - position : position - 1;
      const index = y * plane.width + x;
      const part = position <= length ? (plane.parts ?? plane.data)[index] : 0;
      if (part !== previous) {
        if (first) ranges.push(plane.parts ? [first, position - 1, previous] : [first, position - 1]);
        first = part ? position : 0;
        previous = part;
      }
      if (part) count++;
    }
    return { ranges, count, axis: row ? plane.columnAxis : plane.rowAxis };
  }

  return { flatShape, volumeShape, slice, lineRuns, blockParts, subcells };
})();
