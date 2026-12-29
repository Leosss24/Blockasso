import { canvasImage, expect, openShapes, setNumber, test } from "./fixture.mjs";

test("el círculo de diámetro 81 permite alternar los bloques de unión y conserva la selección", async ({ page }) => {
  await openShapes(page);
  await setNumber(page, "shape-diameter", 81);
  await expect(page.locator("#shape-dimensions")).toHaveText("81 columnas × 81 filas");
  await expect(page.locator("#shape-total")).toHaveText("232 bloques en total");
  await setNumber(page, "shape-line", 14);
  await expect(page.locator("#shape-line-count")).toHaveText("2 bloques en esta línea");
  await page.locator("#shape-join-blocks").check();
  await expect(page.locator("#shape-total")).toHaveText("320 bloques en total");
  await expect(page.locator("#shape-line")).toHaveValue("14");
  await expect(page.locator("#shape-line-count")).toHaveText("4 bloques en esta línea");
  await page.locator("#shape-fill").selectOption("true");
  await expect(page.locator("#shape-join-field")).toBeHidden();
  await page.locator("#shape-fill").selectOption("false");
  await expect(page.locator("#shape-join-blocks")).toBeChecked();
});

test("círculo y semicírculo usan diámetro exacto y el arco mantiene su control de radio", async ({ page }) => {
  await openShapes(page);
  const kind = page.locator("#shape-kind");
  await expect(page.getByLabel("Diámetro en bloques")).toHaveValue("25");
  await expect(page.locator("#shape-radius-field")).toBeHidden();
  await setNumber(page, "shape-diameter", 40);
  await expect(page.locator("#shape-dimensions")).toHaveText("40 columnas × 40 filas");
  await expect(page.locator("#shape-diameter-slider")).toHaveValue("40");
  await kind.selectOption("semicircle");
  await expect(page.locator("#shape-dimensions")).toHaveText("40 columnas × 20 filas");
  await kind.selectOption("arc");
  await expect(page.getByLabel("Radio en bloques")).toBeVisible();
  await expect(page.locator("#shape-diameter-field")).toBeHidden();
  await setNumber(page, "shape-radius", 25);
  await setNumber(page, "shape-sweep", 360);
  await expect(page.locator("#shape-dimensions")).toHaveText("51 columnas × 51 filas");
  await page.locator("#language").selectOption("en");
  await expect(page.getByLabel("Radius in blocks")).toHaveValue("25");
  await kind.selectOption("circle");
  await expect(page.getByLabel("Diameter in blocks")).toHaveValue("40");
  await expect(page.locator("#shape-dimensions")).toHaveText("40 columns × 40 rows");
});

test("el plano numera los tramos de la fila o columna elegida", async ({ page }) => {
  await openShapes(page);
  const counts = page.locator("#shape-plan-counts span");
  await setNumber(page, "shape-diameter", 20);
  await setNumber(page, "shape-line", 1);
  await expect(counts).toHaveText(["10"]);
  await setNumber(page, "shape-line", 2);
  await expect(counts).toHaveText(["2", "2"]);
  await setNumber(page, "shape-line", 3);
  await expect(counts).toHaveText(["1", "1"]);
  const left = await counts.first().boundingBox();
  const right = await counts.last().boundingBox();
  expect(left.x + left.width).toBeLessThan(right.x);
  expect(left.y).toBeCloseTo(right.y);

  await page.locator('[data-shape-direction="column"]').click();
  await setNumber(page, "shape-line", 2);
  await expect(counts).toHaveText(["2", "2"]);
  const top = await counts.first().boundingBox();
  const bottom = await counts.last().boundingBox();
  expect(top.y + top.height).toBeLessThan(bottom.y);
  expect(top.x).toBeCloseTo(bottom.x);

  await page.locator("#shape-fill").selectOption("true");
  await setNumber(page, "shape-line", 10);
  await expect(counts).toHaveText(["20"]);
  await page.locator("#shape-plan-in").click({ clickCount: 2 });
  await expect(page.locator("#shape-plan-scale")).toHaveText(/225/);
  await expect(counts).toHaveText(["20"]);
});

test("el zoom 2D conserva el bloque bajo el puntero y arrastrar desplaza la cuadrícula", async ({ page }) => {
  await openShapes(page);
  await setNumber(page, "shape-diameter", 501);
  await page.locator("#shape-fill").selectOption("true");
  await expect(page.locator("#shape-dimensions")).toHaveText("501 columnas × 501 filas");
  const canvas = page.locator("#shape-grid");
  const box = await canvas.boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.click(x, y + 100);
  const row = await page.locator("#shape-line").inputValue();
  await page.mouse.wheel(0, -550);
  await expect(page.locator("#shape-plan-scale")).not.toHaveText(/100/);
  await page.mouse.click(x, y + 100);
  await expect(page.locator("#shape-line")).toHaveValue(row);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 75, y + 100, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator("#shape-line")).toHaveValue(row);
  await page.mouse.click(x, y + 100);
  await expect(page.locator("#shape-line")).not.toHaveValue(row);
  await page.locator("#shape-plan-reset").click();
  await expect(page.locator("#shape-plan-scale")).toHaveText(/100/);
});

test("los domos ofrecen todas las bases y los cortes siguen el eje seleccionado", async ({ page }) => {
  await openShapes(page, true);
  await page.locator("#shape-kind").selectOption("dome");
  const sides = page.locator("#shape-dome-sides");
  await expect(sides.locator("option")).toHaveText(["Circular", "5 lados", "6 lados", "7 lados", "8 lados", "10 lados", "12 lados"]);
  const circular = await canvasImage(page, "#shape-isometric");
  await sides.selectOption("6");
  expect(await canvasImage(page, "#shape-isometric")).not.toBe(circular);
  await page.locator("#shape-axis").selectOption("x");
  await setNumber(page, "shape-layer", 13);
  await expect(page.locator("#shape-plane-status")).toHaveText(/^X 13 de 25 · \d+ bloques en el plano$/);
  await expect(page.locator("#shape-grid")).toBeVisible();
});

test("las etiquetas 3D muestran el diámetro en los ejes redondos", async ({ page }) => {
  await openShapes(page, true);
  const kind = page.locator("#shape-kind");
  const labels = page.locator("#shape-size-fields label");
  await expect(labels).toHaveText(["X · Diámetro", "Y · Diámetro", "Z · Diámetro"]);
  await setNumber(page, "shape-x", 20);
  await setNumber(page, "shape-y", 16);
  await setNumber(page, "shape-z", 18);
  await expect(page.locator("#shape-dimensions")).toHaveText("X 20 × Y 16 × Z 18");
  for (const type of ["cylinder", "cone", "dome"]) {
    await kind.selectOption(type);
    await expect(labels).toHaveText(["X · Diámetro", "Y · Altura", "Z · Diámetro"]);
  }
  await page.locator("#shape-dome-sides").selectOption("6");
  await expect(labels).toHaveText(["X · Ancho", "Y · Altura", "Z · Fondo"]);
  await kind.selectOption("torus");
  await expect(labels).toHaveText(["X · Diámetro exterior", "Y · Altura", "Z · Diámetro exterior"]);
  await page.locator("#language").selectOption("en");
  await expect(labels).toHaveText(["X · Outer diameter", "Y · Height", "Z · Outer diameter"]);
  await kind.selectOption("column");
  await expect(labels).toHaveText(["X · Width", "Y · Height", "Z · Depth"]);
});

test("la arcada compacta muestra recuentos, losas y la orientación de las escaleras", async ({ page }) => {
  await openShapes(page, true);
  await page.locator("#shape-kind").selectOption("arcade");
  for (const [field, value] of Object.entries({ span: 5, support: 3, wall: 1, count: 2, depth: 2 })) {
    await setNumber(page, `shape-arch-${field}`, value);
  }
  await expect(page.locator("#shape-dimensions")).toHaveText("X 13 × Y 7 × Z 2");
  await expect(page.locator("#shape-block-count")).toHaveText("38");
  await expect(page.locator("#shape-slab-count")).toHaveText("2");
  await expect(page.locator("#shape-stair-count")).toHaveText("12");
  await page.locator("#shape-axis").selectOption("z");
  const pieces = [];
  for (let line = 1; line <= 7; line++) {
    await setNumber(page, "shape-line", line);
    pieces.push(await page.locator("#shape-runs").textContent());
  }
  expect(pieces.join(" ")).toMatch(/Losa (inferior|superior)/);
  expect(pieces.join(" ")).toMatch(/Escalera (normal|invertida) · X[+−]/);
  const counts = page.locator("#shape-plan-counts span");
  await expect(counts).toHaveText(["3", "3"]);
  await page.locator('[data-shape-direction="column"]').click();
  const middleColumn = page.locator("#shape-runs li");
  await expect(middleColumn).toHaveCount(2);
  await expect(middleColumn.first()).toContainText("Y 1–5");
  await expect(counts).toHaveText(["1", "5"]);
  const canvas = await page.locator("#shape-grid").boundingBox();
  const slab = await counts.first().boundingBox();
  const pillar = await counts.last().boundingBox();
  expect(slab.y + slab.height / 2).toBeCloseTo(canvas.y + 1 + (canvas.height - 2) * 1.5 / 7, 0);
  expect(pillar.y + pillar.height / 2).toBeCloseTo(canvas.y + 1 + (canvas.height - 2) * 4.5 / 7, 0);
  await page.locator("#shape-use-parts").uncheck();
  await expect(page.locator("#shape-materials")).toBeHidden();
  await setNumber(page, "shape-arch-gap", 3);
  await expect(page.locator("#shape-dimensions")).toHaveText("X 17 × Y 7 × Z 2");
});

test("se puede girar la esfera y colocar el hueco con el ratón", async ({ page }) => {
  await openShapes(page, true);
  await page.locator("#shape-death-star").check();
  await expect(page.locator("#shape-title")).toHaveText("Estrella de la Muerte");
  const model = "#shape-isometric";
  const overview = await canvasImage(page, model);
  await page.locator("#shape-zoom-in").click();
  expect(await canvasImage(page, model)).not.toBe(overview);
  await page.locator("#shape-reset-view").click();
  expect(await canvasImage(page, model)).toBe(overview);
  await setNumber(page, "shape-dish-size", 55);
  await setNumber(page, "shape-dish-depth", 65);
  const place = page.locator("#shape-dish-place");
  await place.click();
  const box = await page.locator(model).boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;

  const initial = await canvasImage(page, model);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 70, y + 25, { steps: 4 });
  await page.mouse.up();
  const rotated = await canvasImage(page, model);
  expect(rotated).not.toBe(initial);
  await expect(place).toHaveAttribute("aria-pressed", "true");
  await page.mouse.click(x + 60, y + 25);
  await expect(place).toHaveAttribute("aria-pressed", "false");
  expect(await canvasImage(page, model)).not.toBe(rotated);
  await page.locator("#shape-axis").selectOption("z");
  await setNumber(page, "shape-layer", 21);
  await expect(page.locator("#shape-plane-status")).toHaveText(/^Z 21 de 25 · \d+ bloques en el plano$/);
});

test("columnas, base y capitel se eligen por separado y el material cambia el visor", async ({ page }) => {
  await openShapes(page, true);
  await page.locator("#shape-kind").selectOption("column");
  await page.locator("#shape-column-style").selectOption("bracketed");
  await setNumber(page, "shape-x", 5);
  await setNumber(page, "shape-y", 9);
  await setNumber(page, "shape-z", 5);
  await page.locator("#shape-column-base").selectOption("plinth");
  await page.locator("#shape-column-capital").selectOption("bell");
  await expect(page.locator("#shape-dimensions")).toHaveText("X 5 × Y 9 × Z 5");
  const count = await page.locator("#shape-total").textContent();
  const neutral = await canvasImage(page, "#shape-isometric");
  await page.locator("#shape-material").selectOption("quartz");
  expect(await canvasImage(page, "#shape-isometric")).not.toBe(neutral);
  await expect(page.locator("#shape-total")).toHaveText(count);
  await page.locator("#language").selectOption("en");
  await expect(page.locator("#shape-column-capital option:checked")).toHaveText("Bell-shaped");
  await expect(page.locator("#shape-material option:checked")).toHaveText("Quartz");
});
