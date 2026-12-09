// Dressing the insides of the enterable houses: the bakery's oven, counter and bread shelves, and
// Tam's cottage with its fireplace, bed and bookshelf.
import { lanternGlass } from "../shared/furniture.ts";
import type { PropDef } from "@df/core/world/data.ts";
import { solidBox } from "@df/runtime/world/solid.ts";
import type { Builder } from "@df/render/mesh/builder.ts";
import type { World } from "@df/sim/world.ts";
import type { FireSpot } from "../shared/types.ts";
import { pushLight } from "@df/runtime/rooms/kit.ts";
import type { FurnishBuilder, HouseRoom } from "./houses.ts";

// the bakery: brick oven, counter, shelves of bread, a table with stools, flour sacks, lanterns
export function furnishBakery(
  builder: FurnishBuilder,
  decals: FurnishBuilder,
  world: Pick<World, "box">,
  room: HouseRoom,
  fires: FireSpot[],
  props: PropDef[]
) {
  const { y0, y1 } = room;
  // the oven against the back wall: base, dome, flue, a glowing mouth
  builder.box(1.3, y0, -23.8, 3.7, y0 + 0.9, -22.0, {
    tile: "brick",
    skip: ["bottom", "n"],
  });
  builder.prism(2.5, -22.9, y0 + 0.9, y0 + 2.0, 1.15, 0.38, 8, {
    tile: "brick",
    uRep: 3,
    vRep: 1,
    a0: Math.PI / 8,
  });
  builder.box(2.25, y0 + 1.95, -23.15, 2.75, y1, -22.65, {
    tile: "brick",
    skip: ["bottom", "top"],
  });
  decals.patch(
    [2.0, y0 + 0.15, -21.98],
    [3.0, y0 + 0.15, -21.98],
    [3.0, y0 + 0.75, -21.98],
    [2.0, y0 + 0.75, -21.98],
    {
      tile: "iron",
      nu: 1,
      nv: 1,
      uRep: 1,
      vRep: 1,
      want: [0, 0, 1],
      hint: { mode: 2, k: 0.25 },
    }
  );
  fires.push({ p: [2.5, y0 + 0.18, -22.02], w: 0.9, h: 0.55, dir: [0, 0, 1] });
  world.box(1.3, y0, -23.8, 3.7, y0 + 2.0, -22.0, { house: room.hi });
  pushLight(room.lights, [2.5, y0 + 0.55, -21.4], "#ff8a3a", 1.6, 4.2);
  // a counter down the west wall with loaves on it
  solidBox(builder, world, -2.8, y0, -23.0, -1.95, y0 + 0.98, -18.6, {
    tiles: { top: "planks", side: "wood" },
    skip: ["bottom"],
    house: room.hi,
  });
  for (let i = 0; i < 6; i += 1) {
    builder.box(
      -2.6,
      y0 + 0.98,
      -22.6 + i * 0.68,
      -2.2,
      y0 + 1.12,
      -22.2 + i * 0.68,
      { tile: "dirt", uv: "cell", cell: 5, hint: { k: 1.4 }, skip: ["bottom"] }
    );
  }
  // shelves of bread on the east wall
  for (const y of [y0 + 0.75, y0 + 1.35, y0 + 1.95]) {
    builder.box(4.3, y - 0.05, -23.2, 4.8, y, -19.5, {
      tile: "wood",
      skip: [],
    });
    for (let i = 0; i < 5; i += 1) {
      builder.box(4.4, y, -23.0 + i * 0.7, 4.75, y + 0.15, -22.6 + i * 0.7, {
        tile: "dirt",
        uv: "cell",
        cell: 5,
        hint: { k: 1.4 },
        skip: ["bottom"],
      });
    }
  }
  for (const z of [-23.2, -19.55]) {
    builder.box(4.3, y0, z, 4.8, y0 + 2.0, z + 0.05, {
      tile: "wood",
      skip: ["bottom"],
    });
  }
  world.box(4.3, y0, -23.2, 4.8, y0 + 2.0, -19.5, { house: room.hi });
  // a table in the middle, stools and cups (the stools and cups are loose)
  builder.box(0.2, y0 + 0.78, -20.6, 2.2, y0 + 0.86, -19.2, {
    tiles: { top: "planks", side: "wood" },
  });
  for (const [x, z] of [
    [0.3, -20.5],
    [2.1, -20.5],
    [0.3, -19.3],
    [2.1, -19.3],
  ]) {
    builder.box(x - 0.05, y0, z - 0.05, x + 0.05, y0 + 0.78, z + 0.05, {
      tile: "wood",
      skip: ["bottom", "top"],
    });
  }
  world.box(0.2, y0, -20.6, 2.2, y0 + 0.86, -19.2, { house: room.hi });
  for (const [x, z] of [
    [-0.35, -19.9],
    [2.75, -19.9],
    [1.2, -21.15],
  ]) {
    props.push({ kind: "stool", x, y: y0, z });
  }
  for (const [x, z] of [
    [0.7, -19.9],
    [1.3, -19.6],
    [1.8, -20.2],
  ]) {
    props.push({ kind: "cup", x, y: y0 + 0.86, z });
  }
  // flour sacks in the corner, a barrel by the door
  for (const [x, y, z] of [
    [-1.45, 0, -23.35],
    [-0.75, 0, -23.35],
    [-1.1, 0.42, -23.3],
    [-1.5, 0, -22.65],
  ]) {
    props.push({ kind: "sack", x, y: y0 + y, z });
  }
  props.push({ kind: "barrel", x: 3.9, y: y0, z: -18.1 });
  props.push({ kind: "pot", x: -2.35, y: y0, z: -17.9 });
  // a mat inside the door and two lanterns hanging from the beams
  decals.patch(
    [0.7, y0 + 0.012, -17.45],
    [2.6, y0 + 0.012, -17.45],
    [2.6, y0 + 0.012, -18.9],
    [0.7, y0 + 0.012, -18.9],
    { tile: "rug", nu: 1, nv: 1, uRep: 1, vRep: 1, want: [0, 1, 0] }
  );
  for (const [x, z] of [
    [-0.2, -20.6],
    [3.0, -20.6],
  ]) {
    builder.box(
      x - 0.015,
      y1 - 0.75,
      z - 0.015,
      x + 0.015,
      y1 - 0.2,
      z + 0.015,
      {
        tile: "iron",
      }
    );
    lanternGlass(builder, x, z, y1 - 1.1, y1 - 0.8, 0.14, 0.17, {
      uRep: 4,
      vRep: 1,
    });
    builder.prism(x, z, y1 - 0.8, y1 - 0.7, 0.2, 0.02, 4, {
      tile: "iron",
      a0: Math.PI / 4,
    });
    pushLight(room.lights, [x, y1 - 0.95, z], "#ffd08a", 1.15, 5.2);
  }
}

// Tam's cottage: a fireplace, a quilted bed, a bookshelf, a table and two chairs, a chest, a rug
export function furnishCottage(
  builder: Builder,
  decals: Builder,
  world: World,
  room: HouseRoom,
  fires: FireSpot[],
  props: PropDef[]
) {
  const { y0, y1 } = room,
    wallX = room.x0;
  // fireplace on the west wall: hearth, pillars, mantel, chimney breast, a brick back, logs and fire
  builder.box(wallX, y0, -21.25, wallX + 0.95, y0 + 0.1, -18.75, {
    tile: "stone",
    skip: ["bottom"],
  });
  for (const [za, zb] of [
    [-21.0, -20.5],
    [-19.5, -19.0],
  ]) {
    builder.box(wallX, y0 + 0.1, za, wallX + 0.6, y0 + 1.15, zb, {
      tile: "stone",
      skip: ["bottom"],
    });
  }
  builder.box(wallX, y0 + 1.15, -21.15, wallX + 0.75, y0 + 1.3, -18.85, {
    tile: "wood",
  });
  builder.box(wallX, y0 + 1.3, -20.95, wallX + 0.5, y1, -19.05, {
    tile: "stone",
    skip: ["bottom", "top"],
  });
  builder.patch(
    [wallX + 0.02, y0 + 0.1, -20.5],
    [wallX + 0.02, y0 + 0.1, -19.5],
    [wallX + 0.02, y0 + 1.15, -19.5],
    [wallX + 0.02, y0 + 1.15, -20.5],
    {
      tile: "brick",
      nu: 1,
      nv: 1,
      uRep: 0.8,
      vRep: 1,
      want: [1, 0, 0],
      hint: { k: 0.7 },
    }
  );
  builder.patch(
    [wallX, y0 + 1.15, -20.5],
    [wallX + 0.6, y0 + 1.15, -20.5],
    [wallX + 0.6, y0 + 1.15, -19.5],
    [wallX, y0 + 1.15, -19.5],
    {
      tile: "stone",
      nu: 1,
      nv: 1,
      uRep: 0.5,
      vRep: 0.5,
      want: [0, -1, 0],
      hint: { k: 0.6 },
    }
  );
  for (const [z, angle] of [
    [-20.15, 0.3],
    [-19.85, -0.3],
  ]) {
    builder.prism(wallX + 0.32, z, y0 + 0.1, y0 + 0.22, 0.07, 0.07, 5, {
      tile: "bark",
      a0: angle,
    });
  }
  fires.push({
    p: [wallX + 0.3, y0 + 0.12, -20.0],
    w: 0.85,
    h: 0.7,
    dir: [1, 0, 0],
  });
  world.box(wallX, y0, -21.0, wallX + 0.6, y1, -19.0, { house: room.hi });
  pushLight(room.lights, [wallX + 0.9, y0 + 0.6, -20.0], "#ff7a2a", 1.9, 5.5);
  // the bed in the north-east corner
  builder.box(-9.6, y0, -22.8, -7.2, y0 + 0.4, -20.7, {
    tile: "wood",
    skip: ["bottom"],
  });
  builder.box(-9.55, y0 + 0.4, -22.7, -7.25, y0 + 0.58, -20.75, {
    tiles: { top: "quilt", side: "quilt" },
    skip: ["bottom"],
  });
  builder.box(-9.35, y0 + 0.58, -22.65, -7.45, y0 + 0.72, -22.15, {
    tile: "sail",
    skip: ["bottom"],
    hint: { k: 1.1 },
  });
  builder.box(-9.6, y0, -22.8, -7.2, y0 + 1.05, -22.66, {
    tile: "wood",
    skip: ["bottom"],
  });
  world.box(-9.6, y0, -22.8, -7.2, y0 + 0.58, -20.7, { house: room.hi });
  // chest at the foot of the bed
  solidBox(builder, world, -9.2, y0, -20.55, -7.8, y0 + 0.5, -20.0, {
    tiles: { top: "wood", side: "crate" },
    uv: "cell",
    cell: 9,
    skip: ["bottom"],
    house: room.hi,
  });
  // a bookshelf on the north wall
  solidBox(builder, world, -12.9, y0, -22.8, -10.9, y0 + 2.0, -22.42, {
    tiles: { s: "books", side: "wood", top: "wood" },
    uv: "cell",
    cell: 9,
    skip: ["bottom"],
    house: room.hi,
  });
  // a table with a candle, two chairs, cups; a rug underneath
  decals.patch(
    [-13.0, y0 + 0.012, -18.4],
    [-9.6, y0 + 0.012, -18.4],
    [-9.6, y0 + 0.012, -21.0],
    [-13.0, y0 + 0.012, -21.0],
    { tile: "rug", nu: 1, nv: 1, uRep: 1, vRep: 1, want: [0, 1, 0] }
  );
  builder.box(-11.9, y0 + 0.76, -20.3, -10.3, y0 + 0.84, -19.3, {
    tiles: { top: "planks", side: "wood" },
  });
  for (const [x, z] of [
    [-11.8, -20.2],
    [-10.4, -20.2],
    [-11.8, -19.4],
    [-10.4, -19.4],
  ]) {
    builder.box(x - 0.05, y0, z - 0.05, x + 0.05, y0 + 0.76, z + 0.05, {
      tile: "wood",
      skip: ["bottom", "top"],
    });
  }
  world.box(-11.9, y0, -20.3, -10.3, y0 + 0.84, -19.3, { house: room.hi });
  builder.prism(-11.1, -19.8, y0 + 0.84, y0 + 0.98, 0.035, 0.035, 5, {
    tile: "sail",
    hint: { k: 1.2 },
  });
  builder.prism(-11.1, -19.8, y0 + 0.98, y0 + 1.03, 0.012, 0.0, 4, {
    tile: "lamp",
    hint: { mode: 2, k: 1.8 },
  });
  pushLight(room.lights, [-11.1, y0 + 1.15, -19.8], "#ffcc80", 0.9, 3.8);
  props.push(
    { kind: "chair", x: -12.45, y: y0, z: -19.8, rot: Math.PI / 2 },
    { kind: "chair", x: -9.75, y: y0, z: -19.8, rot: -Math.PI / 2 }
  );
  for (const [x, z] of [
    [-11.5, -19.6],
    [-10.7, -20.0],
  ]) {
    props.push({ kind: "cup", x, y: y0 + 0.84, z });
  }
  for (const [x, z] of [
    [-13.9, -21.9],
    [-13.5, -22.35],
  ]) {
    props.push({ kind: "pot", x, y: y0, z });
  }
  props.push({ kind: "crate", x: -7.65, y: y0, z: -18.0, s: 0.6 });
}
