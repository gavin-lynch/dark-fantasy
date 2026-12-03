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

// ---------- the game-model smoke: every gated chunk, one real GPU ----------
// three-psx cannot render this scene (the chunks are the game's own model),
// so this page proves the other half of the port: the game-mode GLSL
// compiles and draws on real hardware, not just as strings in a test.
// A chunk that fails to compile makes three skip the mesh; one that fails
// at runtime leaves black — the census verdict below catches both.
const gamePage = /* ts */ `
import * as THREE from "three";
import { PSXContext } from "/lopoly/src/index.ts";

// anything the GPU or runtime complains about goes to the collector: a
// single failed chunk must not hide behind the meshes that did draw
const say = (msg: string) =>
  fetch("http://localhost:${COLLECT}/err?k=game", {
    method: "POST",
    body: msg.slice(0, 400),
  }).catch(() => {});
const origError = console.error;
console.error = (...a: unknown[]) => {
  say(String(a[0]));
  origError(...a);
};
window.addEventListener("error", (e) => say(e.message));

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

// a per-vertex attribute filled from a repeating pattern
function attr(
  geo: THREE.BufferGeometry,
  name: string,
  item: number,
  pattern: number[]
): void {
  const n = geo.attributes.position.count;
  const a = new Float32Array(n * item);
  for (let i = 0; i < a.length; i += 1) a[i] = pattern[i % item];
  geo.setAttribute(name, new THREE.BufferAttribute(a, item));
}

const canvas = document.createElement("canvas");
canvas.width = ${W};
canvas.height = ${H};
document.body.appendChild(canvas);
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: false,
  preserveDrawingBuffer: true,
});
renderer.setPixelRatio(1);
const psx = new PSXContext({ renderer, width: 320, height: 240 });
psx.setSize(${W}, ${H});
psx.setFog(0x101018, 4, 30, { a: 0.6, near: 25, far: 60 });
psx.setGteAmbient(0x404050);
psx.setGteLight(0, [-0.5, -1, -0.3], 0xfff0d0, 1);
psx.setGteLight(1, [1, 0.2, 0], 0x304060);
psx.setGteLight(2, [0, 0.6, 1], 0x201520);
psx.shared.sunK.value = 0.9;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x101018);
const camera = new THREE.PerspectiveCamera(60, psx.viewAspect, 0.1, 100);

// the game model with its two attribute chunks: fade groups + atlas window
const floorTex = checker("#3a5", "#294");
floorTex.repeat.set(12, 12);
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(30, 30, 1, 1),
  psx.material({
    map: floorTex,
    fade: true,
    tile: true,
    features: { affineLight: true },
  })
);
attr(floor.geometry, "fade", 1, [2]);
attr(floor.geometry, "tile", 4, [0.1, 0.1, 0.5, 0.5]);
floor.rotation.x = -Math.PI / 2;
scene.add(floor);
psx.setFade(2, 0.35); // part of the floor stipple-dissolves

// affine light + wave: the cube swims, tints and swells at once
const cube = new THREE.Mesh(
  new THREE.BoxGeometry(2, 2, 2),
  psx.material({
    map: checker("#d84", "#a52"),
    wave: 0.4,
    features: { affineLight: true },
  })
);
cube.position.y = 1.6;
scene.add(cube);

// prelit: the vertex colours *are* the light
const wall = new THREE.Mesh(
  new THREE.BoxGeometry(6, 3, 0.3),
  psx.material({ prelit: true, features: { affineLight: true } })
);
attr(wall.geometry, "color", 3, [0.9, 0.45, 0.8]);
wall.position.set(0, 1.5, -4);
scene.add(wall);

// the GTE path proper with the fogTail bands (no affineLight subsumption)
const pillar = new THREE.Mesh(
  new THREE.BoxGeometry(1, 4, 1),
  psx.material({
    map: checker("#99a", "#556"),
    features: { gte3: true, fogTail: true },
  })
);
pillar.position.set(4, 2, -2);
scene.add(pillar);

// blend against the framebuffer, with the cutout, the nudge and the scroll
const flame = new THREE.Mesh(
  new THREE.PlaneGeometry(2, 2),
  psx.material({
    map: checker("#f80", "#f00"),
    blend: "add",
    alphaTest: 0.1,
    uvOff: [0.1, 0.05],
    scroll: [0.5, 0.2],
    features: { gte3: true, fogTail: true },
  })
);
flame.position.set(-4, 1.5, -1);
scene.add(flame);

// instancing: the modelMatrix alias, expanding under three's define
const rocks = new THREE.InstancedMesh(
  new THREE.BoxGeometry(0.7, 0.7, 0.7),
  psx.material({
    color: 0x8877aa,
    features: { instancing: true, gte3: true, fogTail: true },
  }),
  3
);
const mats = [-2, 0, 2];
for (const [i, x] of mats.entries()) {
  rocks.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 0.4, 3));
}
rocks.instanceMatrix.needsUpdate = true;
scene.add(rocks);

// decal: polygon-offset onto the pillar's face, unfogged, cutout edges
const sticker = new THREE.Mesh(
  new THREE.PlaneGeometry(0.8, 0.8),
  psx.material({
    map: checker("#0ff", "#0aa"),
    decal: 2,
    alphaTest: 0.2,
    features: { gte3: true, fog: false },
  })
);
sticker.position.set(4, 2.2, -1.49);
scene.add(sticker);

const T = 4.2;
cube.rotation.y = T * 0.6;
(flame.material as THREE.ShaderMaterial).uniforms.uUvOff.value.set(
  Math.sin(T) * 0.2,
  0
);
camera.position.set(Math.sin(T * 0.25) * 7, 3, Math.cos(T * 0.25) * 7);
camera.lookAt(0, 1.2, 0);
psx.render(scene, camera, T);

const gl = renderer.getContext();
const px = new Uint8Array(${W} * ${H} * 4);
gl.readPixels(0, 0, ${W}, ${H}, gl.RGBA, gl.UNSIGNED_BYTE, px);
fetch("http://localhost:${COLLECT}/pix?key=game", {
  method: "POST",
  body: px,
});
`;
writeFileSync(join(golden, "page-game.ts"), gamePage);
for (const key of ["psx", "lopoly", "game"]) {
  writeFileSync(join(golden, `page-${key}.html`), html(key));
}

// ---------- collector: the pages POST their pixels here ----------
const pix = new Map<string, Uint8Array>();
const errs = new Map<string, string[]>();
const cors = { "access-control-allow-origin": "*" };
Bun.serve({
  port: COLLECT,
  async fetch(req) {
    const url = new URL(req.url);
    if (req.method === "POST" && url.pathname === "/pix") {
      const key = url.searchParams.get("key") ?? "?";
      pix.set(key, new Uint8Array(await req.arrayBuffer()));
      return new Response("ok", { headers: cors });
    }
    if (req.method === "POST" && url.pathname === "/err") {
      const key = url.searchParams.get("k") ?? "?";
      errs.set(key, [...(errs.get(key) ?? []), await req.text()]);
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

if (!(await shootAll(["psx", "lopoly", "game"]))) {
  console.log("golden: a page produced no pixels (Chrome failed?)");
  serve.kill("SIGKILL");
  process.exit(1);
}
serve.kill("SIGKILL");

// let any console.error POSTs racing the pixels land before the verdicts
await Bun.sleep(400);
const gameErrs = errs.get("game") ?? [];
if (gameErrs.length > 0) {
  console.log(`golden: game page logged ${gameErrs.length} error(s):`);
  for (const e of gameErrs) {
    console.log("  ", e.slice(0, 300));
  }
  process.exit(1);
}

// ---------- the game-model census ----------
// no upstream counterpart exists for the game's chunks, so the demand is
// honesty of a different kind: the frame must be a real PS1 picture —
// enough distinct colours that textured, lit, blended geometry actually
// drew (a shader that failed to compile would leave mostly background)
const game = pix.get("game");
if (!game) {
  console.log("golden: no game pixels");
  process.exit(1);
}
const seen = new Set<number>();
let bright = 0;
for (let i = 0; i < game.length; i += 4) {
  seen.add(game[i] * 65_536 + game[i + 1] * 256 + game[i + 2]);
  if (game[i] + game[i + 1] + game[i + 2] > 150) {
    bright += 1;
  }
}
const fracBright = bright / (W * H);
if (seen.size < 24 || fracBright < 0.01) {
  console.log(
    `golden: game scene looks dead (${seen.size} colours, ${(fracBright * 100).toFixed(1)}% lit px) — a chunk failed to compile or draw`
  );
  process.exit(1);
}
console.log(
  `golden: game model drew for real (${seen.size} colours, ${(fracBright * 100).toFixed(1)}% lit px)`
);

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
