"use strict";

(() => {
  const root = document.documentElement;
  const button = document.getElementById("theme");
  const { t } = BlockassoLanguage;
  const wordmarks = ["brand", "brand-credit"].map(id => ({
    word: document.getElementById(`${id}-text`),
    canvas: document.getElementById(`${id}-art`),
  }));
  const preference = "guia-mosaicos:tema";
  const letters = {
    B: [0b1111100, 0b1111110, 0b1100011, 0b1111110, 0b1111110, 0b1100011, 0b1111110, 0b1111100],
    L: [0b1100000, 0b1100000, 0b1100000, 0b1100000, 0b1100000, 0b1100000, 0b1111111, 0b1111111],
    O: [0b0111110, 0b1111111, 0b1100011, 0b1100011, 0b1100011, 0b1100011, 0b1111111, 0b0111110],
    C: [0b0111111, 0b1111111, 0b1100000, 0b1100000, 0b1100000, 0b1100000, 0b1111111, 0b0111111],
    K: [0b1100011, 0b1100110, 0b1101100, 0b1111000, 0b1111000, 0b1101100, 0b1100110, 0b1100011],
    A: [0b0011100, 0b0111110, 0b1100011, 0b1100011, 0b1111111, 0b1111111, 0b1100011, 0b1100011],
    S: [0b0111111, 0b1111111, 0b1100000, 0b1111110, 0b0111111, 0b0000011, 0b1111111, 0b1111110],
    b: [0b1100000, 0b1100000, 0b1100000, 0b1111100, 0b1100110, 0b1100110, 0b1100110, 0b1111100],
    y: [0, 0, 0, 0b1100110, 0b1100110, 0b1100110, 0b0111110, 0b0000110, 0b1111100],
    e: [0, 0, 0, 0b0111100, 0b1100110, 0b1111110, 0b1100000, 0b0111100],
    o: [0, 0, 0, 0b0111100, 0b1100110, 0b1100110, 0b1100110, 0b0111100],
    s: [0, 0, 0, 0b0111110, 0b1100000, 0b0111100, 0b0000110, 0b1111100],
  };

  function drawWordmark(style, { word, canvas }) {
    const brush = canvas.getContext("2d");
    if (!brush) return;
    const glyphs = Array.from(word.textContent, letter => letters[letter] ?? []);
    const height = Math.max(...glyphs.map(glyph => glyph.length));
    canvas.width = glyphs.length * 8 + 1;
    canvas.height = height + 2;

    function layer(color, dx, dy, start = 0, end = height) {
      brush.fillStyle = style.getPropertyValue(color);
      for (let index = 0; index < glyphs.length; index++) {
        const glyph = glyphs[index];
        for (let y = start; y < Math.min(end, glyph.length); y++) {
          for (let x = 0; x < 7; x++) {
            if (glyph[y] & (1 << (6 - x))) brush.fillRect(index * 8 + x + dx, y + dy, 1, 1);
          }
        }
      }
    }

    layer("--logo-depth", 2, 2);
    layer("--logo-edge", 1, 1);
    layer("--logo-face", 0, 0);
    layer("--logo-light", 0, 0, 0, 2);
    word.classList.add("visually-hidden");
    canvas.hidden = false;
  }

  function setTheme(theme) {
    const light = theme === "light";
    root.dataset.theme = light ? "light" : "dark";
    const label = t(light ? "Cambiar al modo oscuro" : "Cambiar al modo claro");
    button.setAttribute("aria-label", label);
    button.title = label;
    document.getElementById("theme-icon").textContent = light ? "☾" : "☀";
    document.getElementById("theme-label").textContent = t(light ? "Oscuro" : "Claro");
    const style = getComputedStyle(root);
    document.querySelector('meta[name="theme-color"]').content = style.getPropertyValue("--topbar");
    for (const wordmark of wordmarks) drawWordmark(style, wordmark);
  }

  let saved;
  try { saved = localStorage.getItem(preference); }
  catch { /* The theme is still available when storage is disabled. */ }
  setTheme(saved);
  document.addEventListener("blockasso:language", () => setTheme(root.dataset.theme));
  button.addEventListener("click", () => {
    const theme = root.dataset.theme === "light" ? "dark" : "light";
    setTheme(theme);
    try { localStorage.setItem(preference, theme); }
    catch { /* Keep the active theme for this page. */ }
  });
})();
