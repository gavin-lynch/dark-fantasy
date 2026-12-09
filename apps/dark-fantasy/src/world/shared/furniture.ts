// The things set about the level: the physics props by where they start (crates, barrels, pots and
// balls), lamps and braziers, trees, bushes, reeds and rocks, wall decals, wheels and carts, statues,
// mushrooms and net racks.
import * as THREE from "three";
import type { Rng } from "@df/core/math/random.ts";
import type { Builder } from "@df/render/mesh/builder.ts";
import { add, cross, mul, norm } from "@df/core/math/vec3.ts";
import type { World } from "@df/sim/world.ts";
import { rbox } from "./shapes.ts";
import type { FireSpot, Hint, PropDef, Vec3 } from "./types.ts";

// crates, barrels, pots and balls are physics props (physics.js): the level only says where they start
let PROPS: PropDef[] = [];
export const resetProps = () => {
  PROPS = [];
};
export const addProp = (prop: PropDef) => {
  PROPS.push(prop);
};
export const allProps = () => PROPS;
export function crate(
  _builder: Builder,
  _world: World,
  x: number,
  y: number,
  z: number,
  scale = 1,
  extra: Partial<PropDef> = {}
) {
  addProp({ kind: "crate", x, y, z, s: scale, ...extra });
}
export function barrel(
  _builder: Builder,
  _world: World,
  x: number,
  y: number,
  z: number
) {
  addProp({ kind: "barrel", x, y, z });
}
// an iron lantern post; its light is baked into the ground round it
export function lamp(
  builder: Builder,
  world: World,
  x: number,
  z: number,
  groundY = world.H(x, z)
) {
  builder.prism(x, z, groundY, groundY + 0.3, 0.22, 0.18, 6, { tile: "iron" });
  builder.prism(x, z, groundY + 0.3, groundY + 3.0, 0.07, 0.06, 5, {
    tile: "iron",
    top: false,
  });
  builder.prism(x, z, groundY + 3.0, groundY + 3.45, 0.2, 0.24, 4, {
    tile: "lamp",
    a0: Math.PI / 4,
    uRep: 4,
    vRep: 1,
    top: false,
    hint: { mode: 2, k: 1.25 },
  });
  builder.prism(x, z, groundY + 3.45, groundY + 3.75, 0.32, 0.02, 4, {
    tile: "iron",
    a0: Math.PI / 4,
  });
  world.cyl(x, z, 0.2, groundY, groundY + 3.8);
  world.lights.push({
    p: [x, groundY + 3.2, z],
    col: new THREE.Color("#ffb060"),
    k: 1.4,
    r: 8.5,
  });
}
// an iron brazier with a fire in it
export function brazier(
  builder: Builder,
  world: World,
  fires: FireSpot[],
  x: number,
  y: number,
  z: number,
  scale = 1
) {
  builder.prism(x, z, y, y + 0.95 * scale, 0.09, 0.07, 4, {
    tile: "iron",
    top: false,
  });
  builder.prism(x, z, y, y + 0.12, 0.35 * scale, 0.3 * scale, 6, {
    tile: "iron",
  });
  builder.prism(
    x,
    z,
    y + 0.9 * scale,
    y + 1.25 * scale,
    0.22 * scale,
    0.46 * scale,
    6,
    {
      tile: "iron",
      capTile: "iron",
    }
  );
  fires.push({
    p: [x, y + 1.1 * scale, z],
    w: 0.85 * scale,
    h: 0.95 * scale,
    dir: [0, 0, 1],
  });
  world.cyl(x, z, 0.42 * scale, y, y + 1.25 * scale);
  world.lights.push({
    p: [x, y + 1.8 * scale, z],
    col: new THREE.Color("#ff8a3a"),
    k: 1.7,
    r: 8.5,
  });
}
// a dead tree: a grey trunk and a crown of bare, twisted branches
export function _tree(
  builder: Pick<Builder, "prism">,
  twoSided: Pick<Builder, "cards">,
  world: Pick<World, "H" | "cyl">,
  x: number,
  z: number,
  scale = 1,
  rand: Rng = Math.random
) {
  const groundY = world.H(x, z) - 0.1;
  builder.prism(
    x,
    z,
    groundY,
    groundY + 2.6 * scale,
    0.24 * scale,
    0.12 * scale,
    6,
    {
      tile: "bark",
      top: false,
      uRep: 1,
      vRep: 1.2,
    }
  );
  twoSided.cards(
    x,
    groundY + 1.6 * scale,
    z,
    3.8 * scale,
    3.6 * scale,
    "leaves",
    {
      n: 3,
      a0: rand() * Math.PI,
    }
  );
  world.cyl(x, z, 0.28 * scale, groundY, groundY + 3.0 * scale, {
    cast: false,
  });
}
export function _deadTree(
  twoSided: Pick<Builder, "cards">,
  world: Pick<World, "H" | "cyl">,
  x: number,
  z: number,
  scale = 1,
  rand: Rng = Math.random
) {
  twoSided.cards(
    x,
    world.H(x, z) - 0.15,
    z,
    4.2 * scale,
    5.4 * scale,
    "deadTree",
    {
      n: 2,
      a0: rand() * Math.PI,
    }
  );
  world.cyl(x, z, 0.25 * scale, world.H(x, z), world.H(x, z) + 3 * scale, {
    cast: false,
  });
}
export function _pine(
  twoSided: Pick<Builder, "cards">,
  world: Pick<World, "H" | "cyl" | "sphere">,
  x: number,
  z: number,
  scale = 1,
  rand: Rng = Math.random
) {
  const groundY = world.H(x, z) - 0.15;
  twoSided.cards(x, groundY, z, 3.0 * scale, 5.6 * scale, "pine", {
    n: 3,
    a0: rand() * Math.PI,
  });
  world.cyl(x, z, 0.3 * scale, groundY, groundY + 4 * scale, { cast: false });
  world.sphere(x, groundY + 2.6 * scale, z, 1.2 * scale);
}
export function bush(
  twoSided: Builder,
  world: World,
  x: number,
  z: number,
  scale = 1,
  rand: Rng = Math.random
) {
  twoSided.cards(x, world.H(x, z) - 0.05, z, 1.7 * scale, 1.5 * scale, "bush", {
    n: 2,
    a0: rand() * Math.PI,
  });
}
export function reeds(
  twoSided: Builder,
  world: World,
  x: number,
  z: number,
  scale = 1,
  rand: Rng = Math.random
) {
  twoSided.cards(x, world.H(x, z) - 0.1, z, 1.8 * scale, 1.5 * scale, "reeds", {
    n: 2,
    a0: rand() * Math.PI,
  });
}
// a low-poly boulder: a squashed, jittered octagonal lump
export function rock(
  builder: Builder,
  world: World,
  x: number,
  z: number,
  size: number,
  height: number,
  tile = "seaRock",
  rand: Rng = Math.random
) {
  const groundY = world.H(x, z) - 0.4,
    n = 7,
    rings = [
      [0, 1],
      [0.55, 1.08],
      [0.9, 0.72],
      [1, 0.25],
    ];
  const pts = rings.map(([rise, spread]) =>
    Array.from({ length: n }, (_, i) => {
      const angle = (i / n) * Math.PI * 2 + rise;
      const radius = size * spread * (0.8 + rand() * 0.4);
      return [
        x + Math.cos(angle) * radius,
        groundY + rise * height + (rand() - 0.5) * 0.2,
        z + Math.sin(angle) * radius,
      ];
    })
  );
  for (let j = 0; j < rings.length - 1; j += 1) {
    for (let i = 0; i < n; i += 1) {
      const a = pts[j][i],
        b = pts[j][(i + 1) % n],
        c = pts[j + 1][(i + 1) % n],
        d = pts[j + 1][i];
      const out = norm([(a[0] + b[0]) / 2 - x, 0.3, (a[2] + b[2]) / 2 - z]);
      builder.patch(a, b, c, d, {
        tile,
        nu: 1,
        nv: 1,
        uRep: 1,
        vRep: height / 2,
        want: out,
      });
    }
  }
  const topC = [x, groundY + height + 0.1, z],
    ring = pts[rings.length - 1];
  for (let i = 0; i < n; i += 1) {
    builder.tri(
      topC,
      ring[i],
      ring[(i + 1) % n],
      [0.5, 1],
      [0, 0],
      [1, 0],
      tile,
      {
        want: [0, 1, 0],
      }
    );
  }
  world.cyl(x, z, size * 0.85, groundY, groundY + height * 0.9);
}
// a flat picture on a wall (a window, a banner, a door), facing `out`, centred at c
export function decal(
  builder: Pick<Builder, "patch">,
  center: readonly number[],
  out: Vec3,
  width: number,
  height: number,
  tile: string,
  hint?: Hint
) {
  const side = norm(cross([0, 1, 0], out)),
    anchor = add(center, mul(out, 0.02));
  const bottomLeft = add(add(anchor, mul(side, -width / 2)), [
      0,
      -height / 2,
      0,
    ]),
    bottomRight = add(add(anchor, mul(side, width / 2)), [0, -height / 2, 0]);
  builder.patch(
    bottomLeft,
    bottomRight,
    add(bottomRight, [0, height, 0]),
    add(bottomLeft, [0, height, 0]),
    {
      tile,
      nu: 1,
      nv: 1,
      uRep: 1,
      vRep: 1,
      want: out,
      hint,
    }
  );
}

// a spoked wheel, turning about the x or z axis
export function wheel(
  builder: Pick<Builder, "count" | "prism" | "positions" | "normals">,
  center: readonly number[],
  radius: number,
  axis = "x"
) {
  const firstVert = builder.count;
  builder.prism(0, 0, -0.07, 0.07, radius, radius, 10, {
    tile: "wood",
    uRep: 2,
    vRep: 0.2,
  });
  for (let vert = firstVert; vert < builder.count; vert += 1) {
    const offset = vert * 3,
      x = builder.positions[offset],
      y = builder.positions[offset + 1],
      z = builder.positions[offset + 2];
    const nx = builder.normals[offset],
      ny = builder.normals[offset + 1],
      nz = builder.normals[offset + 2];
    if (axis === "x") {
      builder.positions[offset] = center[0] + y;
      builder.positions[offset + 1] = center[1] + z;
      builder.positions[offset + 2] = center[2] + x;
      builder.normals[offset] = ny;
      builder.normals[offset + 1] = nz;
      builder.normals[offset + 2] = nx;
    } else {
      builder.positions[offset] = center[0] + x;
      builder.positions[offset + 1] = center[1] + z;
      builder.positions[offset + 2] = center[2] + y;
      builder.normals[offset] = nx;
      builder.normals[offset + 1] = nz;
      builder.normals[offset + 2] = ny;
    }
  }
}

// a cart with two wheels and a pair of shafts
export function cart(
  builder: Builder,
  world: World,
  x: number,
  z: number,
  y = 0
) {
  const groundY = y || world.H(x, z);
  builder.box(
    x - 0.8,
    groundY + 0.55,
    z - 1.3,
    x + 0.8,
    groundY + 0.65,
    z + 1.3,
    {
      tile: "planks",
    }
  );
  for (const side of [-1, 1]) {
    builder.box(
      x + side * 0.8 - 0.05,
      groundY + 0.65,
      z - 1.3,
      x + side * 0.8 + 0.05,
      groundY + 1.05,
      z + 1.3,
      { tile: "wood" }
    );
  }
  builder.box(
    x - 0.8,
    groundY + 0.65,
    z - 1.35,
    x + 0.8,
    groundY + 1.05,
    z - 1.25,
    {
      tile: "wood",
    }
  );
  for (const side of [-1, 1]) {
    wheel(builder, [x + side * 0.92, groundY + 0.5, z + 0.2], 0.5, "x");
  }
  rbox(builder, [x, groundY + 0.45, z + 2.0], [0.05, 0.05, 0.8], [0.25, 0, 0], {
    tile: "wood",
  });
  for (const [hayX, hayZ] of [
    [x - 0.4, z - 0.4],
    [x + 0.3, z + 0.5],
  ]) {
    builder.box(
      hayX - 0.35,
      groundY + 0.65,
      hayZ - 0.3,
      hayX + 0.35,
      groundY + 1.15,
      hayZ + 0.3,
      {
        tile: "hay",
      }
    );
  }
  world.box(x - 0.95, groundY, z - 1.35, x + 0.95, groundY + 1.1, z + 1.35);
}

// a stone knight on a pedestal, sword point resting on the ground
export function statue(
  builder: Builder,
  world: World,
  x: number,
  y: number,
  z: number
) {
  builder.box(x - 0.75, y, z - 0.75, x + 0.75, y + 1.1, z + 0.75, {
    tile: "stone",
    skip: ["bottom"],
  });
  builder.box(x - 0.85, y + 1.1, z - 0.85, x + 0.85, y + 1.25, z + 0.85, {
    tile: "stone",
  });
  const plinthTop = y + 1.25;
  builder.prism(x, z, plinthTop, plinthTop + 1.5, 0.55, 0.42, 6, {
    tile: "stone",
    top: false,
  });
  builder.prism(x, z, plinthTop + 1.5, plinthTop + 2.3, 0.42, 0.5, 6, {
    tile: "stone",
  });
  builder.prism(x, z, plinthTop + 2.3, plinthTop + 2.75, 0.2, 0.22, 6, {
    tile: "stone",
  });
  builder.prism(x, z, plinthTop + 2.75, plinthTop + 3.0, 0.22, 0.08, 6, {
    tile: "stone",
  });
  for (const side of [-1, 1]) {
    builder.prism(
      x + side * 0.55,
      z,
      plinthTop + 2.05,
      plinthTop + 2.35,
      0.2,
      0.24,
      5,
      {
        tile: "stone",
      }
    );
  }
  builder.box(
    x - 0.05,
    plinthTop + 0.1,
    z + 0.5,
    x + 0.05,
    plinthTop + 1.6,
    z + 0.56,
    {
      tile: "stone",
    }
  );
  builder.box(
    x - 0.3,
    plinthTop + 1.55,
    z + 0.48,
    x + 0.3,
    plinthTop + 1.65,
    z + 0.58,
    {
      tile: "stone",
    }
  );
  builder.box(
    x - 0.12,
    plinthTop + 1.6,
    z + 0.4,
    x + 0.12,
    plinthTop + 1.85,
    z + 0.6,
    {
      tile: "stone",
    }
  );
  world.box(x - 0.85, y, z - 0.85, x + 0.85, plinthTop + 3.0, z + 0.85);
}

// stone deco blocks (castle masonry) set into a wall or tower, one per face
export function deco2(
  builder: Builder,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number
) {
  builder.box(x0, y0, z0, x1, y1, z1, {
    tiles: { side: "castle", top: "castleTop", bottom: "castle" },
    scale: 2,
  });
}

// glowing mushrooms: a cluster of white stems under bright caps (cyan, magenta or gold)
// glowing mushrooms: a cluster of white stems under bright caps (cyan, magenta or gold)
export function mushrooms(
  builder: Builder,
  world: World,
  x: number,
  z: number,
  n = 5,
  col = "ember",
  rand: Rng = Math.random
) {
  for (let i = 0; i < n; i += 1) {
    const mushX = x + (rand() - 0.5) * 1.6,
      mushZ = z + (rand() - 0.5) * 1.6,
      groundY = world.H(mushX, mushZ) - 0.05,
      size = 0.5 + rand() * 0.9;
    builder.prism(
      mushX,
      mushZ,
      groundY,
      groundY + 0.35 * size,
      0.05 * size,
      0.04 * size,
      5,
      {
        tile: "sail",
        top: false,
        hint: { k: 1.2 },
      }
    );
    builder.prism(
      mushX,
      mushZ,
      groundY + 0.32 * size,
      groundY + 0.5 * size,
      0.22 * size,
      0.02,
      6,
      {
        tile: col,
        bottom: true,
        hint: { mode: 2, k: col === "ember" ? 1.0 : 1.5 },
      }
    );
  }
}

// a rack of nets drying by the water
export function netRack(
  builder: Builder,
  twoSided: Builder,
  world: World,
  x: number,
  z: number,
  yaw = 0
) {
  const groundY = world.H(x, z),
    cosYaw = Math.cos(yaw),
    sinYaw = Math.sin(yaw),
    toWorld = (u: number, y: number) => [
      x + cosYaw * u,
      groundY + y,
      z + sinYaw * u,
    ];
  for (const u of [-1.4, 1.4]) {
    const [px, , pz] = toWorld(u, 0);
    builder.prism(px, pz, groundY - 0.3, groundY + 2.0, 0.07, 0.06, 5, {
      tile: "wood",
    });
    world.cyl(px, pz, 0.1, groundY - 0.3, groundY + 2.0);
  }
  const railStart = toWorld(-1.5, 1.95),
    railEnd = toWorld(1.5, 1.95);
  builder.box(
    Math.min(railStart[0], railEnd[0]) - 0.04,
    groundY + 1.9,
    Math.min(railStart[2], railEnd[2]) - 0.04,
    Math.max(railStart[0], railEnd[0]) + 0.04,
    groundY + 2.07,
    Math.max(railStart[2], railEnd[2]) + 0.04,
    { tile: "wood" }
  );
  twoSided.patch(
    toWorld(-1.35, 0.3),
    toWorld(1.35, 0.3),
    toWorld(1.35, 1.9),
    toWorld(-1.35, 1.9),
    {
      tile: "net",
      nu: 2,
      nv: 1,
      uRep: 1.4,
      vRep: 0.8,
    }
  );
}

// a sign hung on a bracket beside a door
export function hangSign(
  decals: Builder,
  x: number,
  y: number,
  z: number,
  name: string,
  axis: string
) {
  const size = 0.75,
    base =
      axis === "x" ? [x - 0.03, y, z - size / 2] : [x - size / 2, y, z + 0.03];
  const quad = (offset: number) => {
    const farCorner =
      axis === "x"
        ? add(base, [offset, 0, size])
        : add(base, [size, 0, offset]);
    const nearCorner =
      axis === "x" ? add(base, [offset, 0, 0]) : add(base, [0, 0, offset]);
    decals.patch(
      nearCorner,
      farCorner,
      add(farCorner, [0, size, 0]),
      add(nearCorner, [0, size, 0]),
      {
        tile: name,
        uv: "cell",
        nu: 1,
        nv: 1,
        want:
          axis === "x"
            ? [offset > 0 ? 1 : -1, 0, 0]
            : [0, 0, offset > 0 ? 1 : -1],
      }
    );
  };
  quad(0.06);
  quad(-0.0);
}
