// Pixel-parity harness — the cube demo's acceptance test. The parity unit
// test proves lopoly compiles the same GLSL as three-psx; this proves it
// draws the same picture: one fixed scene, rendered at one fixed time
// through both libraries in headless Chrome, canvas pixels read back and
// demanded identical. Run with `bun run lopoly:golden`. Needs the
// three-psx sibling checkout and Chrome; skips loudly without them.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const upstream = join(
  import.meta.dir,
  "..",
  "..",
  "..",
  "..",
  "three-psx",
  "src"
);
if (!existsSync(join(upstream, "PSX.ts"))) {
  console.log("golden: no three-psx sibling checkout — skipped");
  process.exit(0);
}

const CHROME =
  process.env.CHROME ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const golden = `${import.meta.dir}/.golden`;
const repo = join(import.meta.dir, "..", "..", "..");
const PORT = 8182;
const COLLECT = 9334;
const W = 640;
const H = 480;

// ---------- vendor: three-psx's context, served from inside this repo ----------
const vendor = join(golden, "three-psx", "src");
mkdirSync(vendor, { recursive: true });
await Promise.all(
  ["PSX.ts", "shaders.ts", "presets.ts"].map(async (f) => {
    const src = await Bun.file(join(upstream, f)).text();
    // upstream imports each other by .js; serve.ts transpiles .ts paths
    writeFileSync(
      join(vendor, f),
      src.replace(/(?<path>\.\/\w+)\.js/g, "$<path>.ts")
    );
  })
);

// ---------- the fixed scene, once per library ----------
const page = (key: string, ctor: string, imp: string) => `
import * as THREE from "three";
import { ${ctor} } from "${imp}";

function checker(a: string, b: string): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const g = c.getContext("2d")!;
  for (let y = 0; y < 8; y += 1)
    for (let x = 0; x < 8; x += 1) {
      g.fillStyle = (x + y) % 2 ? a : b;
      g.fillRect(x * 8, y * 8, 8, 8);
    }
  return new THREE.CanvasTexture(c);
}

const canvas = document.createElement("canvas");
canvas.width = ${W};
canvas.height = ${H};
document.body.appendChild(canvas);
// one renderer, built identically for both pages, with the drawing buffer
// kept so readPixels can see the final frame
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: false,
  preserveDrawingBuffer: true,
});
renderer.setPixelRatio(1);
const psx = new ${ctor}({ renderer, width: 320, height: 240 });
psx.setSize(${W}, ${H});
psx.setFog(0x101018, 4, 30);
psx.setLight([-0.5, -1, -0.3], 0xffffff, 0x404050);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x101018);
const camera = new THREE.PerspectiveCamera(60, psx.viewAspect, 0.1, 100);
const floorTex = checker("#3a5", "#294");
floorTex.repeat.set(12, 12);
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(30, 30, 10, 10),
  psx.material({ map: floorTex })
);
floor.rotation.x = -Math.PI / 2;
scene.add(floor);
const cube = new THREE.Mesh(
  new THREE.BoxGeometry(2, 2, 2),
  psx.material({ map: checker("#d84", "#a52") })
);
cube.position.y = 1.6;
scene.add(cube);

// one fixed moment of the example's orbit, no clock, no rAF
const T = 4.2;
cube.rotation.y = T * 0.6;
camera.position.set(Math.sin(T * 0.25) * 7, 3, Math.cos(T * 0.25) * 7);
camera.lookAt(0, 1.2, 0);
psx.render(scene, camera, T);

const gl = renderer.getContext();
const px = new Uint8Array(${W} * ${H} * 4);
gl.readPixels(0, 0, ${W}, ${H}, gl.RGBA, gl.UNSIGNED_BYTE, px);
fetch("http://localhost:${COLLECT}/pix?key=${key}", {
  method: "POST",
  body: px,
});
`;

const html = (key: string) => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>lopoly golden — ${key}</title>
    <style>
      html,
      body {
        margin: 0;
        background: #000;
        overflow: hidden;
      }
    </style>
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

writeFileSync(
  join(golden, "page-psx.ts"),
  page("psx", "PSX", "/lopoly/test/golden/.golden/three-psx/src/PSX.ts")
);
writeFileSync(
  join(golden, "page-lopoly.ts"),
  page("lopoly", "PSXContext", "/lopoly/src/index.ts")
);
for (const key of ["psx", "lopoly"]) {
  writeFileSync(join(golden, `page-${key}.html`), html(key));
}

// ---------- collector: the pages POST their pixels here ----------
const pix = new Map<string, Uint8Array>();
Bun.serve({
  port: COLLECT,
  async fetch(req) {
    const url = new URL(req.url);
    if (req.method === "POST" && url.pathname === "/pix") {
      const key = url.searchParams.get("key") ?? "?";
      pix.set(key, new Uint8Array(await req.arrayBuffer()));
      return new Response("ok", {
        headers: { "access-control-allow-origin": "*" },
      });
    }
    return new Response("nope", {
      status: 404,
      headers: { "access-control-allow-origin": "*" },
    });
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

function fetchOk(url: string): Promise<boolean> {
  return fetch(url)
    .then((r) => r.ok)
    .catch(() => false);
}

// ---------- static server for the pages ----------
const serve = Bun.spawn(["bun", "serve.ts", String(PORT)], {
  cwd: repo,
  stdio: ["ignore", "ignore", "ignore"],
});
const base = `http://localhost:${PORT}/lopoly/test/golden/.golden`;
if (!(await waitUntil(() => fetchOk(`${base}/page-psx.html`), 50))) {
  console.log("golden: serve.ts did not come up");
  serve.kill("SIGKILL");
  process.exit(1);
}

const profile = join(golden, "chrome-profile");
async function shoot(key: string): Promise<boolean> {
  const chrome = Bun.spawn(
    [
      CHROME,
      "--headless=new",
      "--mute-audio",
      "--autoplay-policy=user-gesture-required",
      "--disable-gpu-sandbox",
      `--user-data-dir=${profile}`,
      "--window-size=640,480",
      "--virtual-time-budget=8000",
      `${base}/page-${key}.html`,
    ],
    { stdio: ["ignore", "ignore", "ignore"] }
  );
  const got = await waitUntil(() => pix.has(key), 100);
  chrome.kill("SIGKILL");
  return got;
}

async function shootAll(keys: string[]): Promise<boolean> {
  const [key, ...rest] = keys;
  if (key === undefined) {
    return true;
  }
  return (await shoot(key)) && (await shootAll(rest));
}

if (!(await shootAll(["psx", "lopoly"]))) {
  console.log("golden: a page produced no pixels (Chrome failed?)");
  serve.kill("SIGKILL");
  process.exit(1);
}
serve.kill("SIGKILL");

// ---------- the verdict ----------
const a = pix.get("lopoly");
const b = pix.get("psx");
if (!(a && b)) {
  console.log("golden: missing pixels");
  process.exit(1);
}
let diff = 0;
let maxDelta = 0;
for (let i = 0; i < a.length; i += 1) {
  if (a[i] !== b[i]) {
    diff += 1;
    maxDelta = Math.max(maxDelta, Math.abs(a[i] - b[i]));
  }
}
const total = a.length / 4;
if (diff === 0) {
  console.log(`golden: pixel-for-pixel identical (${total} px compared)`);
} else {
  console.log(
    `golden: ${diff} of ${a.length} bytes differ across ${total} px, max channel delta ${maxDelta}`
  );
}
process.exit(diff === 0 ? 0 : 1);
