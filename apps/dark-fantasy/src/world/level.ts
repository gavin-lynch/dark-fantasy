// Hollowmere and Blackspire Keep: the playing area. Built the way PS1 levels were: quads that each pick one tile
// of a shared texture page, light baked into the vertex colours (moon, night sky, shadows, lantern and fire
// light, a little ambient occlusion), and a collision world of boxes, cylinders and a height field.
import { knockAbout, smash2, smash3, smash4 } from "./hollowmere/strewn.ts";
import { byWater, drowned, jetty, mere, westHill } from "./hollowmere/shore.ts";
import { millStairs, terrace } from "./hollowmere/mill.ts";
import {
  benches,
  fountain,
  granary,
  stall,
  weeds,
} from "./hollowmere/square.ts";
import { villageHouses, villageSigns } from "./hollowmere/village.ts";
import type { Site } from "./site.ts";
import * as THREE from "three";
import { bake } from "@df/render/bake/bake.ts";
import { Builder } from "@df/render/mesh/builder.ts";
import type { LevelContent } from "@df/core/world/data.ts";
import { loadCompiledMeshes } from "@df/render/load/load-compiled.ts";
import { parseWorldState } from "@df/sim/load-level.ts";
import { loadWorld } from "@df/runtime/world/load-world.ts";
import type { MooringLine } from "@df/runtime/props/props.ts";
import type { MatMesh } from "@df/render/material/material.ts";
import { mat } from "@df/render/material/material.ts";
import { rng } from "@df/core/math/random.ts";
import { World } from "@df/sim/world.ts";
import type { WorldSpec } from "@df/runtime/world/world-spec.ts";
import { add, mul, norm } from "@df/core/math/vec3.ts";
import { DAWN_SUN, LIGHT, SUN } from "../content/lights.ts";
import {
  BUSH_SPOTS,
  DEAD_SPOTS,
  PINE_SPOTS,
  REGIONS,
  TREE_SPOTS,
} from "../content/places.ts";
import { makeSky, SKY_EL0, SKY_EL1 } from "../presentation/painters/sky.ts";
import { buildTerrain, STAIR_TOP } from "./hollowmere/terrain.ts";
import { KEEP_Y } from "../content/heights.ts";
import { HALL } from "./keep/hall.ts";
import {
  addProp,
  allProps,
  bush,
  decal,
  lamp,
  reeds,
  resetProps,
} from "./shared/furniture.ts";
import { rbox } from "./shared/shapes.ts";
import { CHIMNEYS, GLOW } from "./shared/structures.ts";
import type { FireSpot, Vec3 } from "./shared/types.ts";
import { wizardTower } from "./tower/tower.ts";

// a gem's x, y (null: on the ground there) and z
type GemSpot = [number, number | null, number];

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

// the rowing boat's hull, thwarts and mast (a moving mesh, lit by the GTE lights, not baked)
function boatGeometry() {
  const boat = new Builder();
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
  const sections = stations.map((station) =>
    sec(station as [number, number, number, number])
  );
  for (let i = 0; i < sections.length - 1; i += 1) {
    for (let j = 0; j < 4; j += 1) {
      const a = sections[i][j],
        b = sections[i][j + 1],
        c = sections[i + 1][j + 1],
        d = sections[i + 1][j];
      const out = norm([
        (a[0] + b[0]) / 2 || 0.001,
        j === 1 || j === 2 ? -0.6 : 0.1,
        0,
      ]);
      const v0 = j < 2 ? j / 2 : (4 - j) / 2,
        v1 = j < 2 ? (j + 1) / 2 : (3 - j) / 2;
      boat.tri(
        a,
        b,
        c,
        [i / 2, 1 - v0],
        [i / 2, 1 - v1],
        [(i + 1) / 2, 1 - v1],
        "hull",
        { want: out }
      );
      boat.tri(
        a,
        c,
        d,
        [i / 2, 1 - v0],
        [(i + 1) / 2, 1 - v1],
        [(i + 1) / 2, 1 - v0],
        "hull",
        { want: out }
      );
      boat.tri(a, c, b, [0, 0], [1, 1], [0, 1], "wood", {
        want: mul(out, -1),
        hint: { k: 0.8 },
      });
      boat.tri(a, d, c, [0, 0], [1, 0], [1, 1], "wood", {
        want: mul(out, -1),
        hint: { k: 0.8 },
      });
    }
  }
  boat.box(-0.75, 0.32, -1.6, 0.75, 0.4, 1.7, { tile: "planks" });
  for (const z of [-0.9, 0.9]) {
    boat.box(-0.8, 0.55, z - 0.18, 0.8, 0.62, z + 0.18, { tile: "planks" });
  }
  boat.prism(0, 1.4, 0.4, 2.6, 0.05, 0.04, 5, { tile: "wood" });
  return boat.geometry();
}

// ---------- the whole place ----------
export type Level = Awaited<ReturnType<typeof buildLevel>>;

export async function buildLevel(
  scene: THREE.Scene,
  spec: WorldSpec,
  compiled: "auto" | "never" = "auto"
) {
  const { world, atlas } = await loadWorld(spec);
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
  const makeFlames = (list: FireSpot[]) => {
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
    const fireMeshes = list.map((flame) => {
      const { dir, w, h } = flame;
      // every fire the build passes (and so the bake) file faces a way and has a size
      if (!dir || w === undefined || h === undefined) {
        throw new Error("a flame needs a facing and a size");
      }
      const flameBuilder = new Builder();
      flameBuilder.cards(0, 0, 0, w, h, "fire", {
        n: 2,
        a0: Math.atan2(dir[2], dir[0]) + Math.PI / 2,
        hint: {},
      });
      const mesh = new THREE.Mesh(flameBuilder.geometry(), fireMat);
      mesh.position.fromArray(flame.p);
      mesh.renderOrder = 2;
      scene.add(mesh);
      return mesh;
    });
    return { fireMat, fireMeshes };
  };
  const makeSailsAndBoat = (hub: THREE.Vector3) => {
    // --- moving things: the mill's torn sails and the boat (lit by the GTE lights, not baked) ---
    const sails = new THREE.Group();
    sails.position.copy(hub);
    {
      const sailBuilder = new Builder();
      sailBuilder.box(-0.22, -0.22, -0.15, 0.22, 0.22, 0.3, { tile: "wood" });
      for (let k = 0; k < 4; k += 1) {
        const angle = (k * Math.PI) / 2,
          dir = [Math.cos(angle), Math.sin(angle), 0],
          perp = [-Math.sin(angle), Math.cos(angle), 0];
        const point = (along: number, across: number) =>
          add(mul(dir, along), mul(perp, across));
        sailBuilder.patch(
          point(0.3, -0.06),
          point(5.4, -0.06),
          point(5.4, 0.06),
          point(0.3, 0.06),
          {
            tile: "wood",
            nu: 2,
            nv: 1,
            uRep: 2,
            vRep: 0.1,
            want: [0, 0, 1],
          }
        );
        sailBuilder.patch(
          point(1.0, 0.08),
          point(5.3, 0.08),
          point(5.3, 1.05),
          point(1.0, 1.05),
          {
            tile: "tatter",
            nu: 2,
            nv: 1,
            uRep: 1,
            vRep: 0.5,
            want: [0, 0, 1],
          }
        );
      }
      const mesh = new THREE.Mesh(
        sailBuilder.geometry(),
        mat({ map: atlas, tiled: true, side: THREE.DoubleSide, amb: 0.45 })
      );
      sails.add(mesh);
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
    const level = new Builder(idle),
      twoSided = new Builder(idle),
      water = new Builder(idle),
      decals = new Builder(idle);
    const rand = rng(2024);
    const site: Site = { level, twoSided, water, decals, world, rand };
    resetProps();
    CHIMNEYS.length = 0;

    buildTerrain(level, world);
    const { fires, cottage, bakery, tavern } = villageHouses(site);
    const { sign, signs } = villageSigns(site, {
      bakery,
      cottage,
      fires,
      tavern,
    });
    granary(site);
    const { fz: fountainZ } = fountain(site);
    const { sx: stallX, sz: stallZ } = stall(site, { sign });
    benches(site);
    weeds(site);
    millStairs(site);
    const { hub } = terrace(site);
    const { deck } = jetty(site, { signs });
    drowned(site);
    const {
      gy: graveyardParts,
      keep,
      hall,
      stair,
      br: bridgeParts,
    } = westHill(site, { fires });
    byWater(site);
    const trees = () => {
      // --- trees: dead ones in the village and the graveyard, black firs on the ridges (placements only: trees.js
      //     builds each one on its own, so it can be felled) ---
      const TREES = [
        ...TREE_SPOTS.map(([x, z, scale]) => ({
          variant: "tree",
          x,
          z,
          s: scale,
        })),
        ...PINE_SPOTS.map(([x, z, scale]) => ({
          variant: "pine",
          x,
          z,
          s: scale,
        })),
        ...DEAD_SPOTS.map(([x, z, scale]) => ({
          variant: "dead",
          x,
          z,
          s: scale,
        })),
      ];
      for (const [x, z, scale] of BUSH_SPOTS) {
        bush(twoSided, world, x, z, scale, rand);
      }
      for (let x = -24; x < 26; x += 2.6) {
        if ((x > -0.5 && x < 4.5) || (x > -10.5 && x < -0.5)) {
          continue;
        }
        const z = 12.2 + rand() * 2.2;
        if (world.H(x, z) > 0.4 || world.H(x, z) < -0.9) {
          continue;
        }
        reeds(twoSided, world, x + (rand() - 0.5), z, 0.8 + rand() * 0.5, rand);
      }
      return { TREES };
    };
    const { TREES } = trees();
    const wizTower = () => {
      // --- the Stargazer's tower on the mill terrace (tower.js): its own builders, baked outside / inside apart ---
      const towerOut = new Builder(idle),
        towerIn = new Builder(idle);
      const tower = wizardTower({
        B: towerOut,
        BI: towerIn,
        BD: twoSided,
        BDec: decals,
        W: world,
        fires,
        rbox,
        decal,
        lamp,
        GLOW,
      });
      return { TB: towerOut, TI: towerIn, tower };
    };
    const { TB: towerOut, TI: towerIn, tower } = wizTower();
    mere(site);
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
      const outW = Object.create(world, { rooms: { value: [] } }),
        big = {
          ...tower.room,
          x0: -1e9,
          x1: 1e9,
          z0: -1e9,
          z1: 1e9,
          y0: -1e9,
          y1: 1e9,
        },
        inW = Object.create(world, { rooms: { value: [big] } });
      for (const [key, builder, lightWorld] of [
        ["towerOut", towerOut, outW],
        ["towerIn", towerIn, inW],
      ] as const) {
        const mesh = new THREE.Mesh(
          builder.geometry({ colors: bake(builder, lightWorld, LIGHT, SUN) }),
          levelMat
        );
        mesh.matrixAutoUpdate = false;
        scene.add(mesh);
        meshes[key] = mesh; // part of the static layer: the export files it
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
      for (const [name, builder, material] of [
        ["level", level, levelMat],
        ["foliage", twoSided, dsMat],
        ["decals", decals, decalMat],
        ["water", water, waterMat],
      ] as const) {
        const colors =
          name === "water"
            ? new Float32Array(builder.positions.length).fill(0.95)
            : bake(builder, world, LIGHT, SUN);
        const mesh = new THREE.Mesh(builder.geometry({ colors }), material);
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
    knockAbout(site);
    smash2(site, { deck });
    smash3(site);
    smash4(site);
    const { dawnSky, sky } = skyPart();
    const spots = () => {
      // --- where things go: the fifteen soul shards ---
      const gemSpots = (
        [
          [0, 3.3, fountainZ],
          [8.5, 4.9, -12],
          [4.75, deck + 1.7 + 0.85, 25.0],
          [-5.6, 1.35, 25.0],
          [-18.8, 2.85 + 0.85, 23.6],
          [28.8, null, -12.5],
          [stair.landing2[0], stair.landing2[1] + 0.85, stair.landing2[2]],
          [graveyardParts.crypt[0] + 0.4, null, graveyardParts.crypt[2]],
          [tower.bridge.x, tower.bridge.y + 0.85, tower.bridge.z],
          [-61.6, null, -33],
          [bridgeParts.mid[0], KEEP_Y + 0.85, bridgeParts.mid[2]],
          [-40.5, null, -31.5],
          [keep.wellTop[0], KEEP_Y + 3.1, keep.wellTop[2]],
          [0, keep.wallTop + 0.85, -67.5],
          [22.5, keep.wallTop + 0.85, -106.5],
        ] satisfies GemSpot[]
      ).map(
        ([x, y, z]) =>
          new THREE.Vector3(x, y ?? world.ground(x, z, 99).y + 0.85, z)
      );

      // named places, for the cards that slide in as you arrive
      return { gemSpots, regions: REGIONS };
    };
    const { gemSpots, regions } = spots();
    const diggerY = world.H(-29.0, -10.6);
    return {
      W: world,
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
        baker: { pos: new THREE.Vector3(stallX, 1.0, stallZ - 1.0), yaw: 0 },
        fisher: { pos: new THREE.Vector3(7.28, deck, 26.4), yaw: Math.PI / 2 },
        digger: {
          pos: new THREE.Vector3(-29.0, diggerY, -10.6),
          yaw: Math.PI / 2 + 0.4,
        },
        warden: {
          pos: new THREE.Vector3(3.0, KEEP_Y, STAIR_TOP - 1.8),
          yaw: -0.15,
        },
        ghost: { pos: new THREE.Vector3(0, KEEP_Y + 0.6, -101.9), yaw: 0 },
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
  const dataBuild = (worldState: {
    W: World;
    content: LevelContent;
    regions: unknown[];
  }) => {
    const { W: fileWorld, content } = worldState;
    resetProps();
    CHIMNEYS.length = 0;
    for (const prop of content.props ?? []) {
      addProp(prop as unknown as Parameters<typeof addProp>[0]);
    }
    for (const chimney of content.chimneys ?? []) {
      CHIMNEYS.push(chimney as [number, number, number]);
    }
    const fires = content.fires ?? [];
    const TREES = content.trees ?? [];
    const signs = content.signs ?? [];
    const gemSpots = (content.gemSpots ?? []).map(
      (v) => new THREE.Vector3(v[0], v[1], v[2])
    );
    const hub = new THREE.Vector3(...(content.hub ?? [0, 0, 0]));
    const bell = new THREE.Vector3(...(content.bell ?? [0, 0, 0]));
    const toVec3 = (a: number[]) => new THREE.Vector3(a[0], a[1], a[2]);
    const spotData = content.npcSpots ?? {};
    const spot = (role: keyof NpcSpots, fallback: NpcSpot): NpcSpot =>
      spotData[role]
        ? { pos: toVec3(spotData[role].pos), yaw: spotData[role].yaw }
        : fallback;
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
    const scratchWorld = new World(spec.sun, fileWorld);
    scratchWorld.waterY = fileWorld.waterY;
    scratchWorld.heights = fileWorld.heights;
    const tower = wizardTower({
      B: new Builder(true),
      BI: new Builder(true),
      BD: new Builder(true),
      BDec: new Builder(true),
      W: scratchWorld,
      fires: [],
      rbox,
      decal,
      lamp,
      GLOW,
    });
    const fileRoom = fileWorld.rooms.find(
      (room) => room.name === "THE STARGAZER'S TOWER"
    );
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
      W: fileWorld,
      meshes,
      fires,
      TREES,
      signs,
      gemSpots,
      regions: worldState.regions as typeof REGIONS,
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
    W: builtWorld,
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
    world: builtWorld,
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
    rooms: builtWorld.rooms,
    fireMat,
    fireMeshes,
    regions,
    chimneys: CHIMNEYS.slice(),
    boat: {
      pos: [-5.6, 0.1, 25.8],
      moor: [
        [[-3.4, 1.4, 27.5], [0.6, 0.7, 2.2], 2.4],
        [[-3.4, 1.4, 24.1], [0.6, 0.7, -2.1], 2.4],
      ] satisfies MooringLine[],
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
    radius = 300;
  const domePoint = (az: number, el: number) => {
    const elevRad = (el * Math.PI) / 180;
    return [
      Math.cos(az) * Math.cos(elevRad) * radius,
      Math.sin(elevRad) * radius,
      Math.sin(az) * Math.cos(elevRad) * radius,
    ];
  };
  const vCoord = (el: number) => (el - SKY_EL0) / (SKY_EL1 - SKY_EL0);
  const positions: number[] = [],
    uv: number[] = [];
  for (let j = 0; j < rings.length - 1; j += 1) {
    for (let i = 0; i < segs; i += 1) {
      const a0 = (i / segs) * Math.PI * 2,
        a1 = ((i + 1) / segs) * Math.PI * 2,
        e0 = rings[j],
        e1 = rings[j + 1];
      const quad = [
        [a0, e0],
        [a1, e0],
        [a1, e1],
        [a0, e1],
      ];
      for (const k of [0, 1, 2, 0, 2, 3]) {
        positions.push(...domePoint(quad[k][0], quad[k][1]));
        uv.push(quad[k][0] / (Math.PI * 2), vCoord(quad[k][1]));
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3)
  );
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute(
    "normal",
    new THREE.Float32BufferAttribute(new Array(positions.length).fill(0), 3)
  );
  return geometry;
}
