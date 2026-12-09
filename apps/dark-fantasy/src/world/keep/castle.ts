// Blackspire Keep on its crag: the curtain walls, the four battered corner towers with their verdigris
// spire and flag, the gatehouse with its portcullis, the west gate out over the gorge with the great
// bridge coming straight in, the grand stairs inside each side wall, the open belfry (the bell itself is
// keep.ts's), and the courtyard with its well, braziers, cart, hay, weapon rack, training dummy and
// statues. KEEP (content/heights.ts) is the keep's footprint; the parts
// (castle-curtain, -towers, -gates, -court, -stair) all read it.
import type { Site } from "@df/runtime/world/site.ts";
import { deco2 } from "../shared/masonry.ts";
import { solids } from "@df/runtime/world/solid.ts";
import * as THREE from "three";
import { KEEP, KEEP_Y } from "../../content/heights.ts";
import type { FireSpot } from "../shared/types.ts";
import { castleStair } from "./castle-stair.ts";
import { cButtress, cEdge, cParapet, cWalls } from "./castle-curtain.ts";
import { cBell, cTowers } from "./castle-towers.ts";
import { cGate, cWest } from "./castle-gates.ts";
import { cCourt } from "./castle-court.ts";

// ---------- Blackspire Keep ----------
// On the crag top: curtain walls 48 x 42 m round a courtyard, machicolated and buttressed, with a wall-walk all
// the way round behind a parapet; a round tower at each corner under a tall verdigris spire with a flag; a great
// gatehouse with a pointed arch and the portcullis drawn up; two grand stairs up to the wall-walk; a bell tower
// whose cracked bell still hangs in its belfry; and the keep, 24 x 21 m and 24 m to its battlements, with
// corner turrets, a spire tower and a rose window. Its ground floor is the great hall (see keepHall), shut
// behind a pair of great doors until the shards are found.
// what every part of the keep builds with: the site's builders and world, the footprint, the wall top, and the
// two stone makers (cast: solid castle masonry; deco: trim that isn't solid)
function castleBase(site: Site, fires: FireSpot[]) {
  const { level: builder, twoSided, decals, world } = site;
  const { X: halfWidth, ZS: southZ, ZN: northZ, T: wallThick } = KEEP,
    top = KEEP_Y + 10;
  const cast = solids(builder, world, {
    tiles: { side: "castle", top: "castleTop", bottom: "castleTop" },
    scale: 3,
    skip: ["bottom"],
  });
  const deco = (
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    scale = 2
  ) => deco2(builder, x0, y0, z0, x1, y1, z1, scale);
  return {
    site,
    builder,
    twoSided,
    decals,
    world,
    halfWidth,
    southZ,
    northZ,
    wallThick,
    top,
    cast,
    deco,
    fires,
  };
}
export type CastleBase = ReturnType<typeof castleBase>;
export type CastleCtx = CastleBase & ReturnType<typeof cWalls>;

export function castle(site: Site, fires: FireSpot[]) {
  const base = castleBase(site, fires);
  const c: CastleCtx = { ...base, ...cWalls(base) };
  cEdge(c);
  cParapet(c);
  cButtress(c);
  cTowers(c);
  cGate(c);
  cWest(c);
  // --- the grand stairs: two flights and a landing inside each side wall, with a parapet on the open side ---
  for (const side of [-1, 1]) {
    castleStair(c.builder, c.world, c.decals, fires, side);
  }
  const { bcx, bcz } = cBell(c);
  const { wellX, wellZ } = cCourt(c);
  return {
    wallTop: c.top,
    wellTop: [wellX, KEEP_Y + 0.8, wellZ],
    bell: new THREE.Vector3(bcx, KEEP_Y + 21.9, bcz),
  };
}
