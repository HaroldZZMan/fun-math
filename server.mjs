// Static server with the cross-origin isolation headers the engine needs (shared WebAssembly.Memory / pthreads).
// Anything under /engine/ that isn't on disk is fetched once from Roblox's CDN and cached in vendor/.
import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { stat, readFile, mkdir, writeFile, rename } from "node:fs/promises";
import { dirname, extname, join, normalize } from "node:path";

const PORT = Number(process.env.PORT ?? 8080);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json", ".wasm": "application/wasm", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml" };

const HEADERS = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
  "Cross-Origin-Resource-Policy": "same-origin",
};

async function engine() {
  const { version } = JSON.parse(await readFile("vendor/webclient/current.json", "utf8"));
  return { version, root: join("vendor", "webclient", version),
           cdn: `https://setup.rbxcdn.com/webclient/${version}-RobloxWebClient/` };
}

const inflight = new Map();
function cacheFromCdn(url, dest) {
  if (!inflight.has(dest)) {
    inflight.set(dest, (async () => {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`CDN ${r.status} ${url}`);
      await mkdir(dirname(dest), { recursive: true });
      const tmp = dest + ".part";
      await writeFile(tmp, Buffer.from(await r.arrayBuffer()));
      await rename(tmp, dest);
    })().finally(() => inflight.delete(dest)));
  }
  return inflight.get(dest);
}

async function send(res, file) {
  const s = await stat(file);
  if (!s.isFile()) throw new Error("not a file");
  res.writeHead(200, { ...HEADERS, "Content-Type": TYPES[extname(file)] ?? "application/octet-stream", "Content-Length": s.size });
  createReadStream(file).pipe(res);
}

createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (path.includes("..")) { res.writeHead(400).end(); return; }
  try {
    if (path.startsWith("/engine/")) {
      const rel = normalize(path.slice(8));
      const { root, cdn } = await engine();
      const file = join(root, rel);
      try { await send(res, file); }
      catch {
        if (res.headersSent) return;
        await cacheFromCdn(cdn + rel, file);
        console.log("cached", rel);
        await send(res, file);
      }
    } else {
      await send(res, join("public", path === "/" ? "index.html" : normalize(path)));
    }
  } catch (e) {
    if (!res.headersSent) res.writeHead(404, { ...HEADERS, "Content-Type": "text/plain" });
    res.end("not found");
    if (path.startsWith("/engine/")) console.log("miss", path, e.message);
  }
}).listen(PORT, () => console.log(`webblox on http://localhost:${PORT}`));
