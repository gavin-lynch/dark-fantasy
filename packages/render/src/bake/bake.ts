// Baking: light per vertex. The key light (with shadows), the sky, a fill, the ground bounce, and the
// pools round every point light. Indoors: the room's ambient, its own lights, and the light through
// its windows; corners darken with ambient occlusion. bake() walks a finished Builder and multiplies
// its vertex colours by all of that. What the light IS (a moonlit dusk, a dawn) is the caller's
// BakeLight; the world is anything that answers the few queries below.

import type { BufferGeometry, Material, Vector3, Vector3Like } from "three";
import { Mesh } from "three";
import type { Builder } from "../mesh/builder.ts";
import { add, dot, len, mul, norm, sub } from "@df/core/math/vec3.ts";
import { smoothstep } from "@df/core/math/scalar.ts";
import { clamp } from "@df/core/math/scalar.ts";
import type { CollBox, PointLight, Room } from "@df/core/world/data.ts";
import type { RGB } from "@df/core/env/env.ts";

type Vec = readonly number[];
/** what the bake reads of the world: occluders, rooms, point lights, ground height and shadow */
export interface BakeWorld {
  boxes: readonly CollBox[];
  rooms: readonly Room[];
  lights: readonly PointLight[];
  H: (x: number, z: number) => number;
  sunlit: (point: readonly number[]) => boolean;
}

/** the light the bake lights by: key (sun or moon), sky, fill, the ground bounce, and the
 * light a window lets in (its colour, strength, and reach) */
export interface BakeLight {
  sun: RGB;
  sunK: number;
  sky: RGB;
  skyK: number;
  fillDir: Vector3Like;
  fill: RGB;
  fillK: number;
  bounce: RGB;
  bounceK: number;
  window: { col: RGB; k: number; r: number };
}

// ---------- baking: light per vertex ----------
// Moonlight (with shadows), the night sky, a violet fill from the south, and the warm pools round every
// lantern, brazier and torch (W.lights). Indoors: the room's own fires and candles, a little moonlight
// through the windows.
// ambient occlusion from the boxes the point sits on top of: the ground gets darker against walls
function boxAo(ao0: number, world: Pick<BakeWorld, "boxes">, pos: Vec) {
  let occlusion = ao0;
  for (const box of world.boxes) {
    if (box.y1 < pos[1] + 0.3 || box.y0 > pos[1] + 0.2) {
      continue;
    }
    const dx = Math.max(box.x0 - pos[0], 0, pos[0] - box.x1),
      dz = Math.max(box.z0 - pos[2], 0, pos[2] - box.z1);
    if (dx > 1.4 || dz > 1.4) {
      continue;
    }
    const dist = Math.hypot(dx, dz);
    if (dist < 1.4) {
      occlusion *= 0.7 + 0.3 * smoothstep(0, 1.4, dist);
    }
  }
  return occlusion;
}
// walls get darker toward the ground, the ground darker against walls, foliage darker low down
function vertexAo(
  world: Pick<BakeWorld, "H" | "boxes">,
  pos: Vec,
  normal: Vec,
  mode: number
) {
  let occlusion = 1;
  if (Math.abs(normal[1]) < 0.6) {
    occlusion *=
      0.68 + 0.32 * smoothstep(0, 1.3, pos[1] - world.H(pos[0], pos[2]));
  }
  if (normal[1] > 0.6) {
    occlusion = boxAo(occlusion, world, pos);
  }
  if (mode === 1) {
    occlusion *=
      0.8 + 0.25 * clamp((pos[1] - world.H(pos[0], pos[2])) / 4, 0, 1);
  }
  return occlusion;
}
// the room the point is inside, if any
function roomAt(world: Pick<BakeWorld, "rooms">, pos: Vec) {
  return world.rooms.find(
    (room) =>
      pos[0] > room.x0 - 0.06 &&
      pos[0] < room.x1 + 0.06 &&
      pos[2] > room.z0 - 0.06 &&
      pos[2] < room.z1 + 0.06 &&
      pos[1] > room.y0 - 0.1 &&
      pos[1] < room.y1 + 0.06
  );
}
// light indoors: the room's ambient, its fires and candles, a little moonlight through the windows, the sun
function roomLight(
  room: Room,
  pos: Vec,
  normal: Vec,
  occlusion: number,
  sunAmt: number,
  light: BakeLight
) {
  const color = [room.amb.r, room.amb.g, room.amb.b].map(
    (chan) => chan * (0.8 + 0.2 * normal[1]) * occlusion
  );
  for (const lamp of room.lights) {
    const toLight = sub(lamp.p, pos),
      dist = len(toLight) || 1e-3,
      att = Math.max(0, 1 - dist / lamp.r) ** 2,
      lightNdl = Math.max(0, dot(normal, mul(toLight, 1 / dist))) * 0.8 + 0.2;
    color[0] += lamp.col.r * lamp.k * att * lightNdl;
    color[1] += lamp.col.g * lamp.k * att * lightNdl;
    color[2] += lamp.col.b * lamp.k * att * lightNdl;
  }
  for (const win of room.windows) {
    const toWin = sub(win.p, pos),
      dist = len(toWin) || 1e-3,
      att = Math.max(0, 1 - dist / light.window.r) ** 2,
      face = Math.max(0, dot(normal, mul(toWin, 1 / dist)));
    const winK =
      light.window.k *
      att *
      (0.3 + 0.7 * face) *
      (dot(mul(toWin, -1 / dist), win.n) > -0.2 ? 1 : 0.3);
    color[0] += light.window.col.r * winK;
    color[1] += light.window.col.g * winK;
    color[2] += light.window.col.b * winK;
  }
  return color.map(
    (chan, chanIdx) =>
      chan + light.sun[(["r", "g", "b"] as const)[chanIdx]] * sunAmt * 0.9
  );
}
// the warm pools round the lanterns, braziers and torches
function addPointLights(
  color: number[],
  world: Pick<BakeWorld, "lights">,
  pos: Vec,
  normal: Vec
) {
  for (const lamp of world.lights) {
    const dx = lamp.p[0] - pos[0],
      dy = lamp.p[1] - pos[1],
      dz = lamp.p[2] - pos[2];
    if (Math.abs(dx) > lamp.r || Math.abs(dz) > lamp.r) {
      continue;
    }
    const dist = Math.hypot(dx, dy, dz) || 1e-3;
    if (dist > lamp.r) {
      continue;
    }
    const att = (1 - dist / lamp.r) ** 2,
      facing =
        Math.max(0, (normal[0] * dx + normal[1] * dy + normal[2] * dz) / dist) *
          0.85 +
        0.15;
    color[0] += lamp.col.r * lamp.k * att * facing;
    color[1] += lamp.col.g * lamp.k * att * facing;
    color[2] += lamp.col.b * lamp.k * att * facing;
  }
}
// light outdoors: sky, sun, the violet fill, the bounce, and the lantern pools
function openLight(
  world: Pick<BakeWorld, "lights">,
  pos: Vec,
  normal: Vec,
  amb: number,
  occlusion: number,
  sunAmt: number,
  light: BakeLight
) {
  const { sky } = light;
  const fill =
    Math.max(
      0,
      dot(normal, [light.fillDir.x, light.fillDir.y, light.fillDir.z])
    ) * light.fillK;
  const bounce =
    Math.max(0, -normal[1]) * light.bounceK +
    Math.max(0, 1 - Math.abs(normal[1])) * light.bounceK * 0.5;
  const color = [0, 1, 2].map((chanIdx) => {
    const chan = (["r", "g", "b"] as const)[chanIdx];
    return (
      sky[chan] * amb +
      light.sun[chan] * sunAmt * (0.75 + 0.25 * occlusion) +
      light.fill[chan] * fill +
      light.bounce[chan] * bounce
    );
  });
  addPointLights(color, world, pos, normal);
  return color;
}
// the baked light at one (position, normal, mode)
function lightAt(
  world: BakeWorld,
  pos: Vec,
  normal: Vec,
  mode: number,
  light: BakeLight,
  sun: Vector3Like
) {
  const ndl = Math.max(0, dot(normal, [sun.x, sun.y, sun.z]));
  const lit = ndl > 0 && world.sunlit(add(pos, mul(normal, 0.06)));
  const sunAmt = ndl * (lit ? 1 : 0) * light.sunK;
  const occlusion = vertexAo(world, pos, normal, mode);
  const amb = light.skyK * (0.72 + 0.28 * normal[1]) * occlusion;
  const room = roomAt(world, pos);
  return room
    ? roomLight(room, pos, normal, occlusion, sunAmt, light)
    : openLight(world, pos, normal, amb, occlusion, sunAmt, light);
}
export function bake(
  builder: Builder,
  world: BakeWorld,
  light: BakeLight,
  sun: Vector3
): Float32Array {
  const { positions, normals, hints } = builder,
    out = new Float32Array(positions.length);
  const cache = new Map<string, number[]>();
  for (let v = 0; v < positions.length / 3; v += 1) {
    const pos = [positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]];
    let normal = [normals[v * 3], normals[v * 3 + 1], normals[v * 3 + 2]];
    const mode = hints[v * 2],
      shade = hints[v * 2 + 1];
    if (mode === 2) {
      out[v * 3] = shade;
      out[v * 3 + 1] = shade;
      out[v * 3 + 2] = shade;
      continue;
    }
    if (mode === 1) {
      normal = norm([normal[0] * 0.25, 1, normal[2] * 0.25]); // foliage: lit like a soft blob
    }
    const key =
      pos.map((q) => Math.round(q * 50)).join(",") +
      "|" +
      normal.map((q) => Math.round(q * 20)).join(",") +
      "|" +
      mode;
    let color = cache.get(key);
    if (!color) {
      color = lightAt(world, pos, normal, mode, light, sun);
      cache.set(key, color);
    }
    out[v * 3] = color[0] * shade;
    out[v * 3 + 1] = color[1] * shade;
    out[v * 3 + 2] = color[2] * shade;
  }
  return out;
}

/** a world with nothing in the way: every point sunlit, no ground, no rooms, only its lights (the far lands' bake) */
export const openSky = (lights: readonly PointLight[]): BakeWorld => ({
  sunlit: () => true,
  H: () => -1e9,
  boxes: [],
  rooms: [],
  lights,
});

/** a builder's geometry lit by the bake, as a static mesh (its matrix never recomputed) */
export function bakedMesh<M extends Material | Material[]>(
  builder: Builder,
  world: BakeWorld,
  light: BakeLight,
  sun: Vector3,
  material: M
): Mesh<BufferGeometry, M> {
  const mesh = new Mesh(
    builder.geometry({ colors: bake(builder, world, light, sun) }),
    material
  );
  mesh.matrixAutoUpdate = false;
  return mesh;
}
