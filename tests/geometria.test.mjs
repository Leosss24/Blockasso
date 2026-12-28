import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import * as fc from "fast-check";
import { compileHtml } from "../mosaico-minecraft/compilar.mjs";
import "../mosaico-minecraft/geometria.js";

const { blockParts, flatShape, volumeShape, slice, lineRuns } = globalThis.BlockassoGeometry;
const sum = cells => cells.reduce((total, cell) => total + cell, 0);
const bounds = (min, max) => fc.integer({ min, max });

function assertGuide(plane, direction, line) {
  const horizontal = direction === "row";
  const { width, height, rowAxis } = plane;
  const expected = Uint8Array.from({ length: horizontal ? width : height }, (_, position) => {
    const col = horizontal ? position : line - 1;
    const row = rowAxis === "Y"
      ? height - (horizontal ? line : position + 1)
      : horizontal ? line - 1 : position;
    return (plane.parts ?? plane.data)[row * width + col];
  });
  const { ranges, count, axis } = lineRuns(plane, direction, line);
  const actual = new Uint8Array(expected.length);
  let end = 0;
  for (const [first, last, piece = 1] of ranges) {
    assert.ok(first > end && last >= first && last <= actual.length);
    actual.fill(piece, first - 1, last);
    end = last;
  }
  assert.deepEqual(actual, expected);
  assert.equal(count, expected.filter(Boolean).length);
  assert.equal(axis, horizontal ? plane.columnAxis : plane.rowAxis);
  return count;
}

function assertSlices(volume) {
  assert.equal(volume.count, sum(volume.data));
  for (const axis of ["x", "y", "z"]) {
    let total = 0;
    for (let layer = 1; layer <= volume[axis]; layer++) {
      const plane = slice(volume, axis, layer);
      let rowTotal = 0;
      for (let row = 1; row <= plane.height; row++) rowTotal += assertGuide(plane, "row", row);
      assert.equal(plane.count, rowTotal);
      assertGuide(plane, "column", Math.ceil(plane.width / 2));
      total += plane.count;
    }
    assert.equal(total, volume.count, `Cortes del eje ${axis}`);
  }
}

test("los HTML publicable y portable corresponden al código fuente", async () => {
  const html = await compileHtml();
  for (const path of ["../docs/index.html", "../guia-de-mosaicos.html"]) {
    const bundled = await readFile(new URL(path, import.meta.url), "utf8");
    assert.ok(
      bundled.replaceAll("\r\n", "\n") === html.replaceAll("\r\n", "\n"),
      `Regenera ${path} con node mosaico-minecraft/compilar.mjs`,
    );
  }
});

test("los círculos respetan el diámetro y el contorno de 81 bloques de ancho", () => {
  const circle = { type: "circle", diameter: 81, filled: false };
  const thin = flatShape(circle);
  assert.equal(thin.count, 232);
  assert.equal(flatShape({ ...circle, joinBlocks: true }).count, 320);
  assert.equal(lineRuns(thin, "row", 1).count, 19);
  fc.assert(fc.property(bounds(10, 501), fc.boolean(), fc.boolean(), (diameter, filled, joinBlocks) => {
    const shape = flatShape({ type: "circle", diameter, filled, joinBlocks });
    assert.equal(shape.width, diameter);
    assert.equal(shape.height, diameter);
    assert.equal(shape.count, sum(shape.data));
    for (let col = 0; col < diameter; col++) {
      assert.equal(shape.data[col], shape.data[col * diameter]);
      assert.equal(shape.data[col], shape.data[(diameter - 1) * diameter + col]);
    }
    assertGuide(shape, "row", 1);
    assertGuide(shape, "column", Math.ceil(diameter / 2));
  }), { numRuns: 35 });
});

test("los semicírculos y arcos rotados conservan recuentos y guías válidos", () => {
  fc.assert(fc.property(bounds(5, 250), bounds(0, 359), bounds(1, 359), (radius, start, sweep) => {
    const diameter = 2 * radius;
    for (const [options, size] of [
      [{ type: "semicircle", diameter }, diameter],
      [{ type: "arc", radius, sweep }, 2 * radius + 1],
    ]) {
      const plane = flatShape({ ...options, start, filled: false });
      assert.ok(plane.count > 0 && plane.width <= size && plane.height <= size);
      assert.equal(plane.count, sum(plane.data));
      assertGuide(plane, "row", Math.ceil(plane.height / 2));
      assertGuide(plane, "column", Math.ceil(plane.width / 2));
    }
  }), { numRuns: 35 });
  const circle = flatShape({ type: "circle", diameter: 501, filled: false });
  const completeArc = flatShape({ type: "arc", radius: 250, start: 17, sweep: 360 });
  assert.deepEqual(completeArc, circle);
});

test("los semicírculos alineados parten por la mitad los diámetros pares e impares", () => {
  fc.assert(fc.property(bounds(10, 501), fc.constantFrom(0, 90, 180, 270), fc.boolean(), (diameter, start, filled) => {
    const plane = flatShape({ type: "semicircle", diameter, start, filled });
    const horizontal = start % 180 === 0;
    assert.equal(horizontal ? plane.width : plane.height, diameter);
    assert.equal(horizontal ? plane.height : plane.width, Math.ceil(diameter / 2));
  }), { numRuns: 35, examples: [[10, 0, true], [501, 90, false]] });
});

test("cada capa de un cilindro coincide con el círculo del mismo diámetro", () => {
  fc.assert(fc.property(bounds(10, 101), fc.boolean(), fc.boolean(), (diameter, filled, joinBlocks) => {
    const circle = flatShape({ type: "circle", diameter, filled, joinBlocks });
    const cylinder = volumeShape({ type: "cylinder", x: diameter, y: 5, z: diameter, filled, joinBlocks });
    for (const layer of [1, 3, 5]) assert.deepEqual(slice(cylinder, "y", layer).data, circle.data);
  }), { numRuns: 25 });
});

test("los domos poligonales tienen seis plantas distintas y el toroide conserva su abertura", () => {
  const bases = new Set();
  for (const sides of [5, 6, 7, 8, 10, 12]) {
    const dome = { type: "dome", sides, x: 31, y: 18, z: 31 };
    const solid = volumeShape({ ...dome, filled: true });
    const shell = volumeShape(dome);
    bases.add(Buffer.from(slice(solid, "y", 1).data).toString("base64"));
    assert.ok(!shell.has(15, 0, 15));
    assert.ok(slice(shell, "y", 18).count > 1);
    assert.ok(shell.data.every((cell, i) => !cell || solid.data[i]));
  }
  assert.equal(bases.size, 6);

  const ring = volumeShape({ type: "torus", x: 35, y: 13, z: 29, hole: 40 });
  assert.ok(!ring.has(17, 6, 14));
  assert.ok(slice(ring, "y", 1).count > 4);
  assertSlices(ring);
});

const arcadeOptions = { type: "arcade", profile: "round", span: 5, rise: 3, support: 3,
  wall: 1, archCount: 2, gap: 0, archDepth: 2, useParts: true };

test("las arcadas comparten pilares o dejan exactamente la separación elegida", () => {
  fc.assert(fc.property(bounds(3, 20), bounds(1, 4), bounds(1, 5), bounds(0, 6), fc.boolean(),
    (span, wall, archCount, gap, useParts) => {
      const arch = span + 2 * wall;
      const pitch = gap ? arch + gap : span + wall;
      const arcade = volumeShape({ ...arcadeOptions, span, rise: Math.ceil(span / 2), wall, archCount, gap, useParts });
      assert.equal(arcade.x, arch + pitch * (archCount - 1));
      assert.deepEqual(slice(arcade, "z", 1).data, slice(arcade, "z", arcade.z).data);
      for (let bay = 0; bay < archCount; bay++) {
        assert.ok(!arcade.has(bay * pitch + wall + Math.floor(span / 2), 0, 0));
        if (bay >= archCount - 1) continue;
        if (!gap) assert.ok(arcade.has((bay + 1) * pitch, 0, 0));
        for (let offset = 0; offset < gap; offset++) {
          assert.equal(slice(arcade, "x", bay * pitch + arch + offset + 1).count, 0);
        }
      }
    }), { numRuns: 35 });
});

test("los planos agrupan cada tipo y orientación de pieza por separado", () => {
  const arch = volumeShape(arcadeOptions);
  assert.deepEqual(arch.materialCounts, { block: 38, slab: 2, stair: 12 });
  const solidArch = volumeShape({ ...arcadeOptions, useParts: false });
  assert.equal(solidArch.parts, undefined);
  const column = volumeShape({ type: "column", style: "spiral", x: 7, y: 13, z: 7, turns: 2, trim: true, useParts: true });
  assertSlices(arch);
  assertSlices(column);
  for (const { parts, data, count, materialCounts, x, y, z } of [arch, column]) {
    const totals = { block: 0, slab: 0, stair: 0 };
    for (let row = 0; row < y; row++) for (let depth = 0; depth < z; depth++) for (let col = 0; col < x; col++) {
      const index = (row * z + depth) * x + col;
      const id = parts[index];
      assert.equal(data[index], Number(id > 0));
      if (!id) continue;
      const part = blockParts[id];
      totals[part.kind]++;
      if (part.kind !== "stair") continue;
      const neighbors = [];
      if (col + 1 < x) neighbors.push(parts[index + 1]);
      if (depth + 1 < z) neighbors.push(parts[index + x]);
      for (const neighborId of neighbors) {
        const neighbor = blockParts[neighborId];
        if (neighbor.kind === "stair" && neighbor.top === part.top) {
          assert.notEqual(part.dx * neighbor.dx + part.dz * neighbor.dz, 0);
        }
      }
    }
    assert.deepEqual(totals, materialCounts);
    assert.equal(sum(Object.values(totals)), count);
  }
});

test("las columnas compactas combinan sus diseños y extremos", () => {
  const designs = new Set();
  for (const style of ["octagonal", "banded", "bracketed"]) {
    const options = { type: "column", style, x: 5, y: 9, z: 5, turns: 1, trim: true, useParts: true };
    const shape = volumeShape(options);
    const alternate = volumeShape({ ...options, base: "none", capital: "bell" });
    assert.notDeepEqual(shape.parts, alternate.parts);
    assert.ok(slice(shape, "y", 1).count && slice(shape, "y", shape.y).count);
    designs.add(Buffer.from(shape.parts).toString("base64"));
  }
  assert.equal(designs.size, 3);
});

test("el hueco de la esfera se talla en el lado elegido y aumenta con el diámetro y la profundidad", () => {
  const settings = { type: "sphere", x: 39, y: 31, z: 35, filled: true, deathStar: true };
  const solid = volumeShape({ ...settings, deathStar: false });
  for (const direction of [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [.6, .6, .6]]) {
    const carve = (size, cutDepth) => volumeShape({ ...settings, dish: { direction, size, cutDepth } });
    const narrow = carve(20, 35), wide = carve(60, 35), deep = carve(60, 70);
    assert.ok(solid.count > narrow.count && narrow.count > wide.count && wide.count > deep.count);
    for (let y = 0; y < deep.y; y++) for (let z = 0; z < deep.z; z++) for (let x = 0; x < deep.x; x++) {
      if (!deep.inRecess(x, y, z)) continue;
      const forward = ((2 * x + 1 - deep.x) / deep.x) * direction[0]
        + ((2 * y + 1 - deep.y) / deep.y) * direction[1]
        + ((2 * z + 1 - deep.z) / deep.z) * direction[2];
      assert.ok(forward > 0);
      assert.ok(solid.has(x, y, z) && !deep.has(x, y, z));
    }
  }
});
