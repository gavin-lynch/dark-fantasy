// The graveyard on the west hill: iron railings, leaning headstones and low tombs, and the stone crypt
// at the back (it returns the crypt door's spot, where the grave thrall rises). Plus a gibbet by the
// keep road: a post, an arm and a hanging iron cage.
import * as THREE from "three";
import type { Rng } from "@df/core/math/random.ts";
import type { Builder } from "@df/render/mesh/builder.ts";
import type { World } from "@df/sim/world.ts";
import { decal } from "../shared/furniture.ts";
import { rbox } from "../shared/shapes.ts";
import { gable } from "../shared/structures.ts";
import type { FireSpot } from "../shared/types.ts";

// ---------- the graveyard on the west hill ----------
export function graveyard(
  builder: Builder,
  twoSided: Builder,
  decals: Builder,
  world: World,
  _fires: FireSpot[],
  rand: Rng
) {
  const yardX0 = -39,
    yardX1 = -30.5,
    yardZ0 = -14,
    yardZ1 = -1;
  // iron railings all round, with a gate on the east side
  const fence = (fromX: number, fromZ: number, toX: number, toZ: number) => {
    const groundFrom = world.H(fromX, fromZ),
      groundTo = world.H(toX, toZ),
      len = Math.hypot(toX - fromX, toZ - fromZ);
    twoSided.patch(
      [fromX, groundFrom - 0.1, fromZ],
      [toX, groundTo - 0.1, toZ],
      [toX, groundTo + 1.35, toZ],
      [fromX, groundFrom + 1.35, fromZ],
      {
        tile: "fence",
        nu: Math.max(1, Math.round(len / 2)),
        nv: 1,
        uRep: len / 2,
        vRep: 1,
      }
    );
    world.box(
      Math.min(fromX, toX) - 0.06,
      Math.min(groundFrom, groundTo) - 0.4,
      Math.min(fromZ, toZ) - 0.06,
      Math.max(fromX, toX) + 0.06,
      Math.max(groundFrom, groundTo) + 1.3,
      Math.max(fromZ, toZ) + 0.06,
      { cast: false }
    );
  };
  fence(yardX0, yardZ0, yardX1, yardZ0);
  fence(yardX0, yardZ1, yardX1, yardZ1);
  fence(yardX0, yardZ0, yardX0, yardZ1);
  fence(yardX1, yardZ0, yardX1, -9.1);
  fence(yardX1, -6.9, yardX1, yardZ1);
  for (const z of [-9.1, -6.9]) {
    const ground = world.H(yardX1, z);
    builder.prism(yardX1, z, ground - 0.3, ground + 1.75, 0.24, 0.22, 4, {
      tile: "stone",
      a0: Math.PI / 4,
    });
    builder.prism(yardX1, z, ground + 1.75, ground + 2.05, 0.3, 0.02, 4, {
      tile: "stone",
      a0: Math.PI / 4,
    });
    world.cyl(yardX1, z, 0.28, ground - 0.3, ground + 2.05);
  }
  {
    const ground = world.H(yardX1, -6.9);
    builder.prism(
      yardX1 + 0.32,
      -6.9,
      ground + 1.3,
      ground + 1.62,
      0.12,
      0.14,
      4,
      {
        tile: "lamp",
        a0: Math.PI / 4,
        top: false,
        hint: { mode: 2, k: 1.3 },
      }
    );
    world.lights.push({
      p: [yardX1 + 0.6, ground + 1.5, -6.9],
      col: new THREE.Color("#ffb060"),
      k: 1.1,
      r: 6,
    });
  }
  // headstones, crosses and a few low tombs, leaning, facing the gate
  for (let i = 0; i < 4; i += 1) {
    for (let j = 0; j < 6; j += 1) {
      const x = -37.8 + i * 2.0 + (rand() - 0.5) * 0.5,
        z = -12.6 + j * 2.1 + (rand() - 0.5) * 0.5,
        ground = world.H(x, z);
      if (rand() < 0.15 || (x > -34 && z > -9.5 && z < -6.5)) {
        continue; // keep the path in clear
      }
      const kind = rand(),
        yaw = Math.PI / 2 + (rand() - 0.5) * 0.35,
        tiltX = (rand() - 0.5) * 0.24,
        tiltZ = (rand() - 0.5) * 0.16;
      if (kind < 0.55) {
        rbox(
          builder,
          [x, ground + 0.36, z],
          [0.3, 0.46, 0.075],
          [tiltX, yaw, tiltZ],
          {
            front: "grave",
          }
        );
      } else if (kind < 0.82) {
        const toWorld = rbox(
          builder,
          [x, ground + 0.5, z],
          [0.065, 0.62, 0.065],
          [tiltX, yaw, tiltZ]
        );
        rbox(
          builder,
          toWorld(0, 0.32, 0),
          [0.28, 0.07, 0.07],
          [tiltX, yaw, tiltZ]
        );
      } else {
        rbox(
          builder,
          [x, ground + 0.15, z],
          [0.5, 0.25, 0.95],
          [0, yaw - Math.PI / 2 + (rand() - 0.5) * 0.1, 0],
          { tile: "stone" }
        );
      }
      world.box(
        x - 0.3,
        ground - 0.3,
        z - 0.3,
        x + 0.3,
        ground + 0.85,
        z + 0.3,
        {
          cast: false,
        }
      );
    }
  }
  // the crypt at the back: a stone house with a gable, two columns, a door and an ossuary niche
  const cx0 = -38.6,
    cx1 = -35.0,
    cz0 = -10.4,
    cz1 = -5.6,
    ground = Math.max(
      world.H(cx0, cz0),
      world.H(cx1, cz0),
      world.H(cx0, cz1),
      world.H(cx1, cz1)
    );
  builder.box(cx0, ground - 1.2, cz0, cx1, ground + 3.1, cz1, {
    tile: "castle",
    scale: 2,
    skip: ["bottom"],
  });
  gable(
    builder,
    world,
    cx0,
    cz0,
    cx1,
    cz1,
    ground + 3.1,
    1.5,
    "x",
    0.35,
    "castle",
    "roofPlum"
  );
  world.box(cx0, ground - 1.2, cz0, cx1, ground + 3.1, cz1);
  for (const z of [cz0 + 0.6, cz1 - 0.6]) {
    builder.prism(cx1 + 0.3, z, ground, ground + 3.1, 0.2, 0.18, 8, {
      tile: "stone",
    });
    world.cyl(cx1 + 0.3, z, 0.22, ground, ground + 3.1);
  }
  builder.box(
    cx1,
    ground - 0.3,
    cz0 + 0.2,
    cx1 + 1.1,
    ground + 0.2,
    cz1 - 0.2,
    {
      tile: "stone",
      skip: ["bottom"],
    }
  );
  world.box(cx1, ground - 0.3, cz0 + 0.2, cx1 + 1.1, ground + 0.2, cz1 - 0.2);
  decal(
    decals,
    [cx1, ground + 1.45, (cz0 + cz1) / 2],
    [1, 0, 0],
    1.5,
    2.5,
    "gate"
  );
  decal(
    decals,
    [(cx0 + cx1) / 2, ground + 1.6, cz1],
    [0, 0, 1],
    1.4,
    1.4,
    "skulls"
  );
  decal(
    decals,
    [(cx0 + cx1) / 2, ground + 1.6, cz0],
    [0, 0, -1],
    1.4,
    1.4,
    "skulls"
  );
  for (const z of [cz0 + 0.55, cz1 - 0.55]) {
    builder.prism(cx1 + 0.8, z, ground + 0.2, ground + 0.42, 0.045, 0.045, 5, {
      tile: "sail",
      hint: { k: 1.3 },
    });
    builder.prism(cx1 + 0.8, z, ground + 0.42, ground + 0.5, 0.02, 0.0, 4, {
      tile: "candle",
      hint: { mode: 2, k: 1.6 },
    });
  }
  world.lights.push({
    p: [cx1 + 1.0, ground + 0.9, (cz0 + cz1) / 2],
    col: new THREE.Color("#ffc070"),
    k: 1.0,
    r: 4.5,
  });
  return { crypt: [cx1 + 1.6, ground, (cz0 + cz1) / 2] };
}

// a gibbet by the keep road: a post, an arm and a hanging iron cage
export function gibbet(
  builder: Builder,
  twoSided: Builder,
  world: World,
  x: number,
  z: number
) {
  const ground = world.H(x, z);
  builder.box(
    x - 0.14,
    ground - 0.4,
    z - 0.14,
    x + 0.14,
    ground + 5.0,
    z + 0.14,
    {
      tile: "wood",
      skip: ["bottom"],
    }
  );
  builder.box(
    x - 0.14,
    ground + 4.62,
    z - 0.1,
    x + 1.9,
    ground + 4.86,
    z + 0.1,
    {
      tile: "wood",
    }
  );
  rbox(builder, [x + 0.5, ground + 4.25, z], [0.07, 0.62, 0.07], [0, 0, 0.78], {
    tile: "wood",
  });
  builder.box(
    x + 1.55,
    ground + 3.75,
    z - 0.02,
    x + 1.59,
    ground + 4.62,
    z + 0.02,
    {
      tile: "iron",
    }
  );
  twoSided.prism(x + 1.57, z, ground + 2.15, ground + 3.6, 0.42, 0.42, 6, {
    tile: "portcullis",
    top: false,
    uRep: 2,
    vRep: 1,
  });
  builder.prism(x + 1.57, z, ground + 3.6, ground + 3.8, 0.45, 0.06, 6, {
    tile: "iron",
  });
  builder.prism(x + 1.57, z, ground + 2.05, ground + 2.15, 0.45, 0.45, 6, {
    tile: "iron",
    bottom: true,
  });
  world.cyl(x, z, 0.2, ground - 0.4, ground + 5.0);
  world.cyl(x + 1.57, z, 0.45, ground + 2.05, ground + 3.8);
}
