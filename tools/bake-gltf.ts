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
import { runPage } from "@df/harness/chrome.ts";
import { startCollector } from "@df/harness/collector.ts";
import { startRepoServer } from "@df/harness/serve.ts";

const repo = join(import.meta.dir, "..");
const bake = join(import.meta.dir, ".bake");
const out = join(repo, "packages", "lopoly", "test", "golden", "assets");
const PORT = 8188;
const COLLECT = 9338;
const base = `http://localhost:${PORT}/tools/.bake`;

mkdirSync(bake, { recursive: true });
mkdirSync(out, { recursive: true });

writeFileSync(
  join(bake, "page-glbexport.ts"),
  `
import * as THREE from "three";
import { GLTFExporter } from "/node_modules/three/examples/jsm/exporters/GLTFExporter.js";
import { authored, pageTex } from "/packages/lopoly/test/golden/glb-scene.ts";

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
          "@df/core/": "/packages/core/src/",
          "@df/engine/": "/packages/engine/src/",
        "lopoly": "/packages/lopoly/src/index.ts",
          "three": "/node_modules/three/build/three.module.js",
          "three/webgpu": "/node_modules/three/build/three.webgpu.js",
          "three/tsl": "/node_modules/three/build/three.tsl.js"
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
// assigned from a request handler, so keep the declared type wide
let glb = null as Uint8Array | null;
startCollector(COLLECT, {
  "/glb": async (req) => {
    glb = new Uint8Array(await req.arrayBuffer());
  },
});

// ---------- static server for the page ----------
const serve = await startRepoServer({
  repo,
  port: PORT,
  check: `${base}/page-glbexport.html`,
  tries: 150,
  label: "bake-gltf",
});

const { got, tail } = await runPage({
  // the export is synchronous CPU work: the virtual-time clock is safe
  // here (the decode-race law in @df/harness/chrome.ts has nothing to
  // race) and it bounds a wedged exporter
  budget: 10_000,
  url: `${base}/page-glbexport.html`,
  profile: join(bake, "chrome-profile"),
  done: () => glb !== null,
  tries: 600,
});
serve.kill("SIGKILL");
if (!(got && glb)) {
  console.log("bake-gltf: the export page produced no glb");
  const noise = tail
    .join("")
    .split(/\r?\n/)
    .filter((line) => line.includes("CONSOLE") || line.includes("ERROR"))
    .slice(-6)
    .join("\n");
  if (noise) {
    console.log(noise);
  }
  process.exit(1);
}
writeFileSync(join(out, "glbpair.glb"), glb);
console.log(
  `bake-gltf: glbpair.glb written (${glb.length} bytes) to packages/lopoly/test/golden/assets/`
);
process.exit(0); // the collector would otherwise hold the loop open forever
