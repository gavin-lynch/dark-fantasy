// Level bake — roadmap item 3's export step: the builder as a compiler.
// A page runs the game's actual buildLevel (so what gets filed is exactly
// what the code builds), then writes three artefacts to assets/level/:
//
//   level.glb     the static layer's six meshes (level, foliage, decals,
//                 water, tower in/out) through three.js' own GLTFExporter.
//                 Materials are deduped by identity (the code shares
//                 levelMat across three meshes; the file must too, or the
//                 finale's colour tweens diverge), carry their MatOpts in
//                 material extras (the adapter leaves them in
//                 userData.psx), embed the atlas as their base-colour
//                 texture (so Blender opens the file textured; the runtime
//                 loader ignores the embedded copy and binds the served
//                 PNG), and ride the documented attribute slots
//                 (tile -> TEXCOORD_1 offset + TEXCOORD_2 size, fade ->
//                 TEXCOORD_3 padded, the prelit bake in COLOR_0 — every
//                 TEXCOORD a VEC2, the shape Blender's importer assumes).
//   level.json    the world's data half: collision primitives, rooms with
//                 their doors, lights, the height grid's parameters, spawn,
//                 the named regions — and the content graph (fires, props,
//                 trees, chimneys, signs, gem spots: roadmap 3c's export
//                 half) — hand-rolled JSON, because this is game semantics,
//                 not graphics interchange.
//   heights.bin   W.heights, the Float32Array the analytic terrain bakes
//                 into a grid: the ground as data.
//
// The game boots the static layer from these files when they are served
// (src/game/level-compiled.ts); golden pair six demands the loaded level
// renders byte-identical to the code-built one. Run with `bun run
// bake:level`; everything is deterministic, so re-running is a no-op diff.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { RUNNER_FLAGS } from "./chrome-flags.ts";

const CHROME =
  process.env.CHROME ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const repo = join(import.meta.dir, "..");
const bake = join(import.meta.dir, ".bake");
const out = join(repo, "game", "assets", "level");
const PORT = 8189;
const COLLECT = 9339;
const base = `http://localhost:${PORT}/tools/.bake`;

mkdirSync(bake, { recursive: true });
mkdirSync(out, { recursive: true });

writeFileSync(
  join(bake, "page-levexport.ts"),
  `
window.addEventListener("error", (e) => {
  fetch("http://localhost:${COLLECT}/err", {
    method: "POST",
    body: e.message + " @ " + e.filename + ":" + e.lineno,
  });
});
import * as THREE from "three";
import { GLTFExporter } from "https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/exporters/GLTFExporter.js";
import { buildLevel } from "/game/level.ts";
import { HOLLOWMERE } from "/game/level-spec.ts";

const scene = new THREE.Scene();
// "never": the export must file what the CODE builds, never re-export a
// previous bake's loaded meshes (the files already exist at this point)
const level = await buildLevel(scene, HOLLOWMERE, "never");

// the static layer, packed: shared materials by identity, authored
// attributes renamed to documented glTF slots
const pack = new THREE.Scene();
const mats = new Map();
for (const [name, mesh] of Object.entries(level.meshes)) {
  const g = mesh.geometry.clone();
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
  let m = mats.get(mesh.material);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      name: "psx_" + mats.size,
      side: mesh.material.side,
      userData: { psx: mesh.material.userData.psx },
    });
    mats.set(mesh.material, m);
  }
  const out = new THREE.Mesh(g, m);
  out.name = name;
  out.userData.renderOrder = mesh.renderOrder;
  out.matrixAutoUpdate = false;
  out.matrix.copy(mesh.matrix);
  pack.add(out);
}
// Self-contained for DCC eyes: the atlas rides embedded in the glb (the
// exporter PNG-encodes it losslessly), so Blender opens the valley
// textured. The runtime never reads that copy — loadCompiledMeshes
// rebuilds materials from the extras' psx opts and rebinds the served
// PNG, so the game keeps its single texture source.
for (const m of mats.values()) {
  m.map = level.atlas;
}
const glb = await new GLTFExporter().parseAsync(pack, { binary: true });

const W = level.world;
const state = {
  sun: W.sunDir,
  waterY: W.waterY,
  cell: W.cell,
  n: W.n,
  originX: W.originX,
  originZ: W.originZ,
  boxes: W.boxes,
  casters: W.casters,
  cylinders: W.cylinders,
  spheres: W.spheres,
  orientedBoxes: W.orientedBoxes,
  rooms: W.rooms,
  lights: W.lights,
  spawn: HOLLOWMERE.spawn,
  spawnYaw: HOLLOWMERE.spawnYaw,
  regions: level.regions,
  // roadmap 3c, export half: the level's CONTENT — the pure-data output of
  // the build passes. Fires, props, trees, chimneys, sign pivots and gem
  // spots are placements, not geometry: the boot half will build them from
  // here and stand the content builders down (the live mechanisms — the
  // orrery, the vane, the bell — stay code's, like the boat and the sails;
  // and no builder that MUTATES W may re-run, since the fields above
  // already carry its collision, rooms, doors and lights).
  content: {
    fires: level.fires,
    props: level.props,
    trees: level.trees,
    chimneys: level.chimneys,
    signs: level.signs,
    gemSpots: level.gemSpots.map((v) => v.toArray()),
    hub: level.sails.position.toArray(),
    bell: level.bell.toArray(),
    npcSpots: Object.fromEntries(
      Object.entries(level.npcSpots).map(([k, v]) => [
        k,
        { pos: v.pos.toArray(), yaw: v.yaw },
      ])
    ),
  },
};

const post = (name, body) =>
  fetch("http://localhost:${COLLECT}/blob?name=" + name, {
    method: "POST",
    body,
  });
await post("glb", new Uint8Array(glb));
await post("json", JSON.stringify(state));
await post("heights", new Uint8Array(W.heights.buffer));
`
);
writeFileSync(
  join(bake, "page-levexport.html"),
  `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>bake level</title>
    <script type="importmap">
      {
        "imports": {
          "@df/engine/": "/engine/",
        "lopoly": "/render/lopoly/src/index.ts",
          "three": "https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js",
          "three/webgpu": "https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.webgpu.js",
          "three/tsl": "https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.tsl.js",
          "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/"
        }
      }
    </script>
  </head>
  <body>
    <script type="module" src="./page-levexport.ts"></script>
  </body>
</html>
`
);

// ---------- collector: the page POSTs the artefacts here ----------
const blobs = new Map<string, Uint8Array>();
const pageErrs: string[] = [];
const cors = { "access-control-allow-origin": "*" };
Bun.serve({
  port: COLLECT,
  async fetch(req) {
    const url = new URL(req.url);
    if (req.method === "POST" && url.pathname === "/blob") {
      blobs.set(
        url.searchParams.get("name") ?? "?",
        new Uint8Array(await req.arrayBuffer())
      );
      return new Response("ok", { headers: cors });
    }
    if (req.method === "POST" && url.pathname === "/err") {
      pageErrs.push(await req.text());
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
      fetch(`${base}/page-levexport.html`)
        .then((r) => r.ok)
        .catch(() => false),
    150
  ))
) {
  console.log("bake-level: serve.ts did not come up");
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
    `${base}/page-levexport.html`,
  ],
  { stdio: ["ignore", "ignore", "pipe"] }
);
// drain stderr from the start: Chrome's display/crashpad spam fills an
// unread OS pipe (64 KB), and a Chrome blocked on logging can wedge the
// page mid-build — no POST, no error (see tools/bake-textures.ts)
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
// no virtual-time-budget: the build is synchronous CPU work, and the
// budget's clock would expire long before the artefacts land
const got = await waitUntil(
  () => blobs.has("glb") && blobs.has("json") && blobs.has("heights"),
  1200
);
chrome.kill("SIGKILL");
// reaped before exit: the determinism double-run would otherwise race the
// dying Chrome's hold on the profile's singleton socket
await chrome.exited;
serve.kill("SIGKILL");
if (!got) {
  console.log("bake-level: the export page produced no artefacts");
  for (const e of pageErrs) {
    console.log("   page:", e.slice(0, 300));
  }
  const noise = tail
    .join("")
    .split(/\r?\n/)
    .filter((l) => l.includes("CONSOLE") || l.includes("ERROR"))
    .slice(-8)
    .join("\n");
  if (noise) {
    console.log(noise);
  }
  process.exit(1);
}
writeFileSync(join(out, "level.glb"), blobs.get("glb") as Uint8Array);
writeFileSync(join(out, "level.json"), blobs.get("json") as Uint8Array);
writeFileSync(join(out, "heights.bin"), blobs.get("heights") as Uint8Array);
console.log(
  `bake-level: assets/level/ — level.glb ${blobs.get("glb")?.length} B, level.json ${blobs.get("json")?.length} B, heights.bin ${blobs.get("heights")?.length} B`
);
process.exit(0);
