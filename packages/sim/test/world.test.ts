// The collision world and the verlet cloth: the queries every mover leans on
// (ground underfoot, pushing out of walls, ceilings, sun rays) and the two
// cloth rules, pinned so the package can be re-cut without changing them.
import { describe, expect, test } from "bun:test";
import * as THREE from "three";
import { integrate, relax, relaxFlat, solveLinks } from "../src/verlet.ts";
import { STEP, World } from "../src/world.ts";

const UP = { x: 0, y: 1, z: 0 };
// a 4 x 4 cell field, 2 m cells, centred on the origin
const field = () => new World(UP, { originX: -4, originZ: -4, cell: 2, n: 4 });

describe("height field", () => {
  test("a flat field is flat, and H interpolates a slope across a cell", () => {
    const world = field();
    expect(world.H(0.3, -1.7)).toBe(0);
    // rise by 1 per column along x
    for (let j = 0; j <= world.n; j += 1) {
      for (let i = 0; i <= world.n; i += 1) {
        world.heights[j * (world.n + 1) + i] = i;
      }
    }
    expect(world.H(-4, 0)).toBe(0);
    expect(world.H(-3, 0)).toBeCloseTo(0.5);
    expect(world.H(1, 1)).toBeCloseTo(2.5);
    const [gx, gz] = world.grad(1, 1);
    expect(gx).toBeCloseTo(0.5);
    expect(gz).toBeCloseTo(0);
  });
  test("samples past the edge clamp to the border", () => {
    const world = field();
    world.heights.fill(3);
    expect(world.H(-100, 100)).toBe(3);
  });
});

describe("ground and walls", () => {
  test("a box top within STEP is stood on; a taller one is not", () => {
    const world = field();
    world.box(-1, 0, -1, 1, STEP - 0.01, 1);
    const low = world.ground(0, 0, 0);
    expect(low.y).toBeCloseTo(STEP - 0.01);
    expect(low.what).not.toBe("terrain");
    const tall = field();
    tall.box(-1, 0, -1, 1, 2, 1);
    expect(tall.ground(0, 0, 0)).toEqual({ y: 0, what: "terrain" });
    // standing on top of it, it is underfoot again
    expect(tall.ground(0, 0, 2).y).toBe(2);
  });
  test("a ring's inside is its inner top, not its rim", () => {
    const world = field();
    world.cyl(0, 0, 2, 0, 0.4, { ri: 1.5, innerTop: 0.1 });
    expect(world.ground(0, 0, 0).y).toBeCloseTo(0.1);
    expect(world.ground(1.8, 0, 0).y).toBeCloseTo(0.4);
  });
  test("push moves a standing body out of a wall, then leaves it be", () => {
    const world = field();
    world.box(0, 0, -2, 1, 3, 2);
    const pos = { x: -0.1, z: 0 };
    expect(world.push(pos, 0.3, 0, 1.8)).toBe(true);
    expect(pos.x).toBeCloseTo(-0.3);
    expect(world.push(pos, 0.3, 0, 1.8)).toBe(false);
  });
  test("push leaves a step it can climb, and a box overhead, alone", () => {
    const world = field();
    world.box(0, 0, -2, 1, STEP, 2);
    world.box(-2, 2.5, -2, 2, 3, 2);
    const pos = { x: -0.1, z: 0 };
    expect(world.push(pos, 0.3, 0, 1.8)).toBe(false);
    expect(pos.x).toBe(-0.1);
  });
  test("a pillar pushes out radially", () => {
    const world = field();
    world.cyl(0, 0, 0.5, 0, 3);
    const pos = { x: 0.6, z: 0 };
    expect(world.push(pos, 0.3, 0, 1.8)).toBe(true);
    expect(pos.x).toBeCloseTo(0.8);
    expect(pos.z).toBeCloseTo(0);
  });
  test("the ceiling is the lowest underside above the head", () => {
    const world = field();
    world.box(-1, 3, -1, 1, 3.5, 1);
    world.box(-1, 2.4, -1, 1, 2.6, 1);
    expect(world.ceiling(0, 0, 0.3, 0)).toBe(2.4);
    expect(world.ceiling(5, 5, 0.3, 0)).toBe(Number.POSITIVE_INFINITY);
  });
});

describe("box options and sun", () => {
  test("solid and cast decide which lists a box joins", () => {
    const world = field();
    world.box(0, 0, 0, 1, 1, 1, { solid: false });
    world.box(0, 0, 0, 1, 1, 1, { cast: false });
    expect(world.boxes.length).toBe(1);
    expect(world.casters.length).toBe(1);
  });
  test("a caster overhead shades the ground under it", () => {
    const world = field();
    expect(world.sunlit([0, 0.1, 0])).toBe(true);
    world.box(-1, 2, -1, 1, 2.5, 1);
    expect(world.sunlit([0, 0.1, 0])).toBe(false);
    expect(world.sunlit([3, 0.1, 3])).toBe(true);
  });
});

describe("verlet", () => {
  test("integrate carries on by the last step, damped, plus a·dt²", () => {
    const point = new THREE.Vector3(1, 0, 0),
      prev = new THREE.Vector3(0, 0, 0);
    integrate(point, prev, 0.5, new THREE.Vector3(0, -10, 0), 0.1);
    expect(prev.toArray()).toEqual([1, 0, 0]);
    expect(point.x).toBeCloseTo(1.5);
    expect(point.y).toBeCloseTo(-0.1);
  });
  test("relax pulls a pair to its rest length, by weight", () => {
    const a = new THREE.Vector3(0, 0, 0),
      b = new THREE.Vector3(2, 0, 0);
    relax(a, b, 1);
    expect(a.x).toBeCloseTo(0.5);
    expect(b.x).toBeCloseTo(1.5);
    const pinned = new THREE.Vector3(0, 0, 0),
      free = new THREE.Vector3(0, 3, 0);
    relax(pinned, free, 1, 0);
    expect(pinned.y).toBe(0);
    expect(free.y).toBeCloseTo(1);
  });
  test("relaxFlat never moves a pinned point; two pins hold", () => {
    const pos = new Float32Array([0, 0, 0, 4, 0, 0]);
    relaxFlat(pos, new Uint8Array([1, 0]), 0, 1, 2, 1);
    expect([...pos]).toEqual([0, 0, 0, 2, 0, 0]);
    const held = new Float32Array([0, 0, 0, 4, 0, 0]);
    relaxFlat(held, new Uint8Array([1, 1]), 0, 1, 2, 1);
    expect([...held]).toEqual([0, 0, 0, 4, 0, 0]);
  });
  test("solveLinks settles a chain hanging from a pin to its rest lengths", () => {
    const pos = new Float32Array([0, 0, 0, 0, -3, 0, 0, -7, 0]),
      pin = new Uint8Array([1, 0, 0]),
      links = new Float32Array([0, 1, 1, 1, 1, 2, 1, 1]);
    solveLinks(pos, pin, links, 60);
    expect(pos[1]).toBe(0);
    expect(pos[4]).toBeCloseTo(-1, 3);
    expect(pos[7]).toBeCloseTo(-2, 3);
  });
});
