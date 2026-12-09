// The village round the square: the cottages, the bakery and the tavern, and the signs hung by their
// doors. level.ts calls these first; the later passes stand things against them.
import type { Site } from "@df/runtime/world/site.ts";
import type { BuiltFire } from "../shared/types.ts";
import { enterable } from "./house-enterable.ts";
import { furnishCottage, furnishBakery } from "./house-furnish.ts";
import { house } from "../shared/structures.ts";
import { signDecal } from "../shared/furniture.ts";
import { halfTurn } from "@df/render/mesh/shapes.ts";

export function villageHouses(site: Site) {
  const { level, world } = site;
  // --- the village round the square ---
  const fires: BuiltFire[] = [];
  const cottage = enterable(level, world, site.chimneys, {
    hi: 0,
    name: "TAM'S COTTAGE",
    roof: "roofRed",
    x0: -15,
    z0: -23,
    x1: -7,
    z1: -17,
    rise: 2.4,
    chimney: [-14.55, -20],
    amb: "#3e3846",
    yaw: 0.5,
    open: {
      s: [
        { at: 0.1, k: "window" },
        { at: 0.45, k: "door" },
        { at: 0.8, k: "window" },
      ],
      e: [{ at: 0.5, k: "window" }],
      n: [{ at: 0.2, k: "window" }],
    },
  });
  // the bakery stands on the south side of the square, facing it (it used to stand where the avenue to the Grand Stair is)
  const bakery = enterable(level, world, site.chimneys, {
    hi: 1,
    name: "THE BAKERY",
    roof: "roof",
    x0: -9,
    z0: 7,
    x1: -1,
    z1: 14,
    wallH: 3.4,
    rise: 2.6,
    chimney: [-6.5, 13.1],
    amb: "#463a34",
    yaw: 0.4 + Math.PI,
    open: {
      n: [
        { at: 0.15, k: "window" },
        { at: 0.55, k: "door" },
        { at: 0.85, k: "window" },
      ],
      e: [
        { at: 0.3, k: "window" },
        { at: 0.7, k: "window" },
      ],
    },
  });
  const tavern = house(level, world, site.chimneys, {
    roof: "roofPlum",
    x0: -19.5,
    z0: -12,
    x1: -14.5,
    z1: -6,
    ridge: "z",
    rise: 2.9,
    chimney: [-18.7, -9.5],
    open: {
      e: [
        { at: 0.25, k: "window" },
        { at: 0.75, k: "door" },
      ],
      s: [{ at: 0.3, k: "window" }],
      n: [{ at: 0.5, k: "window" }],
    },
  });
  house(level, world, site.chimneys, {
    roof: "roofTeal",
    x0: 6.5,
    z0: -24,
    x1: 11.5,
    z1: -18.5,
    wallH: 3.4,
    rise: 3.0,
    chimney: [10.6, -21.2],
    open: {
      s: [
        { at: 0.15, k: "window" },
        { at: 0.55, k: "door" },
        { at: 0.9, k: "window" },
      ],
      w: [{ at: 0.5, k: "window" }],
    },
  });
  house(level, world, site.chimneys, {
    roof: "roofRed",
    x0: -19.5,
    z0: 7,
    x1: -14,
    z1: 11.5,
    rise: 2.7,
    chimney: [-15.0, 9.2],
    open: {
      n: [
        { at: 0.3, k: "window" },
        { at: 0.7, k: "door" },
      ],
      e: [{ at: 0.5, k: "window" }],
      s: [{ at: 0.5, k: "window" }],
    },
  });
  house(level, world, site.chimneys, {
    roof: "roofPlum",
    x0: 6.5,
    z0: 7,
    x1: 11,
    z1: 11.5,
    ridge: "z",
    rise: 2.7,
    chimney: [10.2, 9.2],
    open: {
      n: [{ at: 0.5, k: "door" }],
      w: [
        { at: 0.3, k: "window" },
        { at: 0.75, k: "window" },
      ],
    },
  });
  return { fires, cottage, bakery, tavern };
}

export function villageSigns(
  site: Site,
  {
    bakery,
    cottage,
    fires,
    tavern,
  }: {
    bakery: Houses["bakery"];
    cottage: Houses["cottage"];
    fires: BuiltFire[];
    tavern: Houses["tavern"];
  }
) {
  const { decals, level, world } = site;
  // signs hung on brackets beside the doors
  const sign = (x: number, y: number, z: number, name: string, axis: string) =>
    signDecal(decals, x, y, z, name, axis);
  level.box(-4.46, 4.25, 6.28, -4.38, 4.33, 6.95, { tile: "iron" });
  level.box(-4.84, 4.21, 6.32, -4.0, 4.25, 6.36, { tile: "iron" });
  const signY = tavern.y0 + 2.55;
  level.box(-15.3, signY + 0.04, -5.9, -15.22, signY + 0.12, -5.25, {
    tile: "iron",
  });
  level.box(-15.68, signY, -5.33, -14.84, signY + 0.04, -5.29, {
    tile: "iron",
  });
  const signs = [
    { pivot: [-4.42, 4.21, 6.34], tile: "signBread" },
    { pivot: [-15.26, signY, -5.31], tile: "signTankard" },
  ];

  furnishCottage(level, decals, world, cottage, fires, site.props);
  {
    // the bakery's furniture, laid out for its old spot, turned to face the square from its new one
    const turn = halfTurn(-2, -5),
      fireCount = fires.length,
      propCount = site.props.length,
      lightCount = bakery.lights.length;
    furnishBakery(
      turn.B(level),
      turn.B(decals),
      turn.W(world),
      bakery,
      fires,
      site.props
    );
    for (const fire of fires.slice(fireCount)) {
      fire.p = turn.P(fire.p);
      fire.dir = turn.V<undefined>(fire.dir);
    }
    for (const prop of site.props.slice(propCount)) {
      prop.x = turn.X(prop.x);
      prop.z = turn.Z(prop.z);
      if (typeof prop.rot === "number") {
        prop.rot += Math.PI;
      }
    }
    for (const light of bakery.lights.slice(lightCount)) {
      light.p = turn.P(light.p);
    }
  }
  return { sign, signs };
}

/** the village's houses as villageHouses returns them */
type Houses = ReturnType<typeof villageHouses>;
/** the village's hanging signs: one hung by hand, and the list the bake files */
export type Signs = ReturnType<typeof villageSigns>;
