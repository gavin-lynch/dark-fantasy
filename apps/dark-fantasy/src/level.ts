// Hollowmere and Blackspire Keep: the playing area. Built the way PS1 levels were: quads that each pick one tile
// of a shared texture page, light baked into the vertex colours (moon, night sky, shadows, lantern and fire
// light, a little ambient occlusion), and a collision world of boxes, cylinders and a height field.
import * as THREE from "three";
import { mat, rng } from "@df/engine/ps1.ts";
import type { MatMesh } from "@df/engine/ps1.ts";
import { loadWorld } from "@df/engine/load-world.ts";
import {
  loadCompiledMeshes,
  parseWorldState,
} from "@df/engine/load-compiled.ts";
import type { LevelContent } from "@df/engine/load-compiled.ts";
import { World } from "@df/engine/world.ts";
import type { WorldSpec } from "@df/engine/world-spec.ts";
import { makeSky, SKY_EL0, SKY_EL1 } from "./texture-painters.ts";
import { wizardTower } from "./tower.ts";
import { Builder } from "@df/engine/builder.ts";
import { SUN, LIGHT, DAWN_SUN } from "./lights.ts";
import { cart, mushrooms, netRack } from "./structures.ts";
import { CY, FLIGHTS, STAIR_TOP, buildTerrain } from "./terrain.ts";
import { gibbet, graveyard } from "./graveyard.ts";
import { grandStair } from "./stair.ts";
import { castle } from "./castle.ts";
import { HALL, keepHall } from "./hall.ts";
import { bridge } from "./bridge.ts";
import { bake } from "@df/engine/bake.ts";
import { enterable, furnishBakery, furnishCottage } from "./houses.ts";
import {
  CHIMNEYS,
  GLOW,
  addProp,
  allProps,
  barrel,
  bush,
  crate,
  decal,
  halfTurn,
  house,
  lamp,
  noticeRoof,
  resetProps,
  reeds,
  rbox,
  rock,
} from "./structures.ts";
import { add, mul, norm } from "@df/engine/v3.ts";
export {
  CHIMNEYS,
  GLOW,
  _deadTree,
  _pine,
  _tree,
  barrel,
  brazier,
  bush,
  crate,
  decal,
  doorLamp,
  gable,
  chimney,
  halfTurn,
  house,
  lamp,
  noticeRoof,
  reeds,
  rbox,
  rock,
  timbers,
  walls,
} from "./structures.ts";
export type { OpenSlot, PropDef, Hint } from "./structures.ts";

type Vec3 = number[];

// ---------- light ----------
// the light constants live in lights.ts; the collision world in world.ts
export { SUN, LIGHT, DAWN_SUN, DAWN } from "./lights.ts";
export const WATER_Y = 0;
// the four named places people stand, and the ghost's haunt — the record
// carries them concretely, so both build paths must shape them the same
interface NpcSpot {
  pos: THREE.Vector3;
  yaw: number;
}
interface NpcSpots {
  baker: NpcSpot;
  fisher: NpcSpot;
  digger: NpcSpot;
  warden: NpcSpot;
  ghost: NpcSpot;
}
// named places, for the cards that slide in as you arrive; the bake files
// these verbatim (level.json's regions) and the data boot reads them back
// through parseWorldState, so both paths share one list (roadmap 3c)
export const REGIONS = [
  { name: "HOLLOWMERE", x0: -13, x1: 11, z0: -16, z1: 7 },
  { name: "THE OLD GRAVEYARD", x0: -39.5, x1: -30, z0: -14.5, z1: -0.5 },
  {
    name: "THE GORGE BRIDGE",
    x0: -52,
    x1: -29,
    z0: -98.5,
    z1: -93.5,
    y0: CY - 1,
  },
  { name: "THE GRAND STAIR", x0: -8, x1: 8, z0: -54, z1: -25.5 },
  { name: "THE BLUFF ROAD", x0: -66, x1: -46, z0: -94, z1: -17 },
  { name: "THE BLACK GORGE", x0: -47, x1: -32, z0: -118, z1: -22 },
  { name: "BLACKSPIRE KEEP", x0: -21, x1: 21, z0: -105, z1: -69 },
  { name: "THE BLACK MERE", x0: -40, x1: 40, z0: 12.5, z1: 40 },
];
// the fellable trees' placements (std/trees.js builds each one live, so
// they are data, not geometry); the bushes are static emission and ride
// in the atlas layer's file instead
const TREE_SPOTS: [number, number, number][] = [
  [-12.8, 3.2, 1.0],
  [-20, -1.5, 1.1],
  [-24.5, 5, 1.0],
  [-21.8, -20.2, 1.0],
  [-22, 8, 0.9],
  [-18.5, -20.5, 0.9],
  [18, -19, 1.0],
  [29.5, -20, 1.1],
  [19.5, -1.0, 0.85],
  [-16.5, -4.5, 0.85],
  [-33.2, -12.6, 1.1],
  [-37.6, -1.9, 1.0],
  [-11.2, 15.2, 1.0],
  [-12.5, 12.4, 0.9],
  [7, 13.4, 0.9],
  [14.5, 12.2, 1.0],
  [21, 10.8, 0.9],
  [-22.5, 12.5, 1.0],
];
const PINE_SPOTS: [number, number, number][] = [
  [-36, 4, 1.2],
  [36, -20, 1.2],
  [38.5, -16, 1.1],
  [36, 2, 1.0],
  [32, -14, 0.9],
  [35, -40, 1.3],
  [32, -47, 1.2],
  [38, -30, 1.1],
  [36, -55, 1.2],
  [39, -68, 1.3],
  [-66, -52, 1.3],
  [-53, -54, 1.2],
  [-66, -64, 1.1],
  [-53, -70, 1.3],
  [-67, -78, 1.2],
  [-64, -96, 1.3],
  [-54, -100, 1.1],
  [-48, -14, 1.1],
  [-58, -16, 1.2],
  [-66, -24, 1.1],
  [-50, -12, 1.0],
  [-55, -34, 1.1],
  [-66, -40, 1.2],
  [24.5, -31, 1.0],
  [26, -40, 1.1],
  [24, -49, 1.2],
  [-25, -33, 1.1],
  [-26, -43, 1.2],
  [-24.5, -51, 1.0],
  [27, -58, 1.1],
];
const DEAD_SPOTS: [number, number, number][] = [
  [-33, -34.5, 1.1],
  [-40, -25, 1.0],
  [-41, -48, 1.2],
  [-37.5, -57, 1.1],
  [-43, -66, 1.2],
  [-52.5, -45.5, 0.9],
];
const BUSH_SPOTS: [number, number, number][] = [
  [-10.4, -16.2, 0.8],
  [-11.5, 5.2, 1.0],
  [-13.4, -8.2, 1.0],
  [16, -9, 1.0],
  [23, -5, 1.1],
  [-22, -4.5, 1.0],
  [33, -16.5, 1.0],
  [15.5, 3.5, 0.9],
  [-30, -3.5, 0.9],
];
export { STEP, World } from "@df/engine/world.ts";
export {
  CY,
  STAIR,
  FLIGHTS,
  STAIR_TOP,
  bedK,
  buildTerrain,
} from "./terrain.ts";
export { KEEP } from "./castle.ts";
export { bake } from "@df/engine/bake.ts";
export { HALL, keepHall } from "./hall.ts";
export type { CollBox, CollCyl, CollSphere } from "@df/engine/world.ts";

// ---------- small vector helpers: they live in v3.ts ----------

// ---------- geometry builder (class lives in builder.ts) ----------
export { Builder } from "@df/engine/builder.ts";

// a sign hung on a bracket beside a door
function hangSign(BDec, x, y, z, name, axis) {
  const w = 0.75,
    A = axis === "x" ? [x - 0.03, y, z - w / 2] : [x - w / 2, y, z + 0.03];
  const quad = (o) => {
    const Bq = axis === "x" ? add(A, [o, 0, w]) : add(A, [w, 0, o]);
    const A2 = axis === "x" ? add(A, [o, 0, 0]) : add(A, [0, 0, o]);
    BDec.patch(A2, Bq, add(Bq, [0, w, 0]), add(A2, [0, w, 0]), {
      tile: name,
      uv: "cell",
      nu: 1,
      nv: 1,
      want: axis === "x" ? [o > 0 ? 1 : -1, 0, 0] : [0, 0, o > 0 ? 1 : -1],
    });
  };
  quad(0.06);
  quad(-0.0);
}

// the rowing boat's hull, thwarts and mast (a moving mesh, lit by the GTE lights, not baked)
function boatGeometry() {
  const BB = new Builder();
  const stations = [
    [-2.5, 0.05, 0.95, 0.75],
    [-1.8, 0.6, 0.85, 0.15],
    [-0.6, 0.9, 0.8, -0.2],
    [0.6, 0.92, 0.8, -0.22],
    [1.8, 0.7, 0.82, 0.05],
    [2.6, 0.08, 1.0, 0.8],
  ];
  const sec = ([z, w, top, bot]: [number, number, number, number]) => [
    [-w, top, z] as Vec3,
    [-w * 0.92, (top + bot) / 2 + 0.1, z] as Vec3,
    [0, bot - 0.15, z] as Vec3,
    [w * 0.92, (top + bot) / 2 + 0.1, z] as Vec3,
    [w, top, z] as Vec3,
  ];
  const S = stations.map((st) => sec(st as [number, number, number, number]));
  for (let i = 0; i < S.length - 1; i += 1) {
    for (let j = 0; j < 4; j += 1) {
      const a = S[i][j],
        b = S[i][j + 1],
        c = S[i + 1][j + 1],
        d = S[i + 1][j];
      const out = norm([
        (a[0] + b[0]) / 2 || 0.001,
        j === 1 || j === 2 ? -0.6 : 0.1,
        0,
      ]);
      const v0 = j < 2 ? j / 2 : (4 - j) / 2,
        v1 = j < 2 ? (j + 1) / 2 : (3 - j) / 2;
      BB.tri(
        a,
        b,
        c,
        [i / 2, 1 - v0],
        [i / 2, 1 - v1],
        [(i + 1) / 2, 1 - v1],
        "hull",
        { want: out }
      );
      BB.tri(
        a,
        c,
        d,
        [i / 2, 1 - v0],
        [(i + 1) / 2, 1 - v1],
        [(i + 1) / 2, 1 - v0],
        "hull",
        { want: out }
      );
      BB.tri(a, c, b, [0, 0], [1, 1], [0, 1], "wood", {
        want: mul(out, -1),
        hint: { k: 0.8 },
      });
      BB.tri(a, d, c, [0, 0], [1, 0], [1, 1], "wood", {
        want: mul(out, -1),
        hint: { k: 0.8 },
      });
    }
  }
  BB.box(-0.75, 0.32, -1.6, 0.75, 0.4, 1.7, { tile: "planks" });
  for (const z of [-0.9, 0.9]) {
    BB.box(-0.8, 0.55, z - 0.18, 0.8, 0.62, z + 0.18, { tile: "planks" });
  }
  BB.prism(0, 1.4, 0.4, 2.6, 0.05, 0.04, 5, { tile: "wood" });
  return BB.geometry();
}

// ---------- the whole place ----------
export async function buildLevel(
  scene,
  spec: WorldSpec,
  compiled: "auto" | "never" = "auto"
) {
  const { world: W, atlas } = await loadWorld(spec);
  // roadmap 3b: the compiled level decides the builders BEFORE they run.
  // When the bake is served, the six static builders are made idle — the
  // whole build sequence below still runs for its side effects (collision,
  // rooms, doors, lights, fires, props, anchors) but emits no geometry; the
  // static layer comes from the file instead. Any miss (no bake, torn file,
  // 404) leaves `loaded` null and the builders paint exactly as they always
  // did, so the fallback is the same picture from the other source.
  const loaded =
    compiled === "never"
      ? null
      : await loadCompiledMeshes(atlas, spec.levelFiles);
  const files = loaded && Object.keys(loaded).length > 0 ? loaded : null;
  const idle = files !== null;
  // roadmap 3c B2: the content graph rides in level.json beside the
  // world. When it serves, the whole build sequence stands down and
  // dataBuild assembles the level from files — no builder that touches
  // W runs, because the parsed W already carries its collision, rooms,
  // doors and lights. The extra fetch happens only when the meshes
  // actually loaded, so a plain checkout pays nothing new.
  const state = files ? await parseWorldState(spec.levelFiles) : null;
  const dataBoot = !!(
    state?.content.fires &&
    state.content.props &&
    state.content.trees &&
    state.content.chimneys &&
    state.content.signs &&
    state.content.gemSpots &&
    state.content.hub &&
    state.content.bell &&
    state.content.npcSpots &&
    state.regions.length > 0
  );

  // the shared dynamic consumers: the live extras that sit ON the static
  // layer — flames, sails, the boat, the sky dome. Both paths call them;
  // they consume placements, never builder state.
  const makeFlames = (
    list: {
      p: number[];
      dir?: number[] | false | null;
      w?: number;
      h?: number;
    }[]
  ) => {
    // --- flames in the oven, the fireplace, the braziers and the torches: crossed cards of the fire tile, added on, scrolling up ---
    const fireMat = mat({
      map: atlas,
      tiled: true,
      mode: "unlit",
      blend: "add",
      scroll: [0, -0.8],
      side: THREE.DoubleSide,
      alphaTest: 0.5,
    });
    const fireMeshes = list.map((f) => {
      const FB = new Builder();
      FB.cards(0, 0, 0, f.w, f.h, "fire", {
        n: 2,
        a0: Math.atan2(f.dir[2], f.dir[0]) + Math.PI / 2,
        hint: {},
      });
      const m = new THREE.Mesh(FB.geometry(), fireMat);
      m.position.fromArray(f.p);
      m.renderOrder = 2;
      scene.add(m);
      return m;
    });
    return { fireMat, fireMeshes };
  };
  const makeSailsAndBoat = (hub: THREE.Vector3) => {
    // --- moving things: the mill's torn sails and the boat (lit by the GTE lights, not baked) ---
    const sails = new THREE.Group();
    sails.position.copy(hub);
    {
      const SB = new Builder();
      SB.box(-0.22, -0.22, -0.15, 0.22, 0.22, 0.3, { tile: "wood" });
      for (let k = 0; k < 4; k += 1) {
        const a = (k * Math.PI) / 2,
          d = [Math.cos(a), Math.sin(a), 0],
          s = [-Math.sin(a), Math.cos(a), 0];
        const P = (along, across) => add(mul(d, along), mul(s, across));
        SB.patch(P(0.3, -0.06), P(5.4, -0.06), P(5.4, 0.06), P(0.3, 0.06), {
          tile: "wood",
          nu: 2,
          nv: 1,
          uRep: 2,
          vRep: 0.1,
          want: [0, 0, 1],
        });
        SB.patch(P(1.0, 0.08), P(5.3, 0.08), P(5.3, 1.05), P(1.0, 1.05), {
          tile: "tatter",
          nu: 2,
          nv: 1,
          uRep: 1,
          vRep: 0.5,
          want: [0, 0, 1],
        });
      }
      const m = new THREE.Mesh(
        SB.geometry(),
        mat({ map: atlas, tiled: true, side: THREE.DoubleSide, amb: 0.45 })
      );
      sails.add(m);
    }
    scene.add(sails);

    const boatGeo = boatGeometry();
    return { sails, boatGeo };
  };
  const skyPart = () => {
    // --- sky dome: follows the camera, no fog, drawn first ---
    const skyTex = makeSky(SUN),
      dawnSky = makeSky(DAWN_SUN, true);
    const sky = new THREE.Mesh(
      skyDome(),
      mat({
        map: skyTex,
        mode: "unlit",
        fog: false,
        side: THREE.DoubleSide,
        depthWrite: false,
        alphaTest: -1,
      })
    );
    sky.renderOrder = -10;
    sky.frustumCulled = false;
    scene.add(sky);
    return { dawnSky, sky };
  };

  // the code path: the whole build sequence, exactly as it has always
  // run — the golden oracle's source, call order and all
  const codeBuild = () => {
    const B = new Builder(idle),
      BD = new Builder(idle),
      BW = new Builder(idle),
      BDec = new Builder(idle);
    const r = rng(2024);
    resetProps();
    CHIMNEYS.length = 0;

    buildTerrain(B, W);

    const villageHouses = () => {
      // --- the village round the square ---
      const fires: Array<{
        p: number[];
        dir?: number[] | false | null;
        w?: number;
        h?: number;
      }> = [];
      const cottage = enterable(B, W, {
        hi: 0,
        name: "TAM'S COTTAGE",
        roof: "roofRed",
        x0: -15,
        z0: -23,
        x1: -7,
        z1: -17,
        rise: 2.4,
        chimney: [-14.55, -20],
        amb: "#3e3846",
        yaw: 0.5,
        open: {
          s: [
            { at: 0.1, k: "window" },
            { at: 0.45, k: "door" },
            { at: 0.8, k: "window" },
          ],
          e: [{ at: 0.5, k: "window" }],
          n: [{ at: 0.2, k: "window" }],
        },
      });
      // the bakery stands on the south side of the square, facing it (it used to stand where the avenue to the Grand Stair is)
      const bakery = enterable(B, W, {
        hi: 1,
        name: "THE BAKERY",
        roof: "roof",
        x0: -9,
        z0: 7,
        x1: -1,
        z1: 14,
        wallH: 3.4,
        rise: 2.6,
        chimney: [-6.5, 13.1],
        amb: "#463a34",
        yaw: 0.4 + Math.PI,
        open: {
          n: [
            { at: 0.15, k: "window" },
            { at: 0.55, k: "door" },
            { at: 0.85, k: "window" },
          ],
          e: [
            { at: 0.3, k: "window" },
            { at: 0.7, k: "window" },
          ],
        },
      });
      const tavern = house(B, W, {
        roof: "roofPlum",
        x0: -19.5,
        z0: -12,
        x1: -14.5,
        z1: -6,
        ridge: "z",
        rise: 2.9,
        chimney: [-18.7, -9.5],
        open: {
          e: [
            { at: 0.25, k: "window" },
            { at: 0.75, k: "door" },
          ],
          s: [{ at: 0.3, k: "window" }],
          n: [{ at: 0.5, k: "window" }],
        },
      });
      house(B, W, {
        roof: "roofTeal",
        x0: 6.5,
        z0: -24,
        x1: 11.5,
        z1: -18.5,
        wallH: 3.4,
        rise: 3.0,
        chimney: [10.6, -21.2],
        open: {
          s: [
            { at: 0.15, k: "window" },
            { at: 0.55, k: "door" },
            { at: 0.9, k: "window" },
          ],
          w: [{ at: 0.5, k: "window" }],
        },
      });
      house(B, W, {
        roof: "roofRed",
        x0: -19.5,
        z0: 7,
        x1: -14,
        z1: 11.5,
        rise: 2.7,
        chimney: [-15.0, 9.2],
        open: {
          n: [
            { at: 0.3, k: "window" },
            { at: 0.7, k: "door" },
          ],
          e: [{ at: 0.5, k: "window" }],
          s: [{ at: 0.5, k: "window" }],
        },
      });
      house(B, W, {
        roof: "roofPlum",
        x0: 6.5,
        z0: 7,
        x1: 11,
        z1: 11.5,
        ridge: "z",
        rise: 2.7,
        chimney: [10.2, 9.2],
        open: {
          n: [{ at: 0.5, k: "door" }],
          w: [
            { at: 0.3, k: "window" },
            { at: 0.75, k: "window" },
          ],
        },
      });
      return { fires, cottage, bakery, tavern };
    };
    const { fires, cottage, bakery, tavern } = villageHouses();
    const villageSigns = () => {
      // signs hung on brackets beside the doors
      const sign = (x, y, z, name, axis) => hangSign(BDec, x, y, z, name, axis);
      B.box(-4.46, 4.25, 6.28, -4.38, 4.33, 6.95, { tile: "iron" });
      B.box(-4.84, 4.21, 6.32, -4.0, 4.25, 6.36, { tile: "iron" });
      const ty = tavern.y0 + 2.55;
      B.box(-15.3, ty + 0.04, -5.9, -15.22, ty + 0.12, -5.25, { tile: "iron" });
      B.box(-15.68, ty, -5.33, -14.84, ty + 0.04, -5.29, { tile: "iron" });
      const signs = [
        { pivot: [-4.42, 4.21, 6.34], tile: "signBread" },
        { pivot: [-15.26, ty, -5.31], tile: "signTankard" },
      ];

      furnishCottage(B, BDec, W, cottage, fires, allProps());
      {
        // the bakery's furniture, laid out for its old spot, turned to face the square from its new one
        const t = halfTurn(-2, -5),
          nF = fires.length,
          nP = allProps().length,
          nL = bakery.lights.length;
        furnishBakery(t.B(B), t.B(BDec), t.W(W), bakery, fires, allProps());
        for (const f of fires.slice(nF)) {
          f.p = t.P(f.p);
          f.dir = t.V(f.dir);
        }
        for (const q of allProps().slice(nP)) {
          q.x = t.X(q.x);
          q.z = t.Z(q.z);
          if (q.rot !== null) {
            q.rot += Math.PI;
          }
        }
        for (const l of bakery.lights.slice(nL)) {
          l.p = t.P(l.p);
        }
      }
      return { sign, signs };
    };
    const { sign, signs } = villageSigns();
    const granary = () => {
      // --- the old granary (flat roof, climb the crates) ---
      B.box(6.5, 0.4, -14, 10.5, 4.05, -9.5, {
        tiles: { side: "stone", top: "planks" },
        skip: ["bottom"],
      });
      W.box(6.5, 0.4, -14, 10.5, 4.05, -9.5);
      BDec.patch(
        [6.47, 1.0, -12.4],
        [6.47, 1.0, -11.15],
        [6.47, 3.0, -11.15],
        [6.47, 3.0, -12.4],
        { tile: "doorArch", uv: "cell", nu: 1, nv: 1, want: [-1, 0, 0] }
      );
      crate(B, W, 8.0, 1.0, -8.85, 1, { mass: 140 });
      crate(B, W, 8.0, 2.0, -8.85, 1, { mass: 140 });
      crate(B, W, 8.0, 1.0, -7.8, 1, { mass: 140 });
      crate(B, W, 9.6, 1.0, -8.9, 0.8);
      barrel(B, W, 5.7, 1.0, -9.0);
      barrel(B, W, 5.75, 1.0, -10.0);
      crate(B, W, 9.0, 4.05, -13.2, 0.8);
    };
    granary();
    const fountain = () => {
      // --- the fountain in the square ---
      const fx = 0,
        fz = -4;
      B.prism(fx, fz, 0.6, 1.55, 2.4, 2.4, 8, {
        tile: "stone",
        top: false,
        a0: Math.PI / 8,
      });
      B.prism(fx, fz, 1.55, 1.62, 2.5, 2.5, 8, {
        tile: "stone",
        top: false,
        a0: Math.PI / 8,
      });
      for (let k = 0; k < 8; k += 1) {
        const a = Math.PI / 8 + (k / 8) * Math.PI * 2,
          b = Math.PI / 8 + ((k + 1) / 8) * Math.PI * 2;
        const O = (t, rr) => [
          fx + Math.cos(t) * rr,
          1.62,
          fz + Math.sin(t) * rr,
        ];
        B.patch(O(a, 2.5), O(b, 2.5), O(b, 2.05), O(a, 2.05), {
          tile: "stone",
          nu: 1,
          nv: 1,
          uRep: 1,
          vRep: 0.25,
          want: [0, 1, 0],
        });
        const I0 = [fx + Math.cos(a) * 2.05, 1.62, fz + Math.sin(a) * 2.05],
          I1 = [fx + Math.cos(b) * 2.05, 1.62, fz + Math.sin(b) * 2.05];
        B.patch(add(I0, [0, -0.6, 0]), add(I1, [0, -0.6, 0]), I1, I0, {
          tile: "stone",
          nu: 1,
          nv: 1,
          uRep: 0.8,
          vRep: 0.3,
          want: [-Math.cos((a + b) / 2), 0, -Math.sin((a + b) / 2)],
        });
      }
      B.prism(fx, fz, 0.9, 1.18, 2.05, 2.05, 8, {
        tile: "stone",
        a0: Math.PI / 8,
        hint: { k: 0.8 },
      }); // the basin floor, well clear of the cobbles under it
      B.prism(fx, fz, 1.0, 2.35, 0.36, 0.3, 8, { tile: "stone", top: false });
      B.prism(fx, fz, 2.25, 2.55, 0.45, 0.95, 8, {
        tile: "stone",
        a0: Math.PI / 8,
      });
      B.prism(fx, fz, 2.55, 2.95, 0.16, 0.05, 6, { tile: "stone" });
      BW.prism(fx, fz, 1.36, 1.36, 2.05, 2.05, 8, {
        tile: "water",
        a0: Math.PI / 8,
        uRep: 2,
      });
      BW.prism(fx, fz, 2.5, 2.5, 0.88, 0.88, 8, {
        tile: "water",
        a0: Math.PI / 8,
        uRep: 1,
      });
      W.cyl(fx, fz, 2.5, 0.5, 1.62, { ri: 2.05, innerTop: 1.18 });
      W.cyl(fx, fz, 0.42, 0.5, 2.25);
      W.cyl(fx, fz, 0.95, 2.25, 2.55);
      W.casters.push({
        x0: fx - 0.7,
        y0: 2.25,
        z0: fz - 0.7,
        x1: fx + 0.7,
        y1: 2.55,
        z1: fz + 0.7,
      });
      return { fz };
    };
    const { fz } = fountain();
    const stall = () => {
      // --- the market stall ---
      const sx = -7,
        sz = -6.2;
      B.box(sx - 1.6, 1.0, sz - 0.4, sx + 1.6, 2.0, sz + 0.4, {
        tiles: { side: "planks", top: "wood" },
      });
      W.box(sx - 1.6, 1.0, sz - 0.4, sx + 1.6, 2.0, sz + 0.4);
      for (const [px, pz] of [
        [sx - 1.75, sz - 1.4],
        [sx + 1.75, sz - 1.4],
        [sx - 1.75, sz + 0.55],
        [sx + 1.75, sz + 0.55],
      ]) {
        B.prism(px, pz, 1.0, 3.25, 0.08, 0.08, 4, {
          tile: "wood",
          a0: Math.PI / 4,
        });
        W.cyl(px, pz, 0.12, 1.0, 3.3);
      }
      BD.patch(
        [sx - 2.0, 2.75, sz + 1.0],
        [sx + 2.0, 2.75, sz + 1.0],
        [sx + 2.0, 3.4, sz - 1.6],
        [sx - 2.0, 3.4, sz - 1.6],
        { tile: "awning", nu: 3, nv: 1, uRep: 2, vRep: 1, hint: { k: 1.05 } }
      );
      W.box(sx - 2.0, 2.7, sz - 1.6, sx + 2.0, 3.4, sz + 1.0, { solid: false });
      for (let i = 0; i < 5; i += 1) {
        addProp({
          kind: "loaf",
          x: sx - 1.12 + i * 0.55,
          y: 2.0,
          z: sz + 0.02,
        });
      }
      sign(sx - 0.37, 1.12, sz + 0.4, "signBread", "z");
      crate(B, W, sx + 2.6, 1.0, sz - 0.6, 0.8);
      crate(B, W, sx + 2.6, 1.8, sz - 0.6, 0.6);
      barrel(B, W, sx - 2.6, 1.0, sz - 0.9);
      // a candle lantern on the stall
      B.prism(sx + 1.2, sz, 2.0, 2.3, 0.1, 0.12, 4, {
        tile: "lamp",
        a0: Math.PI / 4,
        top: false,
        hint: { mode: 2, k: 1.3 },
      });
      W.lights.push({
        p: [sx + 1.2, 2.5, sz + 0.4],
        col: new THREE.Color("#ffb060"),
        k: 1.0,
        r: 5,
      });
      return { sx, sz };
    };
    const { sx, sz } = stall();
    const benches = () => {
      // --- benches and lanterns ---
      for (const [bx, bz] of [
        [3.6, 0.4],
        [-3.6, 0.4],
      ]) {
        B.box(bx - 1.0, 1.42, bz - 0.25, bx + 1.0, 1.52, bz + 0.25, {
          tile: "planks",
        });
        for (const lx of [-0.75, 0.75]) {
          B.box(
            bx + lx - 0.12,
            1.0,
            bz - 0.22,
            bx + lx + 0.12,
            1.42,
            bz + 0.22,
            {
              tile: "stone",
              skip: ["bottom", "top"],
            }
          );
        }
        W.box(bx - 1.0, 1.0, bz - 0.25, bx + 1.0, 1.52, bz + 0.25);
      }
      for (const [x, z] of [
        [-10.5, -15.6],
        [-10.5, 4.5],
        [5.0, 4.5],
        [0.2, 9.8],
        [3.6, 9.8],
        [-21.6, -18.3],
        [-24.6, -19.9],
        [-44, -16.6],
        [-57.6, -30.5],
        [-61.0, -41.0],
      ]) {
        lamp(B, W, x, z);
      }
      lamp(B, W, -2.9, 26.9, 1.15);
    };
    benches();
    const weeds = () => {
      // weed beds in front of the houses
      for (const [x0, x1, z0, z1] of [
        [-14.9, -13.75, -16.85, -16.1],
        [-9.6, -8.4, -16.85, -16.1],
        [-8.6, -7.4, 5.75, 6.5],
        [-2.6, -1.4, 5.75, 6.5],
      ]) {
        B.box(x0, 1.0, z0, x1, 1.35, z1, {
          tiles: { side: "stone", top: "flowers" },
          skip: ["bottom"],
        });
        W.box(x0, 1.0, z0, x1, 1.35, z1);
      }
    };
    weeds();
    const millStairs = () => {
      // --- the stairs up to the mill terrace ---
      const steps = 9,
        sx0 = 9.6,
        sx1 = 14.0,
        rise = 3.0 / steps,
        run = (sx1 - sx0) / steps;
      for (let i = 0; i < steps; i += 1) {
        const xa = sx0 + i * run,
          xb = xa + run,
          top = 1.0 + (i + 1) * rise;
        B.box(xa, 0.4, -5.7, xb, top, -2.3, {
          tile: "stone",
          skip: ["bottom", "e"],
        });
        W.box(xa, 0.4, -5.7, xb + (i === steps - 1 ? 0.5 : 0), top, -2.3);
        for (const [z0, z1] of [
          [-6.15, -5.7],
          [-2.3, -1.85],
        ]) {
          B.box(xa, 0.4, z0, xb, top + 0.55, z1, {
            tile: "stone",
            skip: ["bottom"],
          });
          W.box(xa, 0.4, z0, xb, top + 0.55, z1);
        }
      }
    };
    millStairs();
    const terrace = () => {
      // --- the terrace: the old mill with its torn sails, a fence, crates ---
      const mx = 25,
        mz = -13,
        mb = W.H(mx, mz) - 0.3;
      B.prism(mx, mz, mb, mb + 7.2, 2.6, 1.85, 8, {
        tile: (_k) => "stone",
        top: false,
        nv: 4,
        a0: Math.PI / 8,
      });
      {
        const a = Math.PI / 8 + (4 / 8) * Math.PI * 2,
          b = Math.PI / 8 + (3 / 8) * Math.PI * 2;
        const midA = (a + b) / 2,
          out = [Math.cos(midA), 0, Math.sin(midA)],
          side = [-out[2], 0, out[0]];
        const ap = (y) =>
          (2.6 - (0.75 * (y - mb)) / 7.2) * Math.cos(Math.PI / 8) + 0.03;
        const y0 = mb + 0.32,
          y1 = y0 + 2.2;
        const c0 = [mx + out[0] * ap(y0), y0, mz + out[2] * ap(y0)],
          c1 = [mx + out[0] * ap(y1), y1, mz + out[2] * ap(y1)];
        BDec.patch(
          add(c0, mul(side, 0.65)),
          add(c0, mul(side, -0.65)),
          add(c1, mul(side, -0.65)),
          add(c1, mul(side, 0.65)),
          { tile: "doorArch", uv: "cell", nu: 1, nv: 1, want: out }
        );
      }
      B.prism(mx, mz, mb + 7.2, mb + 7.45, 2.15, 2.15, 8, {
        tile: "wood",
        a0: Math.PI / 8,
        top: false,
      });
      B.prism(mx, mz, mb + 7.45, mb + 10.6, 2.3, 0.05, 8, {
        tile: "roofRed",
        a0: Math.PI / 8,
        uRep: 4,
        vRep: 1.5,
      });
      W.cyl(mx, mz, 2.55, mb, mb + 10);
      const hub = new THREE.Vector3(mx, mb + 7.0, mz + 2.35);
      B.box(mx - 0.3, mb + 6.7, mz + 1.6, mx + 0.3, mb + 7.3, mz + 2.3, {
        tile: "wood",
      });
      for (const [x0, z0, x1, z1] of [
        [14.6, -24, 14.75, -15.5],
        [14.6, -1.2, 14.75, 1.5],
      ]) {
        const n = Math.round((z1 - z0) / 1.6);
        for (let i = 0; i <= n; i += 1) {
          const z = z0 + ((z1 - z0) * i) / n,
            g = W.H(14.7, z);
          B.box(14.55, g - 0.2, z - 0.08, 14.8, g + 1.05, z + 0.08, {
            tile: "wood",
            skip: ["bottom"],
          });
        }
        for (const y of [0.45, 0.85]) {
          const g = W.H(14.7, (z0 + z1) / 2);
          B.box(x0, g + y, z0, x1, g + y + 0.1, z1, { tile: "wood" });
        }
        W.box(
          x0 - 0.05,
          W.H(14.7, z0) - 0.5,
          z0,
          x1 + 0.05,
          W.H(14.7, z0) + 1.0,
          z1
        );
      }
      crate(B, W, 21.5, W.H(21.5, -17.5), -17.5);
      crate(B, W, 22.6, W.H(22.6, -17.6), -17.6, 0.9);
      barrel(B, W, 21.6, W.H(21.6, -16.2), -16.2);
      // a bench at the terrace's edge, off the path to the bridge, looking out to the tower
      for (const [bx, bz] of [[26.0, 1.3]]) {
        const g = W.H(bx, bz);
        B.box(bx - 1, g + 0.42, bz - 0.25, bx + 1, g + 0.52, bz + 0.25, {
          tile: "planks",
        });
        for (const lx of [-0.75, 0.75]) {
          B.box(
            bx + lx - 0.1,
            g - 0.1,
            bz - 0.2,
            bx + lx + 0.1,
            g + 0.42,
            bz + 0.2,
            { tile: "wood", skip: ["bottom"] }
          );
        }
        W.box(bx - 1, g, bz - 0.25, bx + 1, g + 0.52, bz + 0.25);
      }
      return { hub };
    };
    const { hub } = terrace();
    const jetty = () => {
      // --- the jetty out into the mere ---
      const deck = 1.15;
      B.box(0.5, deck - 0.22, 10.2, 3.5, deck, 24.0, {
        tiles: { top: "planks", side: "wood", bottom: "wood" },
      });
      B.box(-3.5, deck - 0.22, 24.0, 7.5, deck, 27.6, {
        tiles: { top: "planks", side: "wood", bottom: "wood" },
      });
      W.box(0.5, deck - 0.22, 10.2, 3.5, deck, 24.0);
      W.box(-3.5, deck - 0.22, 24.0, 7.5, deck, 27.6);
      for (let z = 12; z <= 24; z += 3) {
        for (const x of [0.6, 3.4]) {
          B.prism(x, z, -3.5, deck + 0.25, 0.14, 0.14, 6, { tile: "wood" });
          W.cyl(x, z, 0.16, -3.5, deck + 0.25);
        }
      }
      for (const [x, z] of [
        [-3.4, 24.1],
        [-3.4, 27.5],
        [7.4, 24.1],
        [7.4, 27.5],
        [2, 27.5],
        [-0.8, 27.5],
        [4.8, 27.5],
      ]) {
        B.prism(x, z, -3.5, deck + 0.3, 0.16, 0.16, 6, { tile: "wood" });
        W.cyl(x, z, 0.18, -3.5, deck + 0.3);
      }
      for (const [x, z] of [
        [-2.6, 24.6],
        [6.6, 24.6],
      ]) {
        B.prism(x, z, deck, deck + 0.4, 0.16, 0.13, 6, { tile: "iron" });
        B.prism(x, z, deck + 0.4, deck + 0.48, 0.2, 0.2, 6, { tile: "iron" });
        W.cyl(x, z, 0.2, deck, deck + 0.48);
      }
      crate(B, W, 4.3, deck, 25.0, 0.9);
      crate(B, W, 5.25, deck, 25.05, 0.9);
      crate(B, W, 4.75, deck + 0.9, 25.0, 0.8);
      barrel(B, W, 3.2, deck, 25.0);
      barrel(B, W, 1.2, deck, 22.8);
      {
        const g = W.H(-0.4, 10.6);
        B.prism(-0.4, 10.6, g - 0.3, g + 2.5, 0.08, 0.07, 5, { tile: "wood" });
        W.cyl(-0.4, 10.6, 0.12, g - 0.3, g + 2.5);
        B.box(-0.45, g + 2.3, 10.56, 0.5, g + 2.38, 10.64, { tile: "wood" });
        signs.push({ pivot: [0.1, g + 2.3, 10.6], tile: "signFish" });
      }
      return { deck };
    };
    const { deck } = jetty();
    const drowned = () => {
      // --- the drowned stones out in the mere, and boulders ---
      const pillars = [
        [-8.5, 17.8, 1.0],
        [-11.7, 20.4, 1.6],
        [-15.2, 22.4, 2.2],
        [-18.8, 23.6, 2.85],
      ];
      for (const [x, z, top] of pillars) {
        const g = W.H(x, z) - 0.3;
        B.prism(x, z, g, top, 1.05, 0.85, 7, {
          tile: "seaRock",
          capTile: "stone",
          uRep: 3,
          vRep: 1,
        });
        W.cyl(x, z, 0.88, g, top);
      }
      for (const [x, z, s, h] of [
        [10.5, 19.5, 1.4, 2.0],
        [-23, 15.5, 1.8, 2.6],
        [24, 16.5, 1.6, 2.2],
        [-27, 9, 1.4, 1.6],
        [30, 12, 2.2, 2.8],
        [-4.5, 15.5, 0.8, 0.9],
        [8.5, 14.2, 0.7, 0.8],
      ]) {
        rock(B, W, x, z, s, h, "seaRock", r);
      }
      for (const [x, z, s, h] of [
        [-29.5, 0.8, 1.6, 2.0],
        [-19, 2.5, 0.9, 0.9],
        [19, -22, 1.2, 1.4],
        [32, -9, 1.3, 1.5],
        [-43, -41, 1.4, 1.8],
        [-36, -50, 1.6, 2.0],
        [-41, -58, 1.3, 1.5],
        [-38, -27, 1.0, 1.2],
        [-44.5, -30, 1.2, 1.4],
      ]) {
        rock(B, W, x, z, s, h, "rock", r);
      }
    };
    drowned();
    const westHill = () => {
      // --- the west hill: the graveyard; the keep road with its gibbet; the keep on its crag ---
      const gy = graveyard(B, BD, BDec, W, fires, r);
      gibbet(B, BD, W, -55.5, -27.5);
      const keep = castle(B, BD, BDec, W, fires);
      const hall = keepHall(B, BD, BDec, W, fires);
      const stair = grandStair(B, BD, BDec, W, fires);
      const br = bridge(B, BD, BDec, W, fires);
      // the gorge under the bridge: glowing mushrooms, rocks, dead trees
      for (const [x, z, n, c] of [
        [-40, -30, 6, "ember"],
        [-37, -44, 5, "roofPlum"],
        [-42, -52, 6, "bronze"],
        [-39, -62, 5, "ember"],
        [-44, -36, 4, "roofPlum"],
        [-35.5, -27, 4, "bronze"],
        [-38, -70, 6, "roofPlum"],
        [-34, -33, 3, "ember"],
        [-35, -8.5, 3, "ember"],
        [-38, -1.6, 3, "roofPlum"],
        [-30.8, -13.4, 3, "bronze"],
      ] as [number, number, number, string][]) {
        mushrooms(B, W, x, z, n, c, r);
      }
      return { gy, keep, hall, stair, br };
    };
    const { gy, keep, hall, stair, br } = westHill();
    const byWater = () => {
      // by the water: reeds already; a rack of nets, a hay cart by the granary, a notice board in the square
      netRack(B, BD, W, -16.2, 13.8, 0.15);
      netRack(B, BD, W, 11.8, 13.0, -0.2);
      cart(B, W, 11.8, -7.6);
      for (const [x, z, h] of [
        [12.6, -12.6, 0.8],
        [12.6, -13.8, 0.8],
        [12.6, -13.2, 1.6],
      ]) {
        const g = W.H(x, z);
        B.box(x - 0.45, g + h - 0.8, z - 0.6, x + 0.45, g + h, z + 0.6, {
          tile: "hay",
          skip: ["bottom"],
        });
        W.box(x - 0.45, g + h - 0.8, z - 0.6, x + 0.45, g + h, z + 0.6);
      }
      {
        const x = -11.7,
          z = -1.5;
        for (const dz of [-0.8, 0.8]) {
          B.box(x - 0.06, 1.0, z + dz - 0.06, x + 0.06, 2.5, z + dz + 0.06, {
            tile: "wood",
          });
        }
        B.box(x - 0.08, 1.4, z - 1.0, x + 0.08, 2.4, z + 1.0, {
          tile: "planks",
        });
        noticeRoof(B, x, z);
        W.box(x - 0.1, 1.0, z - 1.0, x + 0.1, 2.5, z + 1.0);
        decal(BDec, [x + 0.08, 2.0, z - 0.45], [1, 0, 0], 0.5, 0.6, "sail");
        decal(
          BDec,
          [x + 0.08, 1.95, z + 0.4],
          [1, 0, 0],
          0.5,
          0.5,
          "signSkull"
        );
      }
    };
    byWater();
    const trees = () => {
      // --- trees: dead ones in the village and the graveyard, black firs on the ridges (placements only: trees.js
      //     builds each one on its own, so it can be felled) ---
      const TREES = [
        ...TREE_SPOTS.map(([x, z, s]) => ({ variant: "tree", x, z, s })),
        ...PINE_SPOTS.map(([x, z, s]) => ({ variant: "pine", x, z, s })),
        ...DEAD_SPOTS.map(([x, z, s]) => ({ variant: "dead", x, z, s })),
      ];
      for (const [x, z, s] of BUSH_SPOTS) {
        bush(BD, W, x, z, s, r);
      }
      for (let x = -24; x < 26; x += 2.6) {
        if ((x > -0.5 && x < 4.5) || (x > -10.5 && x < -0.5)) {
          continue;
        }
        const z = 12.2 + r() * 2.2;
        if (W.H(x, z) > 0.4 || W.H(x, z) < -0.9) {
          continue;
        }
        reeds(BD, W, x + (r() - 0.5), z, 0.8 + r() * 0.5, r);
      }
      return { TREES };
    };
    const { TREES } = trees();
    const wizTower = () => {
      // --- the Stargazer's tower on the mill terrace (tower.js): its own builders, baked outside / inside apart ---
      const TB = new Builder(idle),
        TI = new Builder(idle);
      const tower = wizardTower({
        B: TB,
        BI: TI,
        BD,
        BDec,
        W,
        fires,
        rbox,
        decal,
        lamp,
        GLOW,
      });
      return { TB, TI, tower };
    };
    const { TB, TI, tower } = wizTower();
    const mere = () => {
      // --- the mere ---
      // one sheet out to the horizon: 4 m cells round the valley, each further one a little bigger (so the texture
      // never jumps from fine to smeared at a seam); the bed under it is the valley's ground, then far.js's
      const graded = (lo, hi, a, b) => {
        const out: number[] = [];
        for (let v = a; v <= b + 1e-6; v += 4) {
          out.push(v);
        }
        let st = 4,
          v = b;
        while (v < hi) {
          st *= 1.16;
          v = Math.min(hi, v + st);
          out.push(v);
        }
        st = 4;
        v = a;
        const neg: number[] = [];
        while (v > lo) {
          st *= 1.16;
          v = Math.max(lo, v - st);
          neg.push(v);
        }
        return [...neg.reverse(), ...out];
      };
      const wx = graded(-1000, 1000, -120, 120),
        wz = graded(10, 1000, 10, 160).filter((z) => z >= 10);
      for (let j = 0; j < wz.length - 1; j += 1) {
        for (let i = 0; i < wx.length - 1; i += 1) {
          const x0 = wx[i],
            x1 = wx[i + 1],
            z0 = wz[j],
            z1 = wz[j + 1];
          BW.patch(
            [x0, WATER_Y, z1],
            [x1, WATER_Y, z1],
            [x1, WATER_Y, z0],
            [x0, WATER_Y, z0],
            {
              tile: "water",
              nu: 1,
              nv: 1,
              uv: "world",
              uDir: [1, 0, 0],
              vDir: [0, 0, -1],
              scale: 4,
              want: [0, 1, 0],
            }
          );
        }
      }
    };
    mere();
    const mats = () => {
      // --- bake and make meshes ---
      const levelMat = mat({
        map: atlas,
        tiled: true,
        mode: "prelit",
        fade: true,
      });
      const dsMat = mat({
        map: atlas,
        tiled: true,
        mode: "prelit",
        side: THREE.DoubleSide,
        fade: true,
      });
      const decalMat = mat({
        map: atlas,
        tiled: true,
        mode: "prelit",
        decal: true,
        fade: true,
      });
      const waterMat = mat({
        map: atlas,
        tiled: true,
        mode: "prelit",
        blend: "half",
        scroll: [0.035, 0.02],
        wave: 0.06,
        side: THREE.DoubleSide,
      });
      const meshes: Record<string, MatMesh> = {};
      return { levelMat, dsMat, decalMat, waterMat, meshes };
    };
    const { levelMat, dsMat, decalMat, waterMat, meshes } = mats();
    const towerMeshes = () => {
      // the tower: outside lit like the valley (no room), inside lit only by its own candles, cauldron and crystal
      const outW = Object.create(W, { rooms: { value: [] } }),
        big = {
          ...tower.room,
          x0: -1e9,
          x1: 1e9,
          z0: -1e9,
          z1: 1e9,
          y0: -1e9,
          y1: 1e9,
        },
        inW = Object.create(W, { rooms: { value: [big] } });
      for (const [nm, b, ww] of [
        ["towerOut", TB, outW],
        ["towerIn", TI, inW],
      ] as const) {
        const mesh = new THREE.Mesh(
          b.geometry({ colors: bake(b, ww, LIGHT, SUN) }),
          levelMat
        );
        mesh.matrixAutoUpdate = false;
        scene.add(mesh);
        meshes[nm] = mesh; // part of the static layer: the export files it
      }
    };
    const meshing = () => {
      if (files) {
        for (const [name, mesh] of Object.entries(files)) {
          scene.add(mesh);
          meshes[name] = mesh;
        }
        // the builders above ran idle: the whole build sequence kept its
        // books (collision, rooms, doors, lights, fires, props) and emitted
        // no geometry — the file carries the static layer, every float32 of
        // it, materials shared by identity as the code shares them
        return;
      }
      for (const [name, b, m] of [
        ["level", B, levelMat],
        ["foliage", BD, dsMat],
        ["decals", BDec, decalMat],
        ["water", BW, waterMat],
      ] as const) {
        const colors =
          name === "water"
            ? new Float32Array(b.positions.length).fill(0.95)
            : bake(b, W, LIGHT, SUN);
        const mesh = new THREE.Mesh(b.geometry({ colors }), m);
        mesh.matrixAutoUpdate = false;
        if (name === "water") {
          mesh.renderOrder = 2;
        }
        scene.add(mesh);
        meshes[name] = mesh;
      }
      towerMeshes();
    };
    meshing();
    const { fireMat, fireMeshes } = makeFlames(fires);
    const { sails, boatGeo } = makeSailsAndBoat(hub);
    const knockAbout = () => {
      // things to knock about: earthenware pots, a leather ball, a stack of small crates, barrels adrift
      for (const [x, z] of [
        [-13.0, -16.0],
        [5.7, -16.3],
        [-13.9, -11.4],
        [-4.7, -6.8],
        [22.2, -11.2],
        [0.7, 11.6],
        [-14.1, -12.2],
        [-33.6, -6.0],
        [-33.4, -10.9],
        [12, -45],
        [-13, -60],
      ]) {
        addProp({ kind: "pot", x, y: W.H(x, z), z });
      }
      // things to smash: pumpkins by the houses, the stall, the graveyard and the mill; urns on the stair's landings,
      // in the courtyard, the great hall and the crypt; more pots, small crates and barrels
      for (const [x, z, sc] of [
        [-13.2, -15.8, 1],
        [-12.5, -16.3, 0.75],
        [-16.2, -13.4, 1.1],
        [-8.9, -5.3, 0.9],
        [-31.6, -12.9, 1],
        [-36.2, -1.9, 1.2],
        [-33.2, -3.4, 0.8],
        [21.6, -15.0, 1],
        [22.8, -15.9, 0.8],
        [8.8, 12.6, 1],
        [-20.8, 6.0, 0.9],
        [-26.5, -14.2, 1.1],
      ]) {
        addProp({ kind: "pumpkin", x, y: W.H(x, z), z, s: sc });
      }
      for (let i = 0; i < 2; i += 1) {
        const y = FLIGHTS[i].y1,
          za = FLIGHTS[i + 1].z0,
          zb = FLIGHTS[i].z1;
        for (const sideX of [-1, 1]) {
          for (const z of [za + 0.45, zb - 0.45]) {
            addProp({ kind: "urn", x: sideX * 3.15, y, z });
          }
        }
      } // in front of the landing piers
    };
    knockAbout();
    const smash2 = () => {
      for (const [x, z, y] of [
        [10, -69.8, CY],
        [-10, -69.8, CY],
        [13.2, -69.8, CY],
        [-13.2, -69.8, CY],
        [4.2, -103.0, CY + 0.6],
        [-4.2, -103.0, CY + 0.6],
        [9.4, -88.5, CY],
        [-9.7, -86.4, CY],
        [9.4, -100.5, CY],
        [-9.7, -101.4, CY],
      ]) {
        addProp({ kind: "urn", x, y, z });
      }
      for (const [x, z] of [
        [-34.0, -11.2],
        [-34.0, -4.8],
      ]) {
        addProp({ kind: "urn", x, y: W.H(x, z), z });
      }
      for (const [x, z] of [
        [5.4, -17.6],
        [-5.4, -17.4],
        [5.4, -22.6],
        [-5.4, -22.8],
      ]) {
        addProp({ kind: "pot", x, y: 1.0, z });
      }
      for (const [x, z] of [
        [6.6, 26.6],
        [-2.8, 26.4],
      ]) {
        addProp({ kind: "pot", x, y: deck, z });
      }
      for (const [x, y, z, sc] of [
        [-4.6, 1.0, -7.0, 0.6],
        [-4.15, 1.0, -5.9, 0.5],
        [3.4, deck, 26.4, 0.6],
        [13.8, CY, -73.8, 0.6],
        [-13.8, CY, -73.8, 0.6],
        [-14.4, CY, -74.6, 0.5],
        [9.0, 1.0, -16.6, 0.6],
      ]) {
        crate(B, W, x, y, z, sc);
      }
    };
    smash2();
    const smash3 = () => {
      for (const [x, y, z] of [
        [10.0, 1.0, -16.9],
        [-15.5, CY, -90.5],
        [17.6, CY, -70.8],
      ]) {
        barrel(B, W, x, y, z);
      }
      addProp({
        kind: "ball",
        x: -2.5,
        y: 1.05,
        z: 2.4,
        r: 0.17,
        tile: "ball2",
        mass: 0.45,
        restitution: 0.6,
      });
      for (const [i, j, k] of [
        [0, 0, 0],
        [1, 0, 0],
        [2, 0, 0],
        [0.5, 1, 0],
        [1.5, 1, 0],
        [1, 2, 0],
        [0.5, 0, 1],
        [1.5, 0, 1],
        [1, 1, 1],
      ]) {
        addProp({
          kind: "crate",
          x: 5.8 + i * 0.62,
          y: 1.0 + j * 0.6,
          z: 1.6 + k * 0.62,
          s: 0.6,
        });
      }
    };
    smash3();
    const smash4 = () => {
      for (const [x, z] of [
        [8.5, 21],
        [-2.5, 20.5],
        [11, 26],
      ]) {
        addProp({ kind: "barrel", x, y: -0.5, z });
      }
      for (const [x, z, s] of [
        [-16.5, -84.5, 0.9],
        [-15.6, -84.6, 0.8],
        [-16.1, -84.5 + 0.0, 0.7],
        [18.6, -84.4, 1.0],
        [17.7, -84.6, 0.8],
      ]) {
        crate(B, W, x, CY + (s === 0.7 ? 0.9 : 0), z, s);
      }
      for (const [x, z] of [
        [-14.6, -84.6],
        [-13.8, -83.6],
        [16.6, -84.6],
      ]) {
        barrel(B, W, x, CY, z);
      }
    };
    smash4();
    const { dawnSky, sky } = skyPart();
    const spots = () => {
      // --- where things go: the fifteen soul shards ---
      const gemSpots = [
        [0, 3.3, fz],
        [8.5, 4.9, -12],
        [4.75, deck + 1.7 + 0.85, 25.0],
        [-5.6, 1.35, 25.0],
        [-18.8, 2.85 + 0.85, 23.6],
        [28.8, null, -12.5],
        [stair.landing2[0], stair.landing2[1] + 0.85, stair.landing2[2]],
        [gy.crypt[0] + 0.4, null, gy.crypt[2]],
        [tower.bridge.x, tower.bridge.y + 0.85, tower.bridge.z],
        [-61.6, null, -33],
        [br.mid[0], CY + 0.85, br.mid[2]],
        [-40.5, null, -31.5],
        [keep.wellTop[0], CY + 3.1, keep.wellTop[2]],
        [0, keep.wallTop + 0.85, -67.5],
        [22.5, keep.wallTop + 0.85, -106.5],
      ].map(
        ([x, y, z]) => new THREE.Vector3(x, y ?? W.ground(x, z, 99).y + 0.85, z)
      );

      // named places, for the cards that slide in as you arrive
      return { gemSpots, regions: REGIONS };
    };
    const { gemSpots, regions } = spots();
    const gwg = W.H(-29.0, -10.6);
    return {
      W,
      meshes,
      fires,
      TREES,
      signs,
      gemSpots,
      regions,
      tower,
      bell: keep.bell,
      hall,
      npcSpots: {
        baker: { pos: new THREE.Vector3(sx, 1.0, sz - 1.0), yaw: 0 },
        fisher: { pos: new THREE.Vector3(7.28, deck, 26.4), yaw: Math.PI / 2 },
        digger: {
          pos: new THREE.Vector3(-29.0, gwg, -10.6),
          yaw: Math.PI / 2 + 0.4,
        },
        warden: {
          pos: new THREE.Vector3(3.0, CY, STAIR_TOP - 1.8),
          yaw: -0.15,
        },
        ghost: { pos: new THREE.Vector3(0, CY + 0.6, -101.9), yaw: 0 },
      },
      sky,
      dawnSky,
      fireMat,
      fireMeshes,
      sails,
      boatGeo,
      via: "code",
    };
  };

  // the data path (roadmap 3c): the files serve everything. The content
  // graph becomes the live registries (props, chimneys) and the placement
  // arrays (fires, trees, signs, gems, anchors); the static meshes are the
  // glb's; the shared consumers dress them. One thing stays code's: the
  // wizard tower's mechanism — its orrery, vane, windows and the anchors
  // main.js hangs the magic on — so wizardTower runs against a SCRATCH
  // world seeded with the file's heights. It reads the same ground, but
  // its books (rooms, lights, collision, fires) land on the scratch and
  // are dropped: the real W already carries them. Its room record is then
  // grafted from the file, so the fade ids main.js queries are the ones
  // the baked geometry in the glb actually carries (16..20).
  const dataBuild = (st: {
    W: World;
    content: LevelContent;
    regions: unknown[];
  }) => {
    const { W: Wd, content } = st;
    resetProps();
    CHIMNEYS.length = 0;
    for (const p of content.props ?? []) {
      addProp(p as unknown as Parameters<typeof addProp>[0]);
    }
    for (const c of content.chimneys ?? []) {
      CHIMNEYS.push(c as [number, number, number]);
    }
    const fires = content.fires ?? [];
    const TREES = content.trees ?? [];
    const signs = content.signs ?? [];
    const gemSpots = (content.gemSpots ?? []).map(
      (v) => new THREE.Vector3(v[0], v[1], v[2])
    );
    const hub = new THREE.Vector3(...(content.hub ?? [0, 0, 0]));
    const bell = new THREE.Vector3(...(content.bell ?? [0, 0, 0]));
    const v3 = (a: number[]) => new THREE.Vector3(a[0], a[1], a[2]);
    const ns = content.npcSpots ?? {};
    const spot = (k: keyof NpcSpots, d: NpcSpot): NpcSpot =>
      ns[k] ? { pos: v3(ns[k].pos), yaw: ns[k].yaw } : d;
    const npcSpots: NpcSpots = {
      baker: spot("baker", { pos: new THREE.Vector3(0, 1, 0), yaw: 0 }),
      fisher: spot("fisher", {
        pos: new THREE.Vector3(0, 1, 0),
        yaw: Math.PI / 2,
      }),
      digger: spot("digger", {
        pos: new THREE.Vector3(0, 1, 0),
        yaw: Math.PI / 2 + 0.4,
      }),
      warden: spot("warden", {
        pos: new THREE.Vector3(0, 1, 0),
        yaw: -0.15,
      }),
      ghost: spot("ghost", { pos: new THREE.Vector3(0, 1, 0), yaw: 0 }),
    };
    const SW = new World(spec.sun);
    SW.waterY = Wd.waterY;
    SW.cell = Wd.cell;
    SW.n = Wd.n;
    SW.originX = Wd.originX;
    SW.originZ = Wd.originZ;
    SW.heights = Wd.heights;
    const tower = wizardTower({
      B: new Builder(true),
      BI: new Builder(true),
      BD: new Builder(true),
      BDec: new Builder(true),
      W: SW,
      fires: [],
      rbox,
      decal,
      lamp,
      GLOW,
    });
    const fileRoom = Wd.rooms.find((rm) => rm.name === "THE STARGAZER'S TOWER");
    if (fileRoom) {
      tower.room = fileRoom as typeof tower.room;
    }
    const meshes: Record<string, MatMesh> = {};
    for (const [name, mesh] of Object.entries(
      files as Record<string, MatMesh>
    )) {
      scene.add(mesh);
      meshes[name] = mesh;
    }
    const { fireMat, fireMeshes } = makeFlames(fires);
    const { sails, boatGeo } = makeSailsAndBoat(hub);
    const { dawnSky, sky } = skyPart();
    return {
      W: Wd,
      meshes,
      fires,
      TREES,
      signs,
      gemSpots,
      regions: st.regions as typeof REGIONS,
      tower,
      bell,
      hall: null,
      npcSpots,
      sky,
      dawnSky,
      fireMat,
      fireMeshes,
      sails,
      boatGeo,
      via: "data",
    };
  };

  const built = dataBoot
    ? dataBuild(state as NonNullable<typeof state>)
    : codeBuild();
  const {
    W: Wb,
    meshes,
    fires,
    TREES,
    signs,
    gemSpots,
    regions,
    tower,
    bell,
    hall,
    npcSpots,
    sky,
    dawnSky,
    fireMat,
    fireMeshes,
    sails,
    boatGeo,
    via,
  } = built;
  return {
    world: Wb,
    atlas,
    meshes,
    sails,
    sky,
    dawnSky,
    gemSpots,
    fires,
    props: allProps(),
    trees: TREES,
    tower,
    signs,
    bridge: null,
    boatGeo,
    hall,
    bell,
    rooms: Wb.rooms,
    fireMat,
    fireMeshes,
    regions,
    chimneys: CHIMNEYS.slice(),
    boat: {
      pos: [-5.6, 0.1, 25.8],
      moor: [
        [[-3.4, 1.4, 27.5], [0.6, 0.7, 2.2], 2.4],
        [[-3.4, 1.4, 24.1], [0.6, 0.7, -2.1], 2.4],
      ],
    },
    spawn: new THREE.Vector3(...spec.spawn),
    spawnYaw: spec.spawnYaw,
    keepTop: new THREE.Vector3(0, HALL.KT + 22, -95),
    beamAt: new THREE.Vector3(0, HALL.KT + 23.5, -95),
    npcSpots,
    via,
  };
}

function skyDome() {
  const _B = new Builder(),
    segs = 16,
    rings = [SKY_EL0, -8, 0, 8, 20, 36, 56, 76, 90],
    R = 300;
  const P = (az, el) => {
    const e = (el * Math.PI) / 180;
    return [
      Math.cos(az) * Math.cos(e) * R,
      Math.sin(e) * R,
      Math.sin(az) * Math.cos(e) * R,
    ];
  };
  const V = (el) => (el - SKY_EL0) / (SKY_EL1 - SKY_EL0);
  const p: number[] = [],
    uv: number[] = [];
  for (let j = 0; j < rings.length - 1; j += 1) {
    for (let i = 0; i < segs; i += 1) {
      const a0 = (i / segs) * Math.PI * 2,
        a1 = ((i + 1) / segs) * Math.PI * 2,
        e0 = rings[j],
        e1 = rings[j + 1];
      const q = [
        [a0, e0],
        [a1, e0],
        [a1, e1],
        [a0, e1],
      ];
      for (const k of [0, 1, 2, 0, 2, 3]) {
        p.push(...P(q[k][0], q[k][1]));
        uv.push(q[k][0] / (Math.PI * 2), V(q[k][1]));
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute(
    "normal",
    new THREE.Float32BufferAttribute(new Array(p.length).fill(0), 3)
  );
  return g;
}
