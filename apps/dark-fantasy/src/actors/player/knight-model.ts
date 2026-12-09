import { PAGE_A } from "./knight-atlas.ts";
import { box, regionUV } from "./knight-kit.ts";
import { trisGeometry } from "@df/render/mesh/tris.ts";
import { emptyHeroMesh, heroTri } from "@df/runtime/hero/mesh.ts";
import { buildBody } from "./knight-body.ts";
import { buildCrest, buildEyes, buildHelm, helmFrame } from "./knight-helm.ts";

// ---------- the model (rest pose, feet at 0, facing +z; x > 0 is his left). About 1.82 m to the helm top.
export function buildModel() {
  const body = emptyHeroMesh(),
    head = emptyHeroMesh(),
    glow = emptyHeroMesh(),
    hilt = emptyHeroMesh();
  buildBody(body, hilt);
  const frame = helmFrame();
  buildHelm(head, frame);
  buildCrest(head, frame);
  buildEyes(glow, frame);
  return { body, head, glow, hilt };
}
// the longsword in his hand, in the right wrist's own frame: the grip through the fist, the blade straight ahead
// of it (when the wrist turns down, in line with the arm), a gold cross-guard and pommel, a point
export const SWORD = { base: [0, -0.075, 0.2], tip: [0, -0.075, 1.24] };
export function swordGeometry() {
  const mesh = emptyHeroMesh(),
    y = -0.075;
  box(mesh, [0, y, 0.0], [0.022, 0.022, 0.09], [0, 0, 0], PAGE_A.grip, 0);
  box(mesh, [0, y, 0.11], [0.15, 0.021, 0.026], [0, 0, 0], PAGE_A.gold, 0);
  box(mesh, [0, y, -0.12], [0.034, 0.034, 0.034], [0, 0, 0], PAGE_A.gold, 0);
  box(mesh, [0, y, 0.6], [0.042, 0.009, 0.46], [0, 0, 0], PAGE_A.blade, 0);
  const tip = [0, y, 1.24],
    taper = [
      [-0.042, y - 0.009, 1.06],
      [0.042, y - 0.009, 1.06],
      [0.042, y + 0.009, 1.06],
      [-0.042, y + 0.009, 1.06],
    ];
  for (let i = 0; i < 4; i += 1) {
    heroTri(
      mesh,
      taper[i],
      taper[(i + 1) % 4],
      tip,
      regionUV(PAGE_A.blade, 0.1, i % 2),
      regionUV(PAGE_A.blade, 0.9, (i + 1) % 2),
      regionUV(PAGE_A.blade, 0.5, 0.5),
      0,
      0,
      0,
      [0, y, 1.1]
    );
  }
  return trisGeometry(mesh.p, mesh.uv);
}
