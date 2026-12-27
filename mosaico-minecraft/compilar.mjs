import { mkdir, readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const source = path => new URL(path, import.meta.url);
const load = path => readFile(source(path), "utf8");

export async function compileHtml() {
  let html = await load("index.html");
  const css = await load("estilos.css");
  html = html.replace('  <link rel="stylesheet" href="estilos.css">', `  <style>\n${css}</style>`);

  for (const [markup, path] of [...html.matchAll(/  <script defer src="([^"]+)"><\/script>\r?\n/g)]) {
    const code = await load(path);
    if (/<\/script/i.test(code)) throw new Error(`No se puede incluir ${path} dentro del HTML`);
    html = html.replace(markup, "");
    html = html.replace("</body>", () => `  <script>\n${code}</script>\n</body>`);
  }
  return html;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const html = await compileHtml();
  await writeFile(source("../guia-de-mosaicos.html"), html);
  await mkdir(source("../docs/"), { recursive: true });
  await writeFile(source("../docs/index.html"), html);
}
