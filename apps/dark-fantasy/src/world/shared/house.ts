// Whole cottages you can walk into, built from walls and a gable, with their door steps and
// the lamps beside their doors.
import { lanternGlass } from "./furniture.ts";
import type { Site } from "@df/runtime/world/site.ts";
import type { WallFace } from "@df/core/math/frames.ts";
import { solidBox } from "@df/runtime/world/solid.ts";
import type { Builder } from "@df/render/mesh/builder.ts";
import { add, mul } from "@df/core/math/vec3.ts";
import type { World } from "@df/sim/world.ts";
import type { OpenMap, OpenSlot } from "./types.ts";
import { pushLight } from "@df/runtime/rooms/kit.ts";
import { walls, timbers } from "./walls.ts";
import { gable, chimney } from "./roofs.ts";

interface DoorStepBounds {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  base: number;
  y0: number;
}

// a timber-framed house: stone plinth, black oak corner posts and a jetty beam, a steep slate roof, lit windows
export function house(
  builder: Builder,
  world: World,
  chimneys: Site["chimneys"],
  spec: {
    x0: number;
    z0: number;
    x1: number;
    z1: number;
    wallH?: number;
    rise?: number;
    ridge?: string;
    open?: OpenMap;
    base?: number;
    roof?: string;
    chimney?: [number, number];
  }
) {
  const {
    x0,
    z0,
    x1,
    z1,
    wallH = 3.0,
    rise = 2.6,
    ridge = "x",
    open = {},
  } = spec;
  const base =
    spec.base ??
    Math.max(
      world.H(x0, z0),
      world.H(x1, z0),
      world.H(x0, z1),
      world.H(x1, z1),
      1.0
    );
  builder.box(
    x0 - 0.12,
    base - 1.6,
    z0 - 0.12,
    x1 + 0.12,
    base + 0.32,
    z1 + 0.12,
    {
      tile: "stone",
      skip: ["bottom"],
    }
  );
  const y0 = base + 0.32,
    y1 = y0 + wallH;
  walls(builder, x0, z0, x1, z1, y0, wallH, open);
  timbers(builder, x0, z0, x1, z1, y0, y1);
  gable(
    builder,
    world,
    x0,
    z0,
    x1,
    z1,
    y1,
    rise,
    ridge,
    0.45,
    "plaster",
    spec.roof ?? "roof"
  );
  world.box(x0 - 0.12, base - 1.6, z0 - 0.12, x1 + 0.12, y1, z1 + 0.12);
  // a stone step in front of each door
  for (const [face, list] of Object.entries(open) as [WallFace, OpenSlot[]][]) {
    for (const slot of list) {
      if (slot.k === "door") {
        doorStep(builder, world, { x0, z0, x1, z1, base, y0 }, face, slot);
      }
    }
  }
  if (spec.chimney) {
    chimney(builder, world, chimneys, spec.chimney, y1, rise);
  }
  return { base, y0, y1 };
}

// a stone step in front of a door, and a lamp over it
function doorStep(
  builder: Pick<Builder, "box" | "prism">,
  world: Pick<World, "box" | "lights">,
  bounds: DoorStepBounds,
  face: WallFace,
  slot: OpenSlot
) {
  const { x0, z0, x1, z1, base, y0 } = bounds;
  const wallLen = face === "s" || face === "n" ? x1 - x0 : z1 - z0,
    cols = Math.max(1, Math.round(wallLen / 1.25)),
    cellW = wallLen / cols,
    col = Math.min(cols - 1, Math.floor(slot.at * cols));
  const doorOffset =
    (face === "s" || face === "w" ? col + 0.5 : cols - col - 0.5) * cellW;
  let stepRect: number[] | undefined;
  if (face === "s") {
    stepRect = [
      x0 + doorOffset - 0.8,
      z1 + 0.12,
      x0 + doorOffset + 0.8,
      z1 + 0.75,
    ];
  }
  if (face === "n") {
    stepRect = [
      x0 + doorOffset - 0.8,
      z0 - 0.75,
      x0 + doorOffset + 0.8,
      z0 - 0.12,
    ];
  }
  if (face === "e") {
    stepRect = [
      x1 + 0.12,
      z0 + doorOffset - 0.8,
      x1 + 0.75,
      z0 + doorOffset + 0.8,
    ];
  }
  if (face === "w") {
    stepRect = [
      x0 - 0.75,
      z0 + doorOffset - 0.8,
      x0 - 0.12,
      z0 + doorOffset + 0.8,
    ];
  }
  if (!stepRect) {
    throw new Error(`doorStep: no wall face "${face}"`);
  }
  solidBox(
    builder,
    world,
    stepRect[0],
    base - 0.6,
    stepRect[1],
    stepRect[2],
    base + 0.16,
    stepRect[3],
    { tile: "stone", skip: ["bottom"] }
  );
  const doorFrame = {
    s: [
      [x0 + doorOffset, z1],
      [1, 0],
      [0, 1],
    ],
    n: [
      [x0 + doorOffset, z0],
      [-1, 0],
      [0, -1],
    ],
    e: [
      [x1, z0 + doorOffset],
      [0, -1],
      [1, 0],
    ],
    w: [
      [x0, z0 + doorOffset],
      [0, 1],
      [-1, 0],
    ],
  }[face];
  doorLamp(
    builder,
    world,
    [
      doorFrame[0][0] + doorFrame[1][0] * 0.95,
      y0 + 2.1,
      doorFrame[0][1] + doorFrame[1][1] * 0.95,
    ],
    [doorFrame[2][0], 0, doorFrame[2][1]]
  );
}

// a little iron lantern on a bracket by a door
export function doorLamp(
  builder: Pick<Builder, "box" | "prism">,
  world: Pick<World, "lights">,
  mount: readonly number[],
  out: readonly number[]
) {
  const lampPos = add(mount, mul(out, 0.32)),
    bracketMin = [
      Math.min(mount[0], lampPos[0]) - 0.025,
      mount[1] + 0.3,
      Math.min(mount[2], lampPos[2]) - 0.025,
    ],
    bracketMax = [
      Math.max(mount[0], lampPos[0]) + 0.025,
      mount[1] + 0.36,
      Math.max(mount[2], lampPos[2]) + 0.025,
    ];
  builder.box(
    bracketMin[0],
    bracketMin[1],
    bracketMin[2],
    bracketMax[0],
    bracketMax[1],
    bracketMax[2],
    { tile: "iron" }
  );
  lanternGlass(
    builder,
    lampPos[0],
    lampPos[2],
    mount[1] - 0.05,
    mount[1] + 0.25,
    0.11,
    0.13
  );
  builder.prism(
    lampPos[0],
    lampPos[2],
    mount[1] + 0.25,
    mount[1] + 0.36,
    0.17,
    0.02,
    4,
    {
      tile: "iron",
      a0: Math.PI / 4,
    }
  );
  pushLight(world.lights, add(lampPos, [0, 0, 0]), "#ffb060", 0.95, 5.5);
}
