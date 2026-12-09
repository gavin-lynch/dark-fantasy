// The simulation's fixed world and its moving bodies: the swell things float on, the colliders the level
// becomes, the kinematic capsule a walker rides, and a prop shattering into its shards.
import { afterEach, beforeAll, describe, expect, test } from "bun:test";
import type * as R from "@dimforge/rapier3d-compat";
import { waveSum } from "@df/core/env/wave.ts";
import { waveY } from "../src/water.ts";
import { buildStatic } from "../src/static.ts";
import type { PhysicsWorld } from "../src/static.ts";
import { kinematicCapsule, walkController } from "../src/mover.ts";
import { shatter } from "../src/shatter.ts";
import type { Physics, Prop } from "../src/physics.ts";
import { GRAVITY, initPhysics, RAPIER } from "../src/rapier.ts";

beforeAll(async () => {
  await initPhysics();
});

test("waveY is the rest level plus the swell", () => {
  expect(waveY(1.5, -2, 7)).toBe(0 + waveSum(1.5, -2, 7));
  expect(waveY(1.5, -2, 7, 12)).toBe(12 + waveSum(1.5, -2, 7));
});

describe("buildStatic", () => {
  const level = (deep: boolean): PhysicsWorld =>
    ({
      n: 2,
      originX: -2,
      originZ: -2,
      cell: 2,
      hAt: (i: number) => (deep && i <= 1 ? -9 : 0),
      sunlit: () => true,
      boxes: [{ x0: 0, y0: 0, z0: 0, x1: 2, y1: 1, z1: 4 }],
      cylinders: [
        { x: 5, z: 5, r: 1, ri: 0, y0: 0, y1: 2, innerTop: 0 },
        { x: -5, z: -5, r: 2.5, ri: 2, y0: 0, y1: 1, innerTop: 0.5 },
      ],
      orientedBoxes: [{ c: [1, 2, 3], h: [0.5, 0.5, 0.5], yaw: 0.3 }],
      waterY: 0,
    }) as unknown as PhysicsWorld;
  const collect = (world: PhysicsWorld) => {
    const descs: R.ColliderDesc[] = [];
    buildStatic(world, (desc) => {
      descs.push(desc);
      return null as unknown as R.Collider;
    });
    return descs;
  };
  test("the ground, each box, cylinder, ring segment and turned box, and the sea bed", () => {
    // ground + box + cylinder + (14 rim segments + the basin floor) + turned box + sea bed
    const descs = collect(level(false));
    expect(descs.length).toBe(1 + 1 + 1 + 15 + 1 + 1);
    const box = descs[1].translation;
    expect([box.x, box.y, box.z]).toEqual([1, 0.5, 2]);
    expect(descs.at(-1)?.translation.y).toBe(-4.9);
  });
  test("cells wholly under the deep floor are left out of the ground mesh", () => {
    const flat = collect(level(false))[0].shape as R.TriMesh,
      deep = collect(level(true))[0].shape as R.TriMesh;
    expect(flat.indices.length).toBe(4 * 6);
    // the corners at i = 0 and 1 are deep: the two cells between them go, the two beside them stay
    expect(deep.indices.length).toBe(2 * 6);
  });
});

describe("the walker's capsule", () => {
  test("kinematicCapsule stands its body at the centre with a capsule of its size", () => {
    const world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
    const { body, collider } = kinematicCapsule(
      world,
      { x: 1, y: 2, z: 3 },
      0.4,
      0.3,
      0x00_01_ff_ff,
      0
    );
    expect(body.isKinematic()).toBe(true);
    expect(body.translation()).toEqual({ x: 1, y: 2, z: 3 });
    expect(collider.halfHeight()).toBeCloseTo(0.4, 6);
    expect(collider.radius()).toBeCloseTo(0.3, 6);
    expect(collider.friction()).toBe(0);
    world.free();
  });
  test("walkController climbs and slides by the rules, in degrees", () => {
    const world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
    const controller = walkController(world, {
      maxClimb: 45,
      minSlide: 30,
      step: { height: 0.3, width: 0.2 },
      snap: 0.4,
    });
    expect(controller.maxSlopeClimbAngle()).toBeCloseTo(Math.PI / 4, 6);
    expect(controller.minSlopeSlideAngle()).toBeCloseTo(Math.PI / 6, 6);
    expect(controller.autostepMaxHeight()).toBeCloseTo(0.3, 6);
    expect(controller.snapToGroundDistance()).toBeCloseTo(0.4, 6);
    expect(controller.applyImpulsesToDynamicBodies()).toBe(false);
    world.free();
  });
});

describe("shatter", () => {
  const { random } = Math;
  afterEach(() => {
    Math.random = random;
  });
  const fakePhysics = () => {
    const sounds: string[] = [],
      vels: { x: number; y: number; z: number }[] = [];
    const phys = {
      removed: [] as Prop[],
      shards: [] as unknown[],
      scene: { add: () => undefined },
      remove(gone: Prop) {
        this.removed.push(gone);
      },
      body: () => ({
        setLinvel: (v: { x: number; y: number; z: number }) => vels.push(v),
        setAngvel: () => undefined,
      }),
      col: () => ({}),
      sfx: {
        splinter: () => sounds.push("splinter"),
        squelch: () => sounds.push("squelch"),
        thud: () => sounds.push("thud"),
        crash: () => sounds.push("crash"),
      },
    };
    return { phys, sounds, vels };
  };
  const prop = (kind: string, n = 4) =>
    ({
      kind,
      shard: { tile: "wood", n, size: [0.1, 0.05, 0.02] },
      body: {
        translation: () => ({ x: 0, y: 1, z: 0 }),
        linvel: () => ({ x: 0, y: 0, z: 0 }),
      },
    }) as unknown as Prop;

  test("the prop leaves the world and its shards take its place", () => {
    Math.random = () => 0.5;
    const { phys, sounds } = fakePhysics(),
      crate = prop("crate", 6);
    shatter(phys as unknown as Physics, crate, null);
    expect(phys.removed).toEqual([crate]);
    expect(phys.shards.length).toBe(6);
    expect(sounds).toEqual(["splinter"]);
  });
  test("a blow throws the shards its way", () => {
    Math.random = () => 0.5;
    const still = fakePhysics(),
      hit = fakePhysics();
    shatter(still.phys as unknown as Physics, prop("pot"), null);
    shatter(hit.phys as unknown as Physics, prop("pot"), { x: 1, z: 0 });
    for (let k = 0; k < 4; k += 1) {
      expect(hit.vels[k].x - still.vels[k].x).toBeCloseTo(3.5, 12);
      expect(hit.vels[k].z).toBe(still.vels[k].z);
    }
    expect(hit.sounds).toEqual(["crash"]);
  });
  test("each kind breaks with its own sound", () => {
    for (const [kind, sound] of [
      ["barrel", "splinter"],
      ["pumpkin", "squelch"],
      ["sack", "thud"],
      ["urn", "crash"],
    ]) {
      const { phys, sounds } = fakePhysics();
      shatter(phys as unknown as Physics, prop(kind), null);
      expect(sounds).toEqual([sound]);
    }
  });
});
