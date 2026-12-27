import { createServer } from "node:http";
import { compileHtml } from "../mosaico-minecraft/compilar.mjs";

const html = await compileHtml();

createServer((request, response) => {
  if (request.url === "/") {
    response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    response.end(html);
  } else {
    response.writeHead(404).end();
  }
}).listen(41782, "127.0.0.1");
