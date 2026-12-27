import { expect, test } from "./fixture.mjs";

test("carga un NBT válido y explica un archivo malformado en el idioma activo", async ({ page }) => {
  const demo = await page.evaluate(() => window.MosaicResources.example);
  const file = page.locator("#file");
  await file.setInputFiles({ name: "cuadricula.nbt", mimeType: "application/octet-stream", buffer: Buffer.from(demo, "base64") });
  await expect(page.locator("#artwork-title")).toHaveText("cuadricula");
  await expect(page.locator("#dimensions")).toHaveText("32 columnas × 32 filas");
  await expect(page.locator("#open-example")).toBeVisible();
  await page.locator("#language").selectOption("en");
  await file.setInputFiles({ name: "incompleto.nbt", mimeType: "application/octet-stream", buffer: Buffer.of(0) });
  await expect(page.locator("#file-status")).toHaveText("The file is not a Minecraft Java structure NBT.");
  await expect(page.locator("#artwork-title")).toHaveText("cuadricula");
  await page.locator("#language").selectOption("es");
  await expect(page.locator("#file-status")).toHaveText("El archivo no es un NBT de estructura de Minecraft Java.");
});

for (const { route, start, positions, reverse, arrow } of [
  {
    route: "row", start: [1, 31], positions: ["Fila 1 · Columna 32", "Fila 2 · Columna 32", "Fila 2 · Columna 31"],
    reverse: "De derecha a izquierda", arrow: "←",
  },
  {
    route: "column", start: [31, 1], positions: ["Fila 32 · Columna 1", "Fila 32 · Columna 2", "Fila 31 · Columna 2"],
    reverse: "De abajo arriba", arrow: "↑",
  },
]) {
  test(`el zigzag cambia de sentido al terminar una línea (${route})`, async ({ page }) => {
    await page.locator(`[data-route="${route}"]`).click();
    await page.locator("#auto-next").check();
    await page.locator("#row").fill(String(start[0]));
    await page.locator("#column").fill(String(start[1]));
    await page.locator("#go").click();

    const advance = page.locator("#next");
    const position = page.locator("#block-position");
    await advance.click();
    await expect(position).toHaveText(positions[0]);
    await advance.click();
    await expect(position).toHaveText(positions[1]);
    await expect(page.locator("#route-sense")).toHaveText(reverse);
    await expect(advance).toHaveText(arrow);
    await advance.click();
    await expect(position).toHaveText(positions[2]);
    await expect(page.locator("#progress")).toHaveJSProperty("value", 3);
  });
}

test("marcar y desmarcar filas actualiza el pendiente y el navegador recuerda el avance", async ({ page }) => {
  await page.locator(".bulk-progress summary").click();
  const lines = page.locator("#bulk-lines");
  await lines.fill("2, 4-5");
  await page.locator("#bulk-mark").click();
  await expect(page.locator("#progress")).toHaveJSProperty("value", 96);
  await expect(page.locator("#pending-total")).toHaveText("928");
  await lines.fill("4");
  await page.locator("#bulk-unmark").click();
  await expect(page.locator("#progress")).toHaveJSProperty("value", 64);
  await expect(page.locator("#pending-total")).toHaveText("960");

  await page.locator('[data-view="progress"]').click();
  await page.locator("#language").selectOption("en");
  await page.locator("#theme").click();
  await page.reload();
  await expect(page.locator("#dimensions")).toHaveText("32 columns × 32 rows");
  await expect(page.locator('[data-view="progress"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#progress")).toHaveJSProperty("value", 64);
  await expect(page.locator("#pending-total")).toHaveText("960");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("repetir color usa el audio de la voz inglesa seleccionada", async ({ page }) => {
  const expectedSamples = await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem("guia-mosaicos:v1:actual"));
    const color = window.MosaicNBT.colors[atob(saved.cells).charCodeAt(0)].key;
    window.testSampleLengths = [];
    const createSource = AudioContext.prototype.createBufferSource;
    AudioContext.prototype.createBufferSource = function () {
      const source = createSource.call(this);
      const start = source.start;
      source.start = function (...args) {
        window.testSampleLengths.push(this.buffer.length);
        start.apply(this, args);
      };
      return source;
    };
    return atob(window.MosaicResources.englishVoices.michael[color]).length / 2;
  });
  await page.locator("#language").selectOption("en");
  await page.locator("#voice").selectOption("michael");
  await page.locator("#repeat").click();
  await expect.poll(() => page.evaluate(() => window.testSampleLengths)).toEqual([expectedSamples]);
});

test("el dictado espera confirmación antes de pasar a la siguiente fila", async ({ page }) => {
  await page.locator("#auto-next").check();
  await page.locator("#interval").fill("1");
  await page.locator("#column").fill("32");
  await page.locator("#go").click();
  await page.locator("#play").click();
  await expect(page.locator("#playback-status")).toHaveText("Esperando OK");
  await expect(page.locator("#block-position")).toHaveText("Fila 1 · Columna 32");
  await expect(page.locator("#next-line-position")).toHaveText("Fila 2 · Columna 32");
  await expect(page.locator("#next")).toBeDisabled();
  await page.locator("#play").click();
  await expect(page.locator("#block-position")).toHaveText("Fila 2 · Columna 32");
});

test.describe("móvil", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("el selector de modo sigue centrado y la guía de formas se puede usar con un toque", async ({ page }) => {
    const selector = page.locator(".mode-options");
    const original = await selector.boundingBox();
    await page.locator('[data-mode="shapes"]').tap();
    const selected = await selector.boundingBox();
    expect(Math.abs(original.x + original.width / 2 - 195)).toBeLessThan(1);
    expect(selected).toEqual(original);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.locator("#shape-plan-in").tap();
    await expect(page.locator("#shape-plan-scale")).toHaveText(/150/);
    await page.locator("#shape-plan-reset").tap();
    await expect(page.locator("#shape-plan-scale")).toHaveText(/100/);
  });
});
