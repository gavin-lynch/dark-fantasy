// The Stargazer's Tower: an old round tower standing in the shallows below the mill terrace, reached by an arched
// stone bridge from the terrace's edge to a landing at its door, where Osric the Stargazer practises his magic in
// the open. Unlike the timber houses it's an eight-sided stone drum on a tall foundation rising out of the water,
// ringed by a ledge, buttressed, with
// tall glowing lancets; a narrower upper drum leans a little on top of it, ringed by a wooden balcony with a brass
// telescope trained on the moon, under a tall plum roof whose tip bends over crooked, a crescent-moon vane on top.
// Glowing crystals crowd its ledge. You can walk in: flagstones, a beamed ceiling, bookcases, a potion
// shelf, a desk under the window with an open book and candles, a cauldron over a fire, a crystal ball, a ladder up
// to a hatch. Its walls fade like the cottages' when the camera looks in (fade groups 16-20, room hi 3). The moving
// magic (the rune circle, orbiting orbs, floating books, the orrery, the cauldron's glow) is magic.ts's.
import {
  ball,
  bookcases,
  cauldron,
  ceiling,
  desk,
  floorAndWalls,
  ladder,
  potions,
  rug,
} from "./interior.ts";
import {
  balcony,
  colliders,
  door,
  lancets,
  lowerDrum,
  roof,
  stringCourse,
  telescope,
  upperDrum,
} from "./shell.ts";
import {
  arches,
  crystalsOnLedge,
  foundation,
  landing,
  parapets,
  towerBridge,
} from "./approach.ts";
import type { TowerDeps } from "./frame.ts";
import { towerFrame } from "./frame.ts";
import * as THREE from "three";
import { lerp3 } from "@df/core/math/vec3.ts";
import { turn } from "@df/core/math/ring.ts";

export function wizardTower(deps: TowerDeps) {
  const frame = towerFrame(deps);
  const {
    world,
    towerX,
    towerZ,
    outerR,
    floorY,
    ceilY,
    deckY,
    cornerAt,
    DOOR,
    doorH,
    room,
    PIERS,
    osric,
    upperTopR,
    ucx,
    ucz,
    apex,
    crystals,
    bottles,
    cauldronAt,
    cauldronY,
    ballAt,
  } = frame;
  foundation(frame);
  towerBridge(frame);
  arches(frame);
  landing(frame);
  parapets(frame);
  lowerDrum(frame);
  door(frame);
  lancets(frame);
  stringCourse(frame);
  upperDrum(frame);
  balcony(frame);
  telescope(frame);
  roof(frame);
  crystalsOnLedge(frame);
  floorAndWalls(frame);
  ceiling(frame);
  bookcases(frame);
  potions(frame);
  desk(frame);
  cauldron(frame);
  ball(frame);
  ladder(frame);
  rug(frame);
  colliders(frame);
  world.rooms.push(room);
  return {
    room,
    y0: floorY,
    Y1: ceilY,
    osric,
    doorStar: (() => {
      const doorMid = lerp3(
        cornerAt(DOOR, outerR, floorY),
        cornerAt(DOOR + 1, outerR, floorY),
        0.5
      );
      return new THREE.Vector3(
        doorMid[0] - 0.05,
        floorY + doorH + 0.6,
        doorMid[2]
      );
    })(),
    centre: new THREE.Vector3(towerX + 0.3, floorY, towerZ),
    cauldron: new THREE.Vector3(cauldronAt[0], cauldronY + 0.6, cauldronAt[1]),
    ball: new THREE.Vector3(ballAt[0], floorY + 1.22, ballAt[1]),
    bottles,
    crystals,
    orrery: new THREE.Vector3(towerX + 1.1, ceilY - 0.8, towerZ + 0.9),
    windows: [0, 2, 4, 6].map((k) => {
      const theta = turn(k, 4) + Math.PI / 8;
      return {
        p: new THREE.Vector3(
          ucx + Math.cos(theta) * (upperTopR + 0.09),
          deckY - 1.9,
          ucz + Math.sin(theta) * (upperTopR + 0.09)
        ),
        n: new THREE.Vector3(Math.cos(theta), 0, Math.sin(theta)),
      };
    }),
    vane: new THREE.Vector3(apex[0], apex[1] + 1.4, apex[2]),
    bridge: new THREE.Vector3(towerX, floorY, (PIERS[0] + PIERS[1]) / 2 + 0.6), // the deck over the middle arch (a skull waits there)
  };
}
