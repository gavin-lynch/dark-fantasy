// Triage for the D2 spike: four quads, four ports of the same material
// with one suspect disabled each — the frame tells which term goes black.
//   A (left):  baseline — full affineLight + fade + GTE
//   B:         unlit:true   (kills the GTE block: lit = 1)
//   C:         noFog:true   (kills the fog mix)
//   D (right): affine:false  (kills the uv divide: perspective sampling)
// Run: bun lopoly/spike/tsl/debug.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const CHROME =
  process.env.CHROME ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const spike = `${import.meta.dir}/.spike`;
const repo = join(import.meta.dir, "..", "..", "..");
const PORT = 8187;
const COLLECT = 9336;
const W = 640;
const H = 480;

mkdirSync(spike, { recursive: true });
writeFileSync(
  join(spike, "page-dbg.ts"),
  /* ts */ `
import * as THREE from "three";
import { PSXContext } from "/packages/lopoly/src/index.ts";
import { WebGPURenderer } from "three/webgpu";
import { psxNodeMaterial } from "/packages/lopoly/spike/tsl/tsl-material.ts";
THREE.ColorManagement.enabled = false;

function checker(a: string, b: string): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const g = c.getContext("2d");
  if (g) {
    for (let y = 0; y < 8; y += 1)
      for (let x = 0; x < 8; x += 1) {
        g.fillStyle = (x + y) % 2 ? a : b;
        g.fillRect(x * 8, y * 8, 8, 8);
      }
  }
  return new THREE.CanvasTexture(c);
}

const psx = new PSXContext({ width: ${W}, height: ${H} });
psx.setFog(0x101018, 6, 30, { a: 0.7, near: 10, far: 60 });
psx.setGteAmbient(0x404050, 1.2);
psx.setGteLight(0, [0.2, 0.8, 0.5], 0xffd9a0, 1);
psx.setGteLight(1, [-0.6, 0.3, 0.7], 0x8fb7ff, 1);
psx.setGteLight(2, [0.0, -0.4, 0.9], 0xff9d6b, 1);
psx.shared.sunK.value = 0.85;
psx.shared.time.value = 4.2;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x101018);
const camera = new THREE.PerspectiveCamera(60, ${W} / ${H}, 0.1, 100);
camera.position.set(0, 2.2, 8);
camera.lookAt(0, 1.2, 0);

const tex = checker("#5f6", "#2a3");
const variants = [
  { x: -4.5, o: { fade: true } },
  { x: -1.5, o: { unlit: true } },
  { x: 1.5, o: { noFog: true } },
  { x: 4.5, o: { affine: false } },
];
for (const v of variants) {
  const geo = new THREE.PlaneGeometry(2.6, 2.6);
  if (v.o.fade) {
    const fa = new Float32Array(geo.getAttribute("position").count);
    fa.fill(1); // group 1: the shared uFade[1] = 0.62 dissolve
    geo.setAttribute("fade", new THREE.BufferAttribute(fa, 1));
  }
  const q = new THREE.Mesh(geo, psxNodeMaterial(psx.shared, { map: tex, amb: 0.1, ...v.o }));
  q.position.set(v.x, 1.4, 0);
  scene.add(q);
}
psx.setFade(1, 0.62);

const canvas = document.createElement("canvas");
canvas.width = ${W};
canvas.height = ${H};
document.body.appendChild(canvas);
const gl = canvas.getContext("webgl2", {
  alpha: true,
  antialias: false,
  depth: true,
  stencil: false,
  preserveDrawingBuffer: true,
});
if (gl) {
  // capture the generated GLSL: every shader the fallback compiles goes
  // through shaderSource, so the real vertex program lands in the log
  const origSrc = gl.shaderSource.bind(gl);
  gl.shaderSource = (shader, source) => {
    fetch("http://localhost:${COLLECT}/err?k=dbg", {
      method: "POST",
      body: source,
    }).catch(() => undefined);
    origSrc(shader, source);
  };
  const renderer = new WebGPURenderer({ canvas, forceWebGL: true, context: gl });
  renderer.setPixelRatio(1);
  await renderer.init();
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  await renderer.renderAsync(scene, camera);
  const px = new Uint8Array(${W} * ${H} * 4);
  gl.readPixels(0, 0, ${W}, ${H}, gl.RGBA, gl.UNSIGNED_BYTE, px);
  await fetch("http://localhost:${COLLECT}/pix?key=dbg", { method: "POST", body: px }).catch(() => undefined);
}
`
);
writeFileSync(
  join(spike, "page-dbg.html"),
  `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <script type="importmap">
      {
        "imports": {
          "three": "https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js",
          "three/webgpu": "https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.webgpu.js",
          "three/tsl": "https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.tsl.js",
          "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/"
        }
      }
    </script>
  </head>
  <body>
    <script type="module" src="./page-dbg.ts"></script>
  </body>
</html>
`
);

const serve = Bun.spawn(["bun", "serve.ts", String(PORT)], {
  cwd: repo,
  stdio: ["ignore", "ignore", "ignore"],
});
let got: Uint8Array | null = null;
const shaders: string[] = [];
Bun.serve({
  port: COLLECT,
  async fetch(req) {
    const url = new URL(req.url);
    if (req.method === "POST" && url.pathname === "/pix") {
      got = new Uint8Array(await req.arrayBuffer());
      return new Response("ok");
    }
    if (req.method === "POST" && url.pathname === "/err") {
      shaders.push(await req.text());
      return new Response("ok");
    }
    return new Response("nope", { status: 404 });
  },
});

async function waitUntil(done: () => boolean, tries: number): Promise<boolean> {
  if (done()) {
    return true;
  }
  if (tries <= 0) {
    return false;
  }
  await Bun.sleep(100);
  return waitUntil(done, tries - 1);
}

const ok = await waitUntil(
  () =>
    fetch(
      `http://localhost:${PORT}/packages/lopoly/spike/tsl/.spike/page-dbg.html`
    )
      .then((r) => r.ok)
      .catch(() => false),
  50
);
if (!ok) {
  console.log("debug: serve.ts did not come up");
  serve.kill("SIGKILL");
  process.exit(1);
}
const chrome = Bun.spawn(
  [
    CHROME,
    "--headless=new",
    "--mute-audio",
    "--disable-gpu-sandbox",
    "--enable-logging=stderr",
    `--user-data-dir=${spike}/chrome-dbg`,
    "--window-size=640,480",
    `http://localhost:${PORT}/packages/lopoly/spike/tsl/.spike/page-dbg.html`,
  ],
  { stdio: ["ignore", "ignore", "pipe"] }
);
chrome.stderr
  .pipeTo(
    new WritableStream({
      // drain and drop: an unread stderr pipe can wedge the page (harness law)
      write: (_chunk: Uint8Array): undefined => undefined,
    })
  )
  .catch(() => undefined);
const landed = await waitUntil(() => got !== null, 400);
chrome.kill("SIGKILL");
await chrome.exited;
serve.kill("SIGKILL");
if (!landed || got === null) {
  console.log("debug: no pixels");
  process.exit(1);
}
// let shader POSTs racing the pixels land
await Bun.sleep(500);
writeFileSync(join(spike, "dbg.rgba"), got);
// the vertex program is the one that writes gl_Position
const vert = shaders.find((s) => s.includes("gl_Position"));
if (vert) {
  writeFileSync(join(spike, "dbg-vert.glsl"), vert);
  console.log(
    `debug: saved .spike/dbg-vert.glsl (${vert.split("\n").length} lines)`
  );
}
// everything else is a fragment program; keep them all
shaders
  .filter((s) => !s.includes("gl_Position"))
  .forEach((s, i) => {
    writeFileSync(join(spike, `dbg-frag${i}.glsl`), s);
  });
console.log(`debug: captured ${shaders.length} shaders`);
console.log("debug: saved .spike/dbg.rgba");
process.exit(0);
