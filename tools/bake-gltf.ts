// glb bake — roadmap item 2's authored asset: export the pair-five scene
// (lopoly/test/golden/glb-scene.ts) through three.js' own GLTFExporter and
// file it as the golden harness's subject asset. The exporter runs in the
// browser (it needs the canvas/URL machinery), so this is the same
// headless-Chrome dance as the texture bake: a page builds the scene with
// the flags in the MATERIAL names and the authored attributes renamed to
// documented glTF semantics (tile -> TEXCOORD_1 offset + TEXCOORD_2 size,
// fade -> TEXCOORD_3 padded — every TEXCOORD a VEC2, the shape Blender's
// importer assumes; applyToGLTF stitches the window back into one vec4),
// exports it binary, and POSTs the bytes here to be written. The checker
// page's canvas is embedded (PNG, lossless) so the file opens textured in
// any DCC tool; the golden oracle binds the very same pixels, so pair five
// round-trips base-colour textures too — the loader's map wins in
// applyToGLTF and must match the oracle's exactly.
//
// Run with `bun run bake:gltf`. The file is deterministic: re-running
// should leave git clean. Golden pair five (lopoly/test/golden) is the
// pixel proof that loading it back recovers the code-built picture.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { RUNNER_FLAGS } from "./chrome-flags.ts";

const CHROME =
  process.env.CHROME ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const repo = join(import.meta.dir, "..");
const bake = join(import.meta.dir, ".bake");
const out = join(repo, "render", "lopoly", "test", "golden", "assets");
const PORT = 8188;
const COLLECT = 9338;
const base = `http://localhost:${PORT}/tools/.bake`;

mkdirSync(bake, { recursive: true });
mkdirSync(out, { recursive: true });

writeFileSync(
  join(bake, "page-glbexport.ts"),
  `
import * as THREE from "three";
import { GLTFExporter } from "https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/exporters/GLTFExporter.js";
import { authored, pageTex } from "/render/lopoly/test/golden/glb-scene.ts";

// the checker page, embedded in the glb (PNG, lossless) so the file opens
// textured anywhere; the golden oracle binds the very same canvas, so the
// file's map — which applyToGLTF lets win over the passed one — must
// recover those pixels exactly
const tex = pageTex();
const scene = new THREE.Scene();
for (const a of authored()) {
  const g = a.geometry;
  // authored slots -> documented glTF semantics, all VEC2 (Blender-safe;
  // applyToGLTF renames back)
  const t = g.getAttribute("tile");
  if (t) {
    const n = t.count;
    const o2 = new Float32Array(n * 2);
    const s2 = new Float32Array(n * 2);
    for (let i = 0; i < n; i += 1) {
      o2[i * 2] = t.getX(i);
      o2[i * 2 + 1] = t.getY(i);
      s2[i * 2] = t.getZ(i);
      s2[i * 2 + 1] = t.getW(i);
    }
    g.setAttribute("uv1", new THREE.BufferAttribute(o2, 2));
    g.setAttribute("uv2", new THREE.BufferAttribute(s2, 2));
    g.deleteAttribute("tile");
  }
  const f = g.getAttribute("fade");
  if (f) {
    const two = new Float32Array(f.count * 2);
    for (let i = 0; i < f.count; i += 1) {
      two[i * 2] = f.getX(i);
    }
    g.setAttribute("uv3", new THREE.BufferAttribute(two, 2));
    g.deleteAttribute("fade");
  }
  const toks = new Set(a.name.split("_"));
  const m = new THREE.Mesh(
    g,
    new THREE.MeshStandardMaterial({
      name: a.name,
      map: tex,
      side: toks.has("cutout") ? THREE.DoubleSide : THREE.FrontSide,
    })
  );
  m.position.set(...a.position);
  if (a.rotation) {
    m.rotation.set(...a.rotation);
  }
  scene.add(m);
}

const glb = await new GLTFExporter().parseAsync(scene, { binary: true });
fetch("http://localhost:${COLLECT}/glb", {
  method: "POST",
  body: new Uint8Array(glb),
});
`
);
writeFileSync(
  join(bake, "page-glbexport.html"),
  `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>bake glb</title>
    <script type="importmap">
      {
        "imports": {
          "@df/engine/": "/engine/",
        "lopoly": "/render/lopoly/src/index.ts",
          "three": "https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js",
          "three/webgpu": "https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.webgpu.js",
          "three/tsl": "https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.tsl.js"
        }
      }
    </script>
  </head>
  <body>
    <script type="module" src="./page-glbexport.ts"></script>
  </body>
</html>
`
);

// ---------- collector: the page POSTs the glb bytes here ----------
let glb: Uint8Array | null = null;
const cors = { "access-control-allow-origin": "*" };
Bun.serve({
  port: COLLECT,
  async fetch(req) {
    if (req.method === "POST" && new URL(req.url).pathname === "/glb") {
      glb = new Uint8Array(await req.arrayBuffer());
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

// ---------- static server for the page ----------
const serve = Bun.spawn(["bun", "serve.ts", String(PORT)], {
  cwd: repo,
  stdio: ["ignore", "ignore", "ignore"],
});
if (
  !(await waitUntil(
    () =>
      fetch(`${base}/page-glbexport.html`)
        .then((r) => r.ok)
        .catch(() => false),
    150
  ))
) {
  console.log("bake-gltf: serve.ts did not come up");
  serve.kill("SIGKILL");
  process.exit(1);
}

const chrome = Bun.spawn(
  [
    CHROME,
    "--headless=new",
    "--mute-audio",
    "--autoplay-policy=user-gesture-required",
    "--disable-gpu-sandbox",
    ...RUNNER_FLAGS,
    `--user-data-dir=${join(bake, "chrome-profile")}`,
    "--window-size=640,480",
    "--virtual-time-budget=10000",
    `${base}/page-glbexport.html`,
  ],
  { stdio: ["ignore", "ignore", "pipe"] }
);
// drain stderr from the start: Chrome's display/crashpad spam fills an
// unread OS pipe (64 KB), and a Chrome blocked on logging can wedge the
// page mid-run — no POST, no error (see tools/bake-textures.ts)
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
  .catch(() => undefined); // the stream ends when Chrome dies
const got = await waitUntil(() => glb !== null, 600);
chrome.kill("SIGKILL");
// reaped before exit: a still-dying Chrome holds the profile's singleton
// socket, and the next bake run (the determinism check) would race it
await chrome.exited;
serve.kill("SIGKILL");
if (!(got && glb)) {
  console.log("bake-gltf: the export page produced no glb");
  const noise = tail
    .join("")
    .split(/\r?\n/)
    .filter((l) => l.includes("CONSOLE") || l.includes("ERROR"))
    .slice(-6)
    .join("\n");
  if (noise) {
    console.log(noise);
  }
  process.exit(1);
}
writeFileSync(join(out, "glbpair.glb"), glb);
console.log(
  `bake-gltf: glbpair.glb written (${glb.length} bytes) to render/lopoly/test/golden/assets/`
);
process.exit(0); // the collector would otherwise hold the loop open forever
