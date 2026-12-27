"use strict";

window.MosaicNBT = (() => {
  const { LocalizedError } = BlockassoLanguage;
  const dyes = [
    ["white", "blanco", 0xFFFFFF],
    ["orange", "naranja", 0xD87F33],
    ["magenta", "magenta", 0xB24CD8],
    ["light_blue", "azul claro", 0x6699D8],
    ["yellow", "amarillo", 0xFFD43B, 255],
    ["lime", "verde lima", 0x91E851, 255],
    ["pink", "rosa", 0xF27FA5],
    ["gray", "gris oscuro", 0x4C4C4C],
    ["light_gray", "gris claro", 0x999999],
    ["cyan", "cian", 0x4C7F99],
    ["purple", "morado", 0x7F3FB2],
    ["blue", "azul", 0x334CB2],
    ["brown", "marrón", 0x664C33],
    ["green", "verde", 0x667F33],
    ["red", "rojo", 0x993333],
    ["black", "negro", 0x191919],
  ];
  const colors = [{ key: "empty", word: "hueco", rgb: null, css: "transparent" }];
  const blockColors = new Map();
  for (const [key, word, base, brightness = 220] of dyes) {
    const rgb = [16, 8, 0].map(shift => Math.floor(((base >> shift) & 255) * brightness / 255));
    for (const material of ["carpet", "wool", "concrete", "concrete_powder"]) {
      blockColors.set(`minecraft:${key}_${material}`, colors.length);
    }
    colors.push({ key, word, rgb, css: `rgb(${rgb.join(" ")})` });
  }

  const transparent = new Set(["minecraft:air", "minecraft:cave_air", "minecraft:void_air", "minecraft:structure_void"]);
  const maxBytes = 32 * 1024 * 1024;
  const maxCells = 1024 * 1024;
  const maxSide = 2048;

  function encodeBytes(bytes) {
    let binary = "";
    for (let start = 0; start < bytes.length; start += 8192) {
      binary += String.fromCharCode(...bytes.subarray(start, start + 8192));
    }
    return btoa(binary);
  }

  function decodeBytes(encoded) {
    return Uint8Array.from(atob(encoded), character => character.charCodeAt(0));
  }

  async function unpack(bytes) {
    if (!bytes.length || bytes.length > maxBytes) {
      throw new LocalizedError("El archivo está vacío o supera los 32 MB.");
    }
    const gzip = bytes[0] === 0x1f && bytes[1] === 0x8b;
    const zlib = bytes[0] === 0x78 && ((bytes[0] << 8) | bytes[1]) % 31 === 0;
    if (!gzip && !zlib) return bytes;

    const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream(gzip ? "gzip" : "deflate")).getReader();
    const chunks = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > maxBytes) {
        await reader.cancel();
        throw new LocalizedError("La estructura supera los 32 MB al descomprimirla.");
      }
      chunks.push(value);
    }
    const result = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      result.set(chunk, offset);
      offset += chunk.length;
    }
    return result;
  }

  function readNBT(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const decoder = new TextDecoder();
    let offset = 0;

    function number(method, size) {
      const value = view[method](offset);
      offset += size;
      return value;
    }

    function take(size) {
      if (size < 0 || offset + size > bytes.length) throw new LocalizedError("El archivo NBT está incompleto.");
      const start = offset;
      offset += size;
      return bytes.subarray(start, offset);
    }

    function string() {
      return decoder.decode(take(number("getUint16", 2)));
    }

    function payload(type, depth) {
      if (depth > 64) throw new LocalizedError("El archivo NBT tiene demasiados niveles.");
      switch (type) {
        case 1: return number("getInt8", 1);
        case 2: return number("getInt16", 2);
        case 3: return number("getInt32", 4);
        case 4: return number("getBigInt64", 8);
        case 5: return number("getFloat32", 4);
        case 6: return number("getFloat64", 8);
        case 7: return take(number("getInt32", 4));
        case 8: return string();
        case 9: {
          const item = number("getUint8", 1);
          const count = number("getInt32", 4);
          if (count < 0 || count > maxCells * 2 || (count > 0 && item === 0)) {
            throw new LocalizedError("El archivo NBT contiene una lista no válida o demasiado grande.");
          }
          return Array.from({ length: count }, () => payload(item, depth + 1));
        }
        case 10: {
          const compound = Object.create(null);
          let item = number("getUint8", 1);
          while (item !== 0) {
            const name = string();
            compound[name] = payload(item, depth + 1);
            item = number("getUint8", 1);
          }
          return compound;
        }
        case 11: return take(number("getInt32", 4) * 4);
        case 12: return take(number("getInt32", 4) * 8);
        default: throw new LocalizedError("El archivo contiene un tipo de dato NBT no válido.");
      }
    }

    if (number("getUint8", 1) !== 10) throw new LocalizedError("El archivo no es un NBT de estructura de Minecraft Java.");
    string();
    return payload(10, 0);
  }

  function validSize(width, height) {
    return Number.isInteger(width) && Number.isInteger(height) &&
      width > 0 && height > 0 && width <= maxSide && height <= maxSide && width * height <= maxCells;
  }

  function project(root) {
    const palette = root.palette ?? root.palettes?.[0];
    if (!Array.isArray(root.size) || root.size.length !== 3 ||
        !Array.isArray(palette) || !Array.isArray(root.blocks)) {
      throw new LocalizedError("Selecciona un .nbt de estructura de Minecraft Java que incluya bloques y una paleta.");
    }
    const [width, layers, height] = root.size;
    if (!validSize(width, height) || !Number.isInteger(layers) || layers < 1) {
      throw new LocalizedError("Las dimensiones de la estructura no son válidas o el mosaico es demasiado grande.");
    }
    const paletteNames = palette.map(entry => entry?.Name);
    const paletteIds = paletteNames.map(name => blockColors.get(name) ?? 0);
    const top = new Int32Array(width * height).fill(-1);
    const surface = new Uint8Array(top.length);
    for (const block of root.blocks) {
      const pos = block?.pos;
      const state = block?.state;
      if (!Array.isArray(pos) || pos.length !== 3 || !pos.every(Number.isInteger) ||
          !Number.isInteger(state) || typeof paletteNames[state] !== "string") {
        throw new LocalizedError("El archivo contiene un bloque sin posición o sin material válido.");
      }
      const [x, y, z] = pos;
      if (x < 0 || x >= width || y < 0 || y >= layers || z < 0 || z >= height) {
        throw new LocalizedError("El archivo contiene bloques fuera de las dimensiones de la estructura.");
      }
      if (transparent.has(paletteNames[state])) continue;
      const index = z * width + x;
      if (y < top[index]) continue;
      top[index] = y;
      surface[index] = paletteIds[state];
    }

    let left = width;
    let right = -1;
    let first = height;
    let last = -1;
    let blocks = 0;
    for (let i = 0; i < surface.length; i++) {
      if (!surface[i]) continue;
      const x = i % width;
      const z = Math.floor(i / width);
      left = Math.min(left, x);
      right = Math.max(right, x);
      first = Math.min(first, z);
      last = Math.max(last, z);
      blocks++;
    }
    if (!blocks) {
      throw new LocalizedError("No se encontraron alfombras, lana, hormigón ni cemento de colores en la superficie del mosaico.");
    }
    const artworkWidth = right - left + 1;
    const artworkHeight = last - first + 1;
    const cells = new Uint8Array(artworkWidth * artworkHeight);
    for (let row = 0; row < artworkHeight; row++) {
      const start = (first + row) * width + left;
      cells.set(surface.subarray(start, start + artworkWidth), row * artworkWidth);
    }
    return { width: artworkWidth, height: artworkHeight, cells, blocks };
  }

  async function load(bytes) {
    try {
      const unpacked = await unpack(bytes);
      const mosaic = project(readNBT(unpacked));
      const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", unpacked));
      const key = Array.from(hash, byte => byte.toString(16).padStart(2, "0")).join("");
      return { ...mosaic, key };
    } catch (error) {
      if (error instanceof RangeError || error instanceof TypeError) {
        throw new LocalizedError("El archivo está dañado o este navegador no puede leer su formato NBT.");
      }
      throw error;
    }
  }

  return { colors, load, validSize, encodeBytes, decodeBytes, maxBytes };
})();
