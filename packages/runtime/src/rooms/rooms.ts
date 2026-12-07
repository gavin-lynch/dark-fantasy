// Rooms: the camera's way in, walls and roofs that fade, a name card. Each room
// is a volume in one VolumeField: its weight swells as you walk in through the
// door (its doors still glow through when you stand near them outside); the
// walls and roof fade out when the camera is behind them (or the sight line
// crosses the house), the knight's colours lift out of the gloom, and the
// room's or valley-place's name shows on a card off the enter edge.

import { damp } from "@df/core/math/scalar.ts";
import { uniforms } from "@df/render/material/uniforms.ts";
import { smoothstep as smooth } from "@df/core/math/scalar.ts";
import type { Volume } from "@df/core/volumes/volumes.ts";
import { crosses, VolumeField } from "@df/core/volumes/volumes.ts";
import type { World } from "@df/sim/world.ts";
import * as THREE from "three";
import type { makeHero } from "../hero/hero.ts";
import { tintHero } from "../hero/hero.ts";

// the slice of the level rooms reads, typed structurally (the game's buildLevel
// result satisfies it)
interface RoomsLevel {
  regions: Array<{
    x0: number;
    x1: number;
    z0: number;
    z1: number;
    y0?: number;
    name: string;
  }>;
  rooms: World["rooms"];
}

/** Where rooms reports the room the subject is in and how far in (0 to 1); a camera policy reads it. */
export interface RoomFocus {
  room: { yaw?: number; hi?: number } | null;
  roomW: number;
}

/** The slice of game state rooms reads and writes. */
export interface RoomsGameStatus {
  mode: string;
  area?: { text: string; t: number } | null;
}

/** Everything in main.ts the rooms system needs, passed in explicitly. */
export interface RoomsDeps {
  state: RoomsGameStatus;
  level: RoomsLevel;
  player: { pos: THREE.Vector3; hero: ReturnType<typeof makeHero> };
  camera: THREE.PerspectiveCamera;
  focus: RoomFocus;
}

type WorldRoom = RoomsLevel["rooms"][number];
/** the fade group of each of a room's walls and its roof */
interface RoomFadeIds {
  s: number;
  n: number;
  e: number;
  w: number;
  roof: number;
  [face: string]: number;
}
/** a doorway, by its centre (the glow reaches out from it) */
interface RoomDoor {
  center: number[];
  noPhys?: boolean;
  [key: string]: unknown;
}
/** the house's outer footprint and roof top: the bulk that blocks sight lines */
interface RoomOuter {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  top?: number;
}
type RoomPlane = NonNullable<WorldRoom["planes"]>[number];
/** a box room fades by its box faces; a round room by its own planes about its centre */
type RoomShape =
  | { round?: undefined; planes?: undefined }
  | { round: { x: number; z: number; r: number }; planes: RoomPlane[] };
/** a room as the level's builders make it: every one has these */
type Room = WorldRoom &
  RoomShape & {
    x0: number;
    x1: number;
    z0: number;
    z1: number;
    y0: number;
    y1: number;
    name: string;
    doors: RoomDoor[];
    outer: RoomOuter;
    ids: RoomFadeIds;
  };

function assertBuilt(room: WorldRoom): asserts room is Room {
  const { x0, x1, z0, z1, y0, y1, name, doors, outer, ids, planes, round } =
    room;
  if (
    typeof x0 !== "number" ||
    typeof x1 !== "number" ||
    typeof z0 !== "number" ||
    typeof z1 !== "number" ||
    typeof y0 !== "number" ||
    typeof y1 !== "number" ||
    typeof name !== "string" ||
    !doors?.every((door) => Array.isArray(door.center)) ||
    !outer ||
    !ids ||
    (planes !== undefined && round === undefined)
  ) {
    throw new Error(`rooms: ${name ?? "a room"} is missing its built fields`);
  }
}

/** a room as a volume: its floor plan (a little below the floor, so a step
 * down still counts), the room itself, and the house's bulk for sight lines */
interface RoomVolume extends Volume {
  room: Room;
  bulk: Volume;
}

export function createRooms(deps: RoomsDeps) {
  const { state, level, player, camera, focus } = deps;
  const roomVolumes: RoomVolume[] = level.rooms.map((room) => {
    assertBuilt(room);
    return {
      x0: room.x0,
      x1: room.x1,
      z0: room.z0,
      z1: room.z1,
      round: room.round,
      y0: room.y0 - 0.6,
      y1: room.y1,
      room,
      bulk: {
        x0: room.outer.x0,
        x1: room.outer.x1,
        z0: room.outer.z0,
        z1: room.outer.z1,
        y0: 1,
        y1: room.outer.top,
      },
    };
  });
  const roomField = new VolumeField(roomVolumes, (v, pos) =>
    doorGlow(v.room, pos)
  );

  function fadeTo(id: number, target: number, dt: number) {
    const v = uniforms.uFade.value,
      rate = damp(target > v[id] ? 7 : 4, dt);
    v[id] += (target - v[id]) * rate;
    if (v[id] < 0.01) {
      v[id] = 0;
    }
  }

  // outside a room, its doors still glow through when you stand near them
  function doorGlow(room: Room, pos: { x: number; z: number }) {
    let glow = 0;
    for (const door of room.doors) {
      glow = Math.max(
        glow,
        (1 -
          smooth(
            0.25,
            1.7,
            Math.hypot(pos.x - door.center[0], pos.z - door.center[2])
          )) *
          0.55
      );
    }
    return glow;
  }

  // which faces of a room the camera is beyond: the box faces, or a round room by its own planes
  function beyondFaces(
    room: Room,
    camPos: { z: number; x: number },
    outer: RoomOuter
  ) {
    let beyond: Record<string, boolean> = {
      s: camPos.z > outer.z1 - 0.05,
      n: camPos.z < outer.z0 + 0.05,
      e: camPos.x > outer.x1 - 0.05,
      w: camPos.x < outer.x0 + 0.05,
    };
    if (room.planes) {
      beyond = {};
      for (const plane of room.planes) {
        if (
          (camPos.x - room.round.x) * plane.n[0] +
            (camPos.z - room.round.z) * plane.n[1] >
          plane.d
        ) {
          beyond[plane.f] = true;
        }
      }
    }
    return beyond;
  }

  // fade a room's walls and roof out when the camera is behind them (or something blocks the view in)
  function fadeRoom(
    volume: RoomVolume,
    weight: number,
    camPos: THREE.Vector3,
    head: THREE.Vector3,
    dt: number
  ) {
    const r = volume.room,
      roofFade = smooth(0.08, 0.6, weight),
      wallFade = smooth(0.55, 0.92, weight),
      occl = weight < 0.3 && crosses(volume.bulk, camPos, head),
      beyond = beyondFaces(r, camPos, r.outer);
    for (const face of ["s", "n", "e", "w"]) {
      fadeTo(
        r.ids[face],
        beyond[face] ? Math.max(wallFade, occl ? 0.7 : 0) : 0,
        dt
      );
    }
    fadeTo(r.ids.roof, Math.max(roofFade, occl ? 0.7 : 0), dt);
  }

  // the valley's named places get a card too: the regions are trigger
  // volumes, and the card rides the enter edge. y0 is a floor line where
  // one matters (the bridge reads only from on top of it); a region with-
  // out one is a ground footprint, which is exactly what a valley place is
  const regionField = new VolumeField(level.regions);

  function regionCard(pos: THREE.Vector3) {
    const { entered } = regionField.update(pos);
    const reg = entered[0] ?? null;
    if (reg && state.mode === "play" && !state.area) {
      state.area = { text: reg.name, t: 2.8 };
    }
  }

  function updateRooms(dt: number) {
    const { pos } = player,
      head = pos.clone().add(new THREE.Vector3(0, 1.1, 0)),
      camPos = camera.position;
    const { entered, best, bestW } = roomField.update(pos, dt);
    for (const v of entered) {
      if (state.mode === "play") {
        state.area = { text: v.room.name, t: 2.8 };
      }
    }
    roomVolumes.forEach((v, i) => {
      fadeRoom(v, roomField.w[i], camPos, head, dt);
    });
    focus.room = (best?.room ?? null) as RoomFocus["room"];
    focus.roomW = bestW;
    if (!best || bestW < 0.5) {
      regionCard(pos);
    }
    tintHero(
      player.hero,
      1.08 - 0.1 * bestW,
      1.0 - 0.16 * bestW,
      0.92 - 0.26 * bestW
    );
  }

  return { updateRooms };
}
