// glb bake — roadmap item 2's authored asset: export the pair-five scene
// (render/test/golden/glb-scene.ts) through three.js' own GLTFExporter and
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
// should leave git clean. Golden pair five (render/test/golden) is the
// pixel proof that loading it back recovers the code-built picture.
import { mkdirSync, writeFileSync } from "node:fs";
import { PORTS } from "@df/harness/ports.ts";
import { join } from "node:path";
import { bakePage } from "@df/harness/bake.ts";
import { startCollector } from "@df/harness/collector.ts";
import { modulePage } from "@df/harness/importmap.ts";

const repo = join(import.meta.dir, "..");
const bake = join(import.meta.dir, ".bake");
const out = join(repo, "packages", "render", "test", "golden", "assets");
const PORT = PORTS.bakeGltf;
const COLLECT = 9338;
const base = `http://localhost:${PORT}/tools/.bake`;

mkdirSync(bake, { recursive: true });
mkdirSync(out, { recursive: true });

writeFileSync(
  join(bake, "page-glbexport.ts"),
  `
import * as THREE from "three";
import { GLTFExporter } from "/node_modules/three/examples/jsm/exporters/GLTFExporter.js";
import { authored, pageTex } from "/packages/render/test/golden/glb-scene.ts";
import { toAuthoredSlots } from "/packages/render/src/material/psx.ts";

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
  toAuthoredSlots(g);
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
  modulePage("bake glb", "./page-glbexport.ts")
);

// ---------- collector: the page POSTs the glb bytes here ----------
// assigned from a request handler, so keep the declared type wide
let glb = null as Uint8Array | null;
startCollector(COLLECT, {
  "/glb": async (req) => {
    glb = new Uint8Array(await req.arrayBuffer());
  },
});

// ---------- the server and the page ----------
await bakePage({
  repo,
  port: PORT,
  url: `${base}/page-glbexport.html`,
  label: "bake-gltf",
  run: {
    // the export is synchronous CPU work: the virtual-time clock is safe
    // here (the decode-race law in @df/harness/chrome.ts has nothing to
    // race) and it bounds a wedged exporter
    budget: 10_000,
    profile: join(bake, "chrome-profile"),
    done: () => glb !== null,
    tries: 600,
  },
  fail: "the export page produced no glb",
});
const bytes = glb as Uint8Array; // bakePage returned: the page delivered
writeFileSync(join(out, "glbpair.glb"), bytes);
console.log(
  `bake-gltf: glbpair.glb written (${bytes.length} bytes) to packages/render/test/golden/assets/`
);
process.exit(0); // the collector would otherwise hold the loop open forever
