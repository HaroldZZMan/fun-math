// Pulls Roblox's official WebClientApp (Emscripten build) into vendor/webclient/<version>/
// Usage: node scripts/vendor.mjs [--version version-xxxx] [--concurrency 8] [--core-only]
import { mkdir, writeFile, stat, readFile } from "node:fs/promises";
import { createWriteStream } from "node:fs";
import { dirname, join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const coreOnly = args.includes("--core-only");
const concurrency = Number(opt("concurrency", 8));

const VERSION_URL = "https://clientsettings.roblox.com/v2/client-version/WebClientApp";
const FLAGS_URL = "https://clientsettingscdn.roblox.com/v2/settings/application/WebClientApp";
const CORE = ["WasmPlayer.js", "WebClient.js", "WebClient.wasm", "WebClient.metadata.json", "audio-processor-fast.js"];

const getJson = async (u) => {
  const r = await fetch(u);
  if (!r.ok) throw new Error(`${u} -> ${r.status}`);
  return r.json();
};

async function download(url, dest, expectedSize, tries = 4) {
  try { if (expectedSize != null && (await stat(dest)).size === expectedSize) return "skip"; } catch {}
  for (let a = 1; a <= tries; a++) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      await mkdir(dirname(dest), { recursive: true });
      await pipeline(Readable.fromWeb(r.body), createWriteStream(dest));
      const size = (await stat(dest)).size;
      if (expectedSize != null && size !== expectedSize) throw new Error(`size ${size} != ${expectedSize}`);
      return "ok";
    } catch (e) {
      if (a === tries) throw new Error(`${url}: ${e.message}`);
      await new Promise((r) => setTimeout(r, 500 * a));
    }
  }
}

const version = opt("version") ?? (await getJson(VERSION_URL)).clientVersionUpload;
const base = `https://setup.rbxcdn.com/webclient/${version}-RobloxWebClient/`;
const outDir = join("vendor", "webclient", version);
console.log(`engine ${version}\n${base}`);

// Pin flags next to the engine so a later flag push can't break this engine.
await mkdir(outDir, { recursive: true });
await writeFile(join(outDir, "flags.json"), JSON.stringify(await getJson(FLAGS_URL), null, 2));

for (const f of CORE) {
  console.log(`core: ${f}`);
  await download(base + f, join(outDir, f));
}

if (!coreOnly) {
  const meta = JSON.parse(await readFile(join(outDir, "WebClient.metadata.json"), "utf8"));
  const files = Array.isArray(meta) ? meta : (meta.files ?? meta.content ?? []);
  console.log(`content files: ${files.length}`);
  let i = 0, done = 0, failed = [];
  await Promise.all(Array.from({ length: concurrency }, async () => {
    while (i < files.length) {
      const f = files[i++];
      try {
        await download(base + f.path.replace(/^\/+/, ""), join(outDir, f.path), f.size);
      } catch (e) { failed.push(e.message); }
      if (++done % 100 === 0) console.log(`  ${done}/${files.length}`);
    }
  }));
  if (failed.length) { console.error(`${failed.length} failed:\n` + failed.slice(0, 20).join("\n")); process.exitCode = 1; }
}

await writeFile(join("vendor", "webclient", "current.json"), JSON.stringify({ version }, null, 2));
console.log("done");
