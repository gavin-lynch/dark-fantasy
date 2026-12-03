// Texture bake — roadmap item 1: run the game's own painting code once and
// write the static atlas out as a real PNG file (indexed, palette = CLUT).
// A page paints through the game's actual makeAtlas and POSTs the canvas
// bytes; this tool encodes them with lopoly's png writer into
// assets/textures/; a second page then loads the written file back, and the
// decoded bytes must equal the painted ones — byte for byte. That is the
// bake's own proof: the file is the canvas, nothing else.
//
// Same headless-Chrome dance as the golden harness (lopoly/test/golden).
// Run with `bun run bake`.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { encodePng } from "../lopoly/src/png.ts";

const CHROME =
  process.env.CHROME ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const repo = join(import.meta.dir, "..");
const bake = join(import.meta.dir, ".bake");
const assets = join(repo, "assets", "textures");
const PORT = 8187;
const COLLECT = 9337;
const base = `http://localhost:${PORT}/tools/.bake`;

mkdirSync(bake, { recursive: true });
mkdirSync(assets, { recursive: true });

// ---------- the pages ----------
const html = (key: string) => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>bake — ${key}</title>
    <script type="importmap">
      {
        "imports": {
          "three": "https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js"
        }
      }
    </script>
  </head>
  <body>
    <script type="module" src="./page-${key}.ts"></script>
  </body>
</html>
`;

// paint: the game's own atlas spec through the game's own makeAtlas; the
// CanvasTexture keeps its canvas in .image, and those pixels are the truth
// the file must match
writeFileSync(
  join(bake, "page-paint.ts"),
  `
import { atlasSpec } from "/src/game/texture-painters.ts";
import { makeAtlas } from "/src/engine/textures.ts";

const tex = makeAtlas(atlasSpec());
const c = tex.image;
const g = c.getContext("2d", { willReadFrequently: true });
const d = g.getImageData(0, 0, c.width, c.height);
fetch(
  "http://localhost:${COLLECT}/pix?name=paint&w=" + c.width + "&h=" + c.height,
  { method: "POST", body: new Uint8Array(d.data) }
);
`
);

// verify: the written file, decoded the way three.js will decode it (blob ->
// ImageBitmap), drawn back to a canvas, read as pixels
writeFileSync(
  join(bake, "page-verify.ts"),
  `
const resp = await fetch("/assets/textures/atlas.png");
if (!resp.ok) {
  throw new Error("bake: atlas.png not served (" + resp.status + ")");
}
const bmp = await createImageBitmap(await resp.blob());
const c = document.createElement("canvas");
c.width = bmp.width;
c.height = bmp.height;
const g = c.getContext("2d", { willReadFrequently: true });
g.drawImage(bmp, 0, 0);
const d = g.getImageData(0, 0, bmp.width, bmp.height);
fetch(
  "http://localhost:${COLLECT}/pix?name=verify&w=" + bmp.width + "&h=" + bmp.height,
  { method: "POST", body: new Uint8Array(d.data) }
);
`
);
for (const key of ["paint", "verify"]) {
  writeFileSync(join(bake, `page-${key}.html`), html(key));
}

// ---------- collector: the pages POST their pixels here ----------
interface Pixels {
  bytes: Uint8Array;
  w: number;
  h: number;
}
const pix = new Map<string, Pixels>();
const cors = { "access-control-allow-origin": "*" };
Bun.serve({
  port: COLLECT,
  async fetch(req) {
    const url = new URL(req.url);
    if (req.method === "POST" && url.pathname === "/pix") {
      pix.set(url.searchParams.get("name") ?? "?", {
        bytes: new Uint8Array(await req.arrayBuffer()),
        w: Number(url.searchParams.get("w")),
        h: Number(url.searchParams.get("h")),
      });
      return new Response("ok", { headers: cors });
    }
    return new Response("nope", { status: 404, headers: cors });
  },
});

// waits without awaiting inside a loop (the lint's point: recursion makes
// each step's completion explicit)
async function waitUntil(
  done: () => boolean | Promise<boolean>,
  tries: number
): Promise<boolean> {
  if (await done()) {
    return true;
  }
  if (tries <= 0) {
    return false;
  }
  await Bun.sleep(100);
  return waitUntil(done, tries - 1);
}

// ---------- static server for the pages ----------
function fetchOk(url: string): Promise<boolean> {
  return fetch(url)
    .then((r) => r.ok)
    .catch(() => false);
}
const serve = Bun.spawn(["bun", "serve.ts", String(PORT)], {
  cwd: repo,
  stdio: ["ignore", "ignore", "ignore"],
});
if (!(await waitUntil(() => fetchOk(`${base}/page-paint.html`), 50))) {
  console.log("bake: serve.ts did not come up");
  serve.kill("SIGKILL");
  process.exit(1);
}

async function shoot(key: string, has: string): Promise<boolean> {
  const chrome = Bun.spawn(
    [
      CHROME,
      "--headless=new",
      "--mute-audio",
      "--autoplay-policy=user-gesture-required",
      "--disable-gpu-sandbox",
      `--user-data-dir=${join(bake, "chrome-profile")}`,
      "--window-size=640,480",
      "--virtual-time-budget=10000",
      `${base}/page-${key}.html`,
    ],
    { stdio: ["ignore", "pipe", "pipe"] }
  );
  const got = await waitUntil(() => pix.has(has), 150);
  chrome.kill("SIGKILL");
  if (!got) {
    const err = chrome.stderr ? await new Response(chrome.stderr).text() : "";
    const noise = err
      .split(/\r?\n/)
      .filter((l) => l.includes("CONSOLE") || l.includes("ERROR"))
      .slice(-6)
      .join("\n");
    console.log(`bake: ${key} page produced no pixels`);
    if (noise) {
      console.log(noise);
    }
  }
  return got;
}

// ---------- the run: paint, encode, write, verify ----------
const painted = (async () => {
  if (!(await shoot("paint", "paint"))) {
    serve.kill("SIGKILL");
    process.exit(1);
  }
  return pix.get("paint") as Pixels;
})();

const p = await painted;
const { png, mode, colors } = encodePng(p.w, p.h, p.bytes);
writeFileSync(join(assets, "atlas.png"), png);
writeFileSync(
  join(assets, "manifest.json"),
  `${JSON.stringify(
    {
      atlas: {
        file: "atlas.png",
        w: p.w,
        h: p.h,
        mode,
        colors,
        bytes: png.length,
      },
    },
    null,
    2
  )}\n`
);
console.log(
  `bake: atlas ${p.w}x${p.h} -> assets/textures/atlas.png (${mode}${
    mode === "indexed" ? `, ${colors}-colour CLUT` : ""
  }, ${png.length} bytes)`
);

if (!(await shoot("verify", "verify"))) {
  serve.kill("SIGKILL");
  process.exit(1);
}
serve.kill("SIGKILL");
const v = pix.get("verify") as Pixels;

// ---------- the verdict: the file is the canvas ----------
function alphaStats(bytes: Uint8Array): number {
  let partial = 0;
  for (let i = 3; i < bytes.length; i += 4) {
    if (bytes[i] !== 0 && bytes[i] !== 255) {
      partial += 1;
    }
  }
  return partial;
}

if (v.w !== p.w || v.h !== p.h || v.bytes.length !== p.bytes.length) {
  console.log(
    `bake: size mismatch (painted ${p.w}x${p.h}, decoded ${v.w}x${v.h})`
  );
  process.exit(1);
}
let diff = 0;
for (let i = 0; i < p.bytes.length; i += 1) {
  if (p.bytes[i] !== v.bytes[i]) {
    diff += 1;
  }
}
const partial = alphaStats(p.bytes);
if (diff === 0) {
  console.log(
    `bake: decoded PNG is the painted canvas, byte for byte (${p.w * p.h} px, ${partial} partial-alpha px)`
  );
  process.exit(0);
}
console.log(
  `bake: ${diff} of ${p.bytes.length} bytes differ (${partial} partial-alpha px — premultiply round-trip?)`
);
process.exit(1);
