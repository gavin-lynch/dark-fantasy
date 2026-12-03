// DCC-safety check for the authored glbs: every TEXCOORD accessor must be
// a VEC2. Blender's io_scene_gltf2 assumes exactly that and dies on vec4
// (concatenates uv rows of 2 against rows of 4), and a glb the DCC
// toolchain cannot open is not an interchange format. Run with
// `bun tools/check-glb.ts` (part of verify).
import { readFileSync } from "node:fs";
import { join } from "node:path";

const repo = join(import.meta.dir, "..");
const files = [
  join(repo, "lopoly", "test", "golden", "assets", "glbpair.glb"),
  join(repo, "assets", "level", "level.glb"),
];

interface GlbJson {
  accessors?: { type: string }[];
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
  const j = gltfJson(path);
  const rel = path.slice(repo.length + 1);
  for (const mesh of j.meshes ?? []) {
    for (const prim of mesh.primitives) {
      for (const [sem, accIdx] of Object.entries(prim.attributes)) {
        if (!sem.startsWith("TEXCOORD_")) {
          continue;
        }
        const type = j.accessors?.[accIdx]?.type;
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
  console.log(`${rel}: checked`);
}
if (bad > 0) {
  console.log(`${bad} non-VEC2 TEXCOORD accessor(s)`);
  process.exit(1);
}
console.log("check-glb: every TEXCOORD is a VEC2 — DCC-safe");
