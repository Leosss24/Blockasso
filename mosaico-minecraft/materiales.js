"use strict";

globalThis.BlockassoMaterials = (() => {
  const size = 16;
  const materials = {
    stone: { rgb: [139, 151, 156], grain: "stone" },
    masonry: { rgb: [151, 158, 163], grain: "masonry" },
    quartz: { rgb: [225, 222, 209], grain: "veins" },
    sandstone: { rgb: [204, 172, 115], grain: "strata" },
    oak: { rgb: [177, 131, 76], grain: "wood" },
    brick: { rgb: [172, 99, 78], grain: "brick" },
    slate: { rgb: [106, 111, 130], grain: "slate" },
  };
  const cache = new Map();
  const factors = [1.06, .68, .87, .78, .48, .63];
  const noise = (x, y) => ((x * 37 + y * 59 + (x * y * 13) % 31) % 17) - 8;
  const channel = value => Math.max(0, Math.min(255, Math.round(value)));

  function grainAt(grain, x, y) {
    const fleck = noise(x, y);
    switch (grain) {
      case "masonry":
      case "brick": {
        const height = grain === "brick" ? 4 : 8;
        const row = Math.floor(y / height);
        const joint = (x + (row % 2) * 4) % 8;
        if (y % height === height - 1 || joint === 7) return -28;
        return fleck + noise(Math.floor(x / 8), row) + (y % height === 0 ? 11 : 0);
      }
      case "veins": return (x + y * 2 + Math.floor(y / 3)) % 13 < 2 ? -14 + fleck / 2 : fleck / 2;
      case "strata": return fleck / 2 + (y % 5 === 2 ? -13 : y % 5 === 3 ? 9 : 0);
      case "wood": {
        const seam = y % 4 === 3 || (x + Math.floor(y / 4) * 5) % 16 === 15;
        return seam ? -26 : noise(Math.floor(x / 4), y) * 1.6 + fleck * .4;
      }
      case "slate": return fleck + (y % 4 === 1 ? -14 : 5) + noise(Math.floor(x / 4), Math.floor(y / 2));
      default: return fleck * .7 + noise(Math.floor(x / 3), Math.floor(y / 3)) * 1.5;
    }
  }

  function createTile({ rgb, grain }, brightness) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    const pixels = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const offset = (y * size + x) * 4;
        const shade = grainAt(grain, x, y);
        rgb.forEach((value, i) => { pixels.data[offset + i] = channel((value + shade) * brightness); });
        pixels.data[offset + 3] = 255;
      }
    }
    ctx.putImageData(pixels, 0, 0);
    return canvas;
  }

  function appearance(id) {
    if (!Object.hasOwn(materials, id)) return null;
    if (!cache.has(id)) {
      const material = materials[id];
      cache.set(id, {
        colors: factors.map(factor => `rgb(${material.rgb.map(value => channel(value * factor)).join(" ")})`),
        tiles: factors.map(factor => createTile(material, factor)),
      });
    }
    return cache.get(id);
  }

  return { appearance, size };
})();
