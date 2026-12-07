// Rooms: the camera's way in, walls and roofs that fade, a name card. Each room
// is a volume in one VolumeField: its weight swells as you walk in through the
// door (its doors still glow through when you stand near them outside); the
// walls and roof fade out when the camera is behind them (or the sight line
// crosses the house), the knight's colours lift out of the gloom, and the
// room's or valley-place's name shows on a card off the enter edge.
import * as THREE from "three";
import { U } from "@df/engine/ps1.ts";
import type { World } from "@df/engine/world.ts";
import { tintHero } from "./hero.ts";
import type { makeHero } from "./hero.ts";
import { sm as smooth } from "@df/engine/v3.ts";
import type { Volume } from "@df/engine/volumes.ts";
import { VolumeField, crosses } from "@df/engine/volumes.ts";
import { damp } from "@df/engine/motion.ts";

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

type Room = RoomsLevel["rooms"][number];
/** a room as a volume: its floor plan (a little below the floor, so a step
 * down still counts), the room itself, and the house's bulk for sight lines */
interface RoomVolume extends Volume {
  room: Room;
  bulk: Volume;
}

export function createRooms(deps: RoomsDeps) {
  const { state, level, player, camera, focus } = deps;
  const roomVolumes: RoomVolume[] = level.rooms.map((r) => ({
    x0: r.x0,
    x1: r.x1,
    z0: r.z0,
    z1: r.z1,
    round: r.round,
    y0: r.y0 - 0.6,
    y1: r.y1,
    room: r,
    bulk: {
      x0: r.outer.x0,
      x1: r.outer.x1,
      z0: r.outer.z0,
      z1: r.outer.z1,
      y0: 1,
      y1: r.outer.top,
    },
  }));
  const roomField = new VolumeField(roomVolumes, (v, p) => doorGlow(v.room, p));

  function fadeTo(id, target, dt) {
    const v = U.uFade.value,
      k = damp(target > v[id] ? 7 : 4, dt);
    v[id] += (target - v[id]) * k;
    if (v[id] < 0.01) {
      v[id] = 0;
    }
  }

  // outside a room, its doors still glow through when you stand near them
  function doorGlow(r, p) {
    let w = 0;
    for (const d of r.doors) {
      w = Math.max(
        w,
        (1 -
          smooth(0.25, 1.7, Math.hypot(p.x - d.center[0], p.z - d.center[2]))) *
          0.55
      );
    }
    return w;
  }

  // which faces of a room the camera is beyond: the box faces, or a round room by its own planes
  function beyondFaces(r, c, O) {
    let beyond: Record<string, boolean> = {
      s: c.z > O.z1 - 0.05,
      n: c.z < O.z0 + 0.05,
      e: c.x > O.x1 - 0.05,
      w: c.x < O.x0 + 0.05,
    };
    if (r.planes) {
      beyond = {};
      for (const q of r.planes) {
        if ((c.x - r.round.x) * q.n[0] + (c.z - r.round.z) * q.n[1] > q.d) {
          beyond[q.f] = true;
        }
      }
    }
    return beyond;
  }

  // fade a room's walls and roof out when the camera is behind them (or something blocks the view in)
  function fadeRoom(v: RoomVolume, w: number, c, head, dt) {
    const r = v.room,
      fr = smooth(0.08, 0.6, w),
      fw = smooth(0.55, 0.92, w),
      occl = w < 0.3 && crosses(v.bulk, c, head),
      beyond = beyondFaces(r, c, r.outer);
    for (const f of ["s", "n", "e", "w"]) {
      fadeTo(r.ids[f], beyond[f] ? Math.max(fw, occl ? 0.7 : 0) : 0, dt);
    }
    fadeTo(r.ids.roof, Math.max(fr, occl ? 0.7 : 0), dt);
  }

  // the valley's named places get a card too: the regions are trigger
  // volumes, and the card rides the enter edge. y0 is a floor line where
  // one matters (the bridge reads only from on top of it); a region with-
  // out one is a ground footprint, which is exactly what a valley place is
  const regionField = new VolumeField(level.regions);

  function regionCard(p) {
    const { entered } = regionField.update(p);
    const reg = entered[0] ?? null;
    if (reg && state.mode === "play" && !state.area) {
      state.area = { text: reg.name, t: 2.8 };
    }
  }

  function updateRooms(dt) {
    const p = player.pos,
      head = p.clone().add(new THREE.Vector3(0, 1.1, 0)),
      c = camera.position;
    const { entered, best, bestW: bw } = roomField.update(p, dt);
    for (const v of entered) {
      if (state.mode === "play") {
        state.area = { text: v.room.name, t: 2.8 };
      }
    }
    roomVolumes.forEach((v, i) => {
      fadeRoom(v, roomField.w[i], c, head, dt);
    });
    focus.room = (best?.room ?? null) as RoomFocus["room"];
    focus.roomW = bw;
    if (!best || bw < 0.5) {
      regionCard(p);
    }
    tintHero(player.hero, 1.08 - 0.1 * bw, 1.0 - 0.16 * bw, 0.92 - 0.26 * bw);
  }

  return { updateRooms };
}
