// Growing and lying things: bushes, reed clumps, rocks, and the glowing mushrooms.
import type { Rng } from "@df/core/math/random.ts";
import type { Builder } from "@df/render/mesh/builder.ts";
import { norm } from "@df/core/math/vec3.ts";
import type { World } from "@df/sim/world.ts";
import { ringAngle } from "@df/core/math/ring.ts";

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
      const angle = ringAngle(i, n, 0, rise);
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
