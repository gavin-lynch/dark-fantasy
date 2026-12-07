// DCC-safety checks for the authored glbs, run by `bun tools/check-glb.ts`
// (part of verify):
//   1. every TEXCOORD accessor is a VEC2 — Blender's io_scene_gltf2
//      assumes exactly that and dies on vec4 (concatenates uv rows of 2
//      against rows of 4), and a glb the DCC toolchain cannot open is not
//      an interchange format;
//   2. every material embeds a base-colour texture — the files must open
//      in Blender looking like the game, not flat grey (the runtime
//      ignores the embedded copy and binds the served atlas PNG).
import { readFileSync } from "node:fs";
import { join } from "node:path";

const repo = join(import.meta.dir, "..");
const files = [
  join(repo, "packages", "render", "test", "golden", "assets", "glbpair.glb"),
  join(repo, "apps", "dark-fantasy", "assets", "level", "level.glb"),
];

interface GlbJson {
  accessors?: { type: string }[];
  images?: unknown[];
  materials?: {
    pbrMetallicRoughness?: { baseColorTexture?: unknown };
  }[];
  meshes?: { primitives: { attributes: Record<string, number> }[] }[];
}

function gltfJson(path: string): GlbJson {
  const buf = readFileSync(path);
  if (
    !(buf[0] === 0x67 && buf[1] === 0x6c && buf[2] === 0x54 && buf[3] === 0x46)
  ) {
    throw new Error(`${path}: not a glb (no glTF magic)`);
  }
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const len = view.getUint32(12, true); // JSON chunk length
  return JSON.parse(buf.subarray(20, 20 + len).toString("utf8"));
}

let bad = 0;
for (const path of files) {
  const gltf = gltfJson(path);
  const rel = path.slice(repo.length + 1);
  for (const mesh of gltf.meshes ?? []) {
    for (const prim of mesh.primitives) {
      for (const [sem, accIdx] of Object.entries(prim.attributes)) {
        if (!sem.startsWith("TEXCOORD_")) {
          continue;
        }
        const type = gltf.accessors?.[accIdx]?.type;
        if (type !== "VEC2") {
          // missing counts too: a TEXCOORD we cannot read is not a TEXCOORD
          console.log(
            `${rel}: ${sem} is ${type ?? "unreadable"} — Blender will choke`
          );
          bad += 1;
        }
      }
    }
  }
  const imgs = (gltf.images ?? []).length;
  const mats = gltf.materials ?? [];
  const tex = mats.filter(
    (material) => material.pbrMetallicRoughness?.baseColorTexture !== undefined
  ).length;
  if (imgs === 0) {
    console.log(`${rel}: no embedded image — Blender will open it flat`);
    bad += 1;
  }
  if (tex < mats.length) {
    console.log(
      `${rel}: ${mats.length - tex} of ${mats.length} materials untextured`
    );
    bad += 1;
  }
  console.log(`${rel}: checked — ${imgs} embedded image(s), ${tex} textured`);
}
if (bad > 0) {
  console.log(`${bad} DCC-safety violation(s)`);
  process.exit(1);
}
console.log("check-glb: VEC2 TEXCOORDs, atlas embedded — DCC-safe");
