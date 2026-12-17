// Static server with the cross-origin isolation headers the engine needs (shared WebAssembly.Memory / pthreads).
import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { stat, readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";

const PORT = Number(process.env.PORT ?? 8080);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json", ".wasm": "application/wasm", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml" };

async function engineRoot() {
  const { version } = JSON.parse(await readFile("vendor/webclient/current.json", "utf8"));
  return join("vendor", "webclient", version);
}

createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  let path = decodeURIComponent(url.pathname);
  if (path.includes("..")) { res.writeHead(400).end(); return; }
  let file;
  try {
    file = path.startsWith("/engine/")
      ? join(await engineRoot(), normalize(path.slice(8)))
      : join("public", path === "/" ? "index.html" : normalize(path));
    const s = await stat(file);
    if (!s.isFile()) throw 0;
    res.writeHead(200, {
      "Content-Type": TYPES[extname(file)] ?? "application/octet-stream",
      "Content-Length": s.size,
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cross-Origin-Embedder-Policy": "require-corp",
      "Cross-Origin-Resource-Policy": "same-origin",
    });
    createReadStream(file).pipe(res);
  } catch {
    res.writeHead(404, { "Cross-Origin-Resource-Policy": "same-origin" }).end("not found");
  }
}).listen(PORT, () => console.log(`webblox on http://localhost:${PORT}`));
