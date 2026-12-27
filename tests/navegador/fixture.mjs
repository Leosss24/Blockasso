import { expect, test as base } from "@playwright/test";

export const test = base.extend({
  page: async ({ page }, use) => {
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto("/");
    await expect(page.locator("#dimensions")).toHaveText("32 columnas × 32 filas");
    await use(page);
    expect(errors).toEqual([]);
  },
});

export { expect };

export async function setNumber(page, id, value) {
  const field = page.locator(`#${id}`);
  await field.fill(String(value));
  await field.press("Tab");
}

export async function openShapes(page, threeDimensions = false) {
  await page.locator('[data-mode="shapes"]').click();
  if (threeDimensions) await page.locator('[data-shape-mode="3d"]').click();
}

export function canvasImage(page, selector) {
  return page.locator(selector).evaluate(canvas =>
    new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(canvas.toDataURL())))));
}
