// Yard furniture: crates and barrels, a cart, the stone knights, a net-drying rack and sign decals.
import type { Builder } from "@df/render/mesh/builder.ts";
import { add } from "@df/core/math/vec3.ts";
import type { World } from "@df/sim/world.ts";
import { rbox } from "@df/render/mesh/shapes.ts";
import type { PropDef } from "@df/core/world/data.ts";
import { wheel } from "@df/render/mesh/decal.ts";

// crates, barrels, pots and balls are physics props (@df/runtime/props): the level only says where they start
export function crate(
  props: PropDef[],
  x: number,
  y: number,
  z: number,
  scale = 1,
  extra: Partial<PropDef> = {}
) {
  props.push({ kind: "crate", x, y, z, s: scale, ...extra });
}
export function barrel(props: PropDef[], x: number, y: number, z: number) {
  props.push({ kind: "barrel", x, y, z });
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
export function signDecal(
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
