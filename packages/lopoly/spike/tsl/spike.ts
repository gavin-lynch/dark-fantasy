// The D2 gate spike runner (roadmap item 4): renders ONE fixed scene —
// the game model's affine uv·w + per-vertex GTE + FADE flat stipple +
// binary snap — through three paths in headless Chrome:
//   glsl   the shipped lopoly composer on the classic WebGLRenderer (oracle)
//   tslgl  the TSL port on WebGPURenderer's forced-WebGL2 backend
//   tslgpu the same TSL port on native WebGPU (Dawn; skipped without an adapter)
// The verdict the gate asks for — is @psx/tsl a backend or a someday — is
// read off the pixel numbers: byte identity (glsl vs tslgl) means the port
// is exact on the same GPU; a bounded, explainable delta on native WebGPU
// means the abstraction holds with a raster-backend caveat.
// Run: bun lopoly/spike/tsl/spike.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const CHROME =
  process.env.CHROME ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const spike = `${import.meta.dir}/.spike`;
const repo = join(import.meta.dir, "..", "..", "..");
const PORT = 8186;
const COLLECT = 9335;
const W = 640;
const H = 480;

// ---------- the shared scene, verbatim in all three pages ----------
// identical state, geometry, textures, camera — only the material mint
// (MAT) and the renderer/readback (BOOT) differ
const COMMON = /* ts */ `
import * as THREE from "three";
import { PSXContext } from "/packages/lopoly/src/index.ts";

const say = (msg: string) =>
  fetch("http://localhost:${COLLECT}/err?k=KEY", {
    method: "POST",
    body: String(msg).slice(0, 24000),
  }).catch(() => undefined);
const origError = console.error;
console.error = (...a: unknown[]) => {
  say(String(a[0]));
  origError(...a);
};
window.addEventListener("error", (e) => say(e.message));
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

// one PSXContext owns the shared state; its own renderer never draws
const psx = new PSXContext({ width: ${W}, height: ${H} });
psx.setFog(0x101018, 6, 30, { a: 0.7, near: 10, far: 60 });
psx.setGteAmbient(0x404050, 1.2);
psx.setGteLight(0, [0.2, 0.8, 0.5], 0xffd9a0, 1); // the sun slot (uSunK)
psx.setGteLight(1, [-0.6, 0.3, 0.7], 0x8fb7ff, 1);
psx.setGteLight(2, [0.0, -0.4, 0.9], 0xff9d6b, 1);
psx.shared.sunK.value = 0.85;
psx.shared.time.value = 4.2; // the fixed moment, as every golden page sets it
psx.setFade(1, 0.62); // dissolve group 1 into the dither band

const MAT = MINT;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x101018);
const camera = new THREE.PerspectiveCamera(60, ${W} / ${H}, 0.1, 100);
camera.position.set(5.5, 2.6, 7.5);
camera.lookAt(0, 0.7, 0);

// affine swim wants large tris at a grazing angle; GTE wants varied
// normals; FADE wants per-face groups
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(30, 30, 10, 10),
  MAT({ map: checker("#3a5", "#294"), scroll: [0.04, 0.01], amb: 0.1 })
);
floor.rotation.x = -Math.PI / 2;
scene.add(floor);

const pg = new THREE.PlaneGeometry(7, 7, 1, 1);
const pc = pg.getAttribute("position");
pg.setAttribute(
  "fade",
  new THREE.BufferAttribute(new Float32Array(pc.count).fill(1), 1)
);
const panel = new THREE.Mesh(
  pg,
  MAT({
    map: checker("#d84", "#a52"),
    color: 0xe8e0d0,
    fade: true,
    amb: 0.18,
    uvOff: [0.03, -0.02],
  })
);
panel.position.set(-2.6, 1.9, -1.2);
panel.rotation.set(0, 0.65, 0.14);
scene.add(panel);

const bg = new THREE.BoxGeometry(2, 2, 2);
const bc = bg.getAttribute("position");
const fb = new Float32Array(bc.count);
fb[8] = fb[9] = fb[10] = fb[11] = 1; // the +y face dissolves
fb[20] = fb[21] = fb[22] = fb[23] = 1; // the -z face too
bg.setAttribute("fade", new THREE.BufferAttribute(fb, 1));
const cube = new THREE.Mesh(bg, MAT({ map: checker("#8cf", "#37a"), fade: true, amb: 0.14 }));
cube.position.set(1.8, 1.1, 0.4);
cube.rotation.y = 0.6;
scene.add(cube);

const send = (px: Uint8Array, m: string) =>
  fetch("http://localhost:${COLLECT}/pix?key=KEY&meta=" + m, {
    method: "POST",
    body: px,
  }).catch(() => undefined);
`;

// the two mints, in the pages' own words
const MINT_GLSL = /* ts */ `(o: {
  map?: THREE.Texture | null;
  color?: number;
  scroll?: [number, number];
  uvOff?: [number, number];
  amb?: number;
  fade?: boolean;
}) =>
  psx.material({
    map: o.map ?? null,
    color: o.color ?? 0xffffff,
    scroll: o.scroll,
    uvOff: o.uvOff,
    amb: o.amb,
    fade: o.fade,
    features: {
      wobble: false,
      gouraud: false,
      pointLight: false,
      fog: false,
      affineLight: true,
    },
  })`;

const MINT_TSL = /* ts */ `(o: {
  map?: THREE.Texture | null;
  color?: number;
  scroll?: [number, number];
  uvOff?: [number, number];
  amb?: number;
  fade?: boolean;
}) => psxNodeMaterial(psx.shared, o)`;

// the renderers and readbacks; the same context attributes everywhere
const BOOT_GLSL = /* ts */ `
const canvas = document.createElement("canvas");
canvas.width = ${W};
canvas.height = ${H};
document.body.appendChild(canvas);
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: false,
  depth: true,
  stencil: false,
  preserveDrawingBuffer: true,
});
renderer.setPixelRatio(1);
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.render(scene, camera);
const gl = renderer.getContext();
const px = new Uint8Array(${W} * ${H} * 4);
gl.readPixels(0, 0, ${W}, ${H}, gl.RGBA, gl.UNSIGNED_BYTE, px);
await send(px, "gl");
`;

const BOOT_TSL_GL = /* ts */ `
import { WebGPURenderer } from "three/webgpu";
import { psxNodeMaterial } from "/packages/lopoly/spike/tsl/tsl-material.ts";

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
if (!gl) {
  await send(new Uint8Array(0), "skip:no-webgl2");
} else {
  const renderer = new WebGPURenderer({
    canvas,
    forceWebGL: true,
    context: gl,
    depth: true,
    stencil: false,
  });
  renderer.setPixelRatio(1);
  await renderer.init();
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  await renderer.renderAsync(scene, camera);
  const px = new Uint8Array(${W} * ${H} * 4);
  gl.readPixels(0, 0, ${W}, ${H}, gl.RGBA, gl.UNSIGNED_BYTE, px);
  await send(px, "tsl-webgl");
}
`;

const BOOT_TSL_GPU = /* ts */ `
import { WebGPURenderer } from "three/webgpu";
import { psxNodeMaterial } from "/packages/lopoly/spike/tsl/tsl-material.ts";

const gpu = navigator.gpu;
if (!gpu) {
  await send(new Uint8Array(0), "skip:no-navigator.gpu");
} else {
  const adapter = await gpu.requestAdapter();
  if (!adapter) {
    await send(new Uint8Array(0), "skip:no-adapter");
  } else {
    const canvas = document.createElement("canvas");
    canvas.width = ${W};
    canvas.height = ${H};
    document.body.appendChild(canvas);
    const renderer = new WebGPURenderer({ canvas });
    renderer.setPixelRatio(1);
    await renderer.init();
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    await renderer.renderAsync(scene, camera);
    // a WebGPU canvas has no readPixels: bitmap -> 2d, flipped bottom-up
    let src: Uint8Array | null = null;
    try {
      const bmp = await createImageBitmap(canvas);
      const off = new OffscreenCanvas(${W}, ${H});
      const ctx = off.getContext("2d");
      if (ctx) {
        ctx.drawImage(bmp, 0, 0);
        src = new Uint8Array(ctx.getImageData(0, 0, ${W}, ${H}).data.buffer);
      }
    } catch (e) {
      say("webgpu readback failed: " + String(e));
    }
    if (!src) {
      await send(new Uint8Array(0), "skip:no-readback");
    } else {
      const data = src;
      const px = new Uint8Array(${W} * ${H} * 4);
      for (let y = 0; y < ${H}; y += 1) {
        const from = (${H} - 1 - y) * ${W} * 4;
        px.set(data.subarray(from, from + ${W} * 4), y * ${W} * 4);
      }
      await send(px, "tsl-webgpu");
    }
  }
}
`;

function pageTs(key: string, mint: string, boot: string): string {
  return COMMON.replace("const MAT = MINT;", `const MAT = ${mint};`)
    .replace(/KEY/g, key)
    .concat(boot);
}

const html = (key: string) => `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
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
          "three": "https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js",
          "three/webgpu": "https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.webgpu.js",
          "three/tsl": "https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.tsl.js",
          "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/"
        }
      }
    </script>
  </head>
  <body>
    <script type="module" src="./page-${key}.ts"></script>
  </body>
</html>
`;

mkdirSync(spike, { recursive: true });
writeFileSync(
  join(spike, "page-glsl.ts"),
  pageTs("glsl", MINT_GLSL, BOOT_GLSL)
);
writeFileSync(
  join(spike, "page-tslgl.ts"),
  pageTs("tslgl", MINT_TSL, BOOT_TSL_GL)
);
writeFileSync(
  join(spike, "page-tslgpu.ts"),
  pageTs("tslgpu", MINT_TSL, BOOT_TSL_GPU)
);
for (const key of ["glsl", "tslgl", "tslgpu"]) {
  writeFileSync(join(spike, `page-${key}.html`), html(key));
}

// ---------- static server + collector (the golden harness's own laws) ----------
const serve = Bun.spawn(["bun", "serve.ts", String(PORT)], {
  cwd: repo,
  stdio: ["ignore", "ignore", "ignore"],
});
const base = `http://localhost:${PORT}/packages/lopoly/spike/tsl/.spike`;

const pix = new Map<string, Uint8Array>();
const meta = new Map<string, string>();
const errs = new Map<string, string[]>();
const cors = { "access-control-allow-origin": "*" };
Bun.serve({
  port: COLLECT,
  async fetch(req) {
    const url = new URL(req.url);
    if (req.method === "POST" && url.pathname === "/pix") {
      const key = url.searchParams.get("key") ?? "?";
      pix.set(key, new Uint8Array(await req.arrayBuffer()));
      const m = url.searchParams.get("meta");
      if (m !== null) {
        meta.set(key, m);
      }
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

if (!(await waitUntil(() => fetchOk(`${base}/page-glsl.html`), 50))) {
  console.log("spike: serve.ts did not come up");
  serve.kill("SIGKILL");
  process.exit(1);
}

async function shoot(key: string, webgpu: boolean): Promise<boolean> {
  // harness law (docs/roadmap.md): no virtual-time-budget, stderr drained
  // from spawn, a profile per page, SIGKILL + await exited after the POST
  const chrome = Bun.spawn(
    [
      CHROME,
      "--headless=new",
      "--mute-audio",
      "--autoplay-policy=user-gesture-required",
      "--disable-gpu-sandbox",
      "--enable-logging=stderr",
      "--v=0",
      ...(webgpu ? ["--enable-unsafe-webgpu"] : []),
      `--user-data-dir=${spike}/chrome-${key}`,
      "--window-size=640,480",
      `${base}/page-${key}.html`,
    ],
    { stdio: ["ignore", "ignore", "pipe"] }
  );
  const tail: string[] = [];
  chrome.stderr
    .pipeTo(
      new WritableStream({
        write(chunk) {
          tail.push(new TextDecoder().decode(chunk));
          while (tail.length > 64) {
            tail.shift();
          }
        },
      })
    )
    .catch(() => undefined);
  const got = await waitUntil(() => pix.has(key), 600);
  chrome.kill("SIGKILL");
  await chrome.exited;
  if (!got) {
    const noise = tail
      .join("")
      .split(/\r?\n/)
      .filter((l) => l.includes("CONSOLE") || l.includes("ERROR"))
      .slice(-6)
      .join("\n");
    console.log(`spike: ${key} produced no pixels`);
    for (const e of errs.get(key) ?? []) {
      console.log("   page:", e.slice(0, 300));
    }
    if (noise) {
      console.log(noise);
    }
  }
  return got;
}

const okG = await shoot("glsl", false);
const okB = await shoot("tslgl", false);
const okC = await shoot("tslgpu", true);
serve.kill("SIGKILL");
if (!okG) {
  console.log("spike: the oracle page failed to render");
  process.exit(1);
}
if (!okB) {
  console.log("spike: the TSL/WebGL2 page failed to render");
  process.exit(1);
}

// ---------- the verdicts ----------
function diff(a: Uint8Array, b: Uint8Array): { n: number; max: number } {
  let n = 0;
  let max = 0;
  for (let i = 0; i < a.length; i += 4) {
    const m = Math.max(
      Math.abs(a[i] - b[i]),
      Math.abs(a[i + 1] - b[i + 1]),
      Math.abs(a[i + 2] - b[i + 2]),
      Math.abs(a[i + 3] - b[i + 3])
    );
    if (m > 0) {
      n += 1;
    }
    if (m > max) {
      max = m;
    }
  }
  return { n, max };
}

const oracle = pix.get("glsl");
const tslGl = pix.get("tslgl");
if (!(oracle && tslGl)) {
  console.log("spike: missing pixel buffers");
  process.exit(1);
}
const total = W * H;
const dAB = diff(oracle, tslGl);
console.log(
  `glsl vs tslgl (same WebGL2 GPU):  ${dAB.n}/${total} px differ, max delta ${dAB.max}`
);
// triage aid: the raw buffers land next to the pages for eyeballing
writeFileSync(join(spike, "glsl.rgba"), oracle);
writeFileSync(join(spike, "tslgl.rgba"), tslGl);
for (const e of errs.get("tslgl") ?? []) {
  console.log("   tslgl console:", e.slice(0, 24_000));
}
if (okC && (pix.get("tslgpu")?.length ?? 0) > 0) {
  const c = pix.get("tslgpu");
  if (c) {
    const dAC = diff(oracle, c);
    // if the whole frame differs, suspect the readback orientation first:
    // a WebGPU canvas bitmap may already arrive in the GL read order
    const flip = new Uint8Array(c.length);
    for (let y = 0; y < H; y += 1) {
      flip.set(
        c.subarray((H - 1 - y) * W * 4, (H - 1 - y) * W * 4 + W * 4),
        y * W * 4
      );
    }
    const dACf = diff(oracle, flip);
    console.log(
      `glsl vs tslgpu (native WebGPU):   ${dAC.n}/${total} px differ, max delta ${dAC.max} (flipped: ${dACf.n}, max ${dACf.max})`
    );
    for (const e of errs.get("tslgpu") ?? []) {
      console.log("   tslgpu console:", e.slice(0, 24_000));
    }
  }
} else {
  console.log(`glsl vs tslgpu: skipped (${meta.get("tslgpu") ?? "no pixels"})`);
}
console.log(
  dAB.n === 0
    ? "VERDICT: byte-identical on the same GPU — the three hard chunks are fully expressible in TSL; @psx/tsl is a backend (the WebGPU line above sizes the cross-API delta)"
    : `VERDICT: ${dAB.n} px off against the oracle on the same GPU (max delta ${dAB.max}) — the port carries semantic drift to triage before @psx/tsl is a backend`
);
// the collector Bun.serve() holds the event loop: exit explicitly (golden
// harness law), or a piped run never flushes its verdicts
process.exit(0);
