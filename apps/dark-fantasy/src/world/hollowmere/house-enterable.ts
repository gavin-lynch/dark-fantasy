// enterable(): the shared front door for every house you can walk into. It lays the walls face by
// face (windows and doors cut as their own cells), puts the gabled roof and chimney over the room,
// and registers the room so the camera can fade its walls out when you're inside.
import type { Site } from "@df/runtime/world/site.ts";
import { rectFaces } from "@df/core/math/frames.ts";
import { solidBox } from "@df/runtime/world/solid.ts";
import * as THREE from "three";
import type { Builder } from "@df/render/mesh/builder.ts";
import type { World } from "@df/sim/world.ts";
import { fadeIds } from "@df/runtime/rooms/kit.ts";
import type { EnterableOpts, House, HouseRoom } from "./houses.ts";
import { wallFace, houseRoof } from "./houses.ts";

export function enterable(
  builder: Builder,
  world: World,
  chimneys: Site["chimneys"],
  opts: EnterableOpts
) {
  const {
    x0,
    z0,
    x1,
    z1,
    wallH = 3.0,
    rise = 1.7,
    open = {},
    hi: houseId,
    chimney: chimneySpec,
  } = opts;
  const thick = 0.2,
    base = 1.0,
    y0 = base + 0.32,
    y1 = y0 + wallH,
    ids = fadeIds(houseId);
  builder.fadeId = 0;
  solidBox(
    builder,
    world,
    x0 - 0.12,
    base - 1.6,
    z0 - 0.12,
    x1 + 0.12,
    y0,
    z1 + 0.12,
    {
      tiles: { top: "planks", side: "stone" },
      skip: ["bottom"],
      house: houseId,
    }
  );
  const rows = [0.8, 1.25, wallH - 2.05],
    doorH = rows[0] + rows[1];
  const faces = rectFaces(x0, z0, x1, z1, y0);
  const house: House = {
    B: builder,
    W: world,
    chimneys,
    T: thick,
    base,
    y0,
    y1,
    rows,
    doorH,
    ids,
    hi: houseId,
    x0,
    z0,
    x1,
    z1,
    windows: [],
    doors: [],
  };
  for (const [faceKey, face] of Object.entries(faces)) {
    wallFace(house, faceKey, face, open);
  }
  houseRoof(house, opts, rise, chimneySpec);
  builder.fadeId = 0;
  const room: HouseRoom = {
    hi: houseId,
    name: opts.name,
    x0: x0 + thick,
    z0: z0 + thick,
    x1: x1 - thick,
    z1: z1 - thick,
    y0,
    y1,
    yaw: opts.yaw ?? 0.45,
    ids,
    windows: house.windows,
    doors: house.doors,
    lights: [],
    amb: new THREE.Color(opts.amb ?? "#4a4250"),
    outer: { x0, z0, x1, z1, top: y1 + rise },
    w: 0,
  };
  world.rooms.push(room);
  return room;
}
