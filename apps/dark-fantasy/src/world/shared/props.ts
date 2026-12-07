// Hollowmere's own props, over the props layer's: pumpkins and urns that
// split, loaves, the inn's stools, chairs, cups and grain sacks.

import * as THREE from "three";
import { Props } from "@df/runtime/props/props.ts";
import { Builder } from "@df/render/mesh/builder.ts";
import { mat } from "@df/render/material/material.ts";
import { RAPIER } from "@df/sim/rapier.ts";
import { boxPoints, ringPoints } from "@df/sim/water.ts";

export class HollowmereProps extends Props {
  // a pumpkin: a ribbed gourd with a stem; one good hit splits it
  pumpkin(x: number, y: number, z: number, size = 1) {
    const radius = 0.3 * size,
      body = this.phys.body(x, y + radius * 0.8, z, {
        rotY: Math.random() * 6,
      }),
      mass = 4 * size * size * size;
    const collider = this.phys.col(
      RAPIER.ColliderDesc.ball(radius * 0.95),
      body,
      {
        density: mass / (4.19 * radius * radius * radius),
        friction: 0.9,
        restitution: 0.15,
        events: 300,
      }
    );
    const builder = new Builder(),
      prof = [
        [-0.8, 0.35],
        [-0.6, 0.85],
        [-0.25, 1.05],
        [0.15, 1.02],
        [0.45, 0.82],
        [0.62, 0.42],
        [0.66, 0.15],
      ];
    for (let i = 0; i < prof.length - 1; i += 1) {
      builder.prism(
        0,
        0,
        prof[i][0] * radius,
        prof[i + 1][0] * radius,
        prof[i][1] * radius,
        prof[i + 1][1] * radius,
        8,
        { tile: "pumpkin", top: false, uRep: 1, vRep: 0.3, nv: 1 }
      );
    }
    builder.prism(
      0,
      0,
      -0.8 * radius,
      -0.8 * radius,
      0.35 * radius,
      0.35 * radius,
      8,
      {
        tile: "pumpkin",
        bottom: true,
        top: false,
      }
    );
    builder.prism(
      0.02,
      0,
      0.62 * radius,
      0.62 * radius + 0.14 * size,
      0.05 * size,
      0.03 * size,
      5,
      {
        tile: "bark",
      }
    );
    const mesh = new THREE.Mesh(
      builder.geometry(),
      this.material({ value: 1 })
    );
    return this.add("pumpkin", body, [collider], mesh, {
      float: {
        pts: [
          [0, -radius * 0.7, 0],
          [radius * 0.7, 0, 0],
          [-radius * 0.7, 0, 0],
        ],
        k: 3,
        h: radius,
      },
      breakF: 1500,
      thudF: 1e9,
      hp: 1,
      shard: {
        tile: "pumpkin",
        n: 9,
        size: [0.09 * size, 0.08 * size, 0.04 * size],
      },
    });
  }
  // a tall glazed urn
  urn(x: number, y: number, z: number) {
    const body = this.phys.body(x, y + 0.42, z, { rotY: Math.random() * 6 }),
      mass = 6;
    const collider = this.phys.col(
      RAPIER.ColliderDesc.cylinder(0.42, 0.22),
      body,
      {
        density: mass / (Math.PI * 0.22 * 0.22 * 0.84),
        friction: 0.6,
        events: 300,
      }
    );
    const builder = new Builder(),
      prof = [
        [-0.42, 0.13],
        [-0.36, 0.17],
        [-0.1, 0.25],
        [0.12, 0.22],
        [0.26, 0.12],
        [0.34, 0.09],
        [0.4, 0.15],
        [0.42, 0.15],
      ];
    for (let i = 0; i < prof.length - 1; i += 1) {
      builder.prism(
        0,
        0,
        prof[i][0],
        prof[i + 1][0],
        prof[i][1],
        prof[i + 1][1],
        8,
        {
          tile: "urn",
          top: false,
          uRep: 1,
          vRep: (prof[i + 1][0] - prof[i][0]) * 1.2,
          nv: 1,
        }
      );
    }
    builder.prism(0, 0, -0.42, -0.42, 0.13, 0.13, 8, {
      tile: "urn",
      bottom: true,
      top: false,
    });
    builder.prism(0, 0, 0.38, 0.38, 0.11, 0.11, 8, { tile: "iron", top: true });
    const mesh = new THREE.Mesh(
      builder.geometry(),
      this.material({ value: 1 })
    );
    return this.add("urn", body, [collider], mesh, {
      float: null,
      breakF: 1100,
      thudF: 1e9,
      hp: 1,
      shard: { tile: "urn", n: 12, size: [0.08, 0.07, 0.012] },
    });
  }
  loaf(x: number, y: number, z: number) {
    const body = this.phys.body(x, y + 0.08, z, { rotY: Math.random() }),
      mass = 0.4;
    const collider = this.phys.col(
      RAPIER.ColliderDesc.roundCuboid(0.15, 0.05, 0.1, 0.03),
      body,
      { density: mass / 0.03, friction: 0.8 }
    );
    const builder = new Builder();
    builder.box(-0.18, -0.08, -0.13, 0.18, 0.08, 0.13, {
      tile: "dirt",
      uv: "cell",
      cell: 5,
      hint: { k: 1.35 },
    });
    const mesh = new THREE.Mesh(
      builder.geometry(),
      mat({
        map: this.atlas,
        tiled: true,
        amb: 0.4,
        color: "#ffd8a0",
        sunK: { value: 1 },
      })
    );
    return this.add("loaf", body, [collider], mesh, {
      float: { pts: boxPoints(0.15, 0.06, 0.1), k: 3, h: 0.16 },
    });
  }
  // furniture to knock about indoors
  stool(x: number, y: number, z: number) {
    const body = this.phys.body(x, y + 0.24, z, { rotY: Math.random() * 6 }),
      mass = 4;
    const collider = this.phys.col(
      RAPIER.ColliderDesc.cylinder(0.24, 0.19),
      body,
      {
        density: mass / (Math.PI * 0.19 * 0.19 * 0.48),
        friction: 0.7,
        events: mass * 60,
      }
    );
    const builder = new Builder();
    builder.prism(0, 0, 0.17, 0.24, 0.2, 0.2, 8, {
      tile: "wood",
      uRep: 1,
      vRep: 0.1,
    });
    for (let k = 0; k < 3; k += 1) {
      const a = (k / 3) * 6.283,
        legX = Math.cos(a) * 0.13,
        legZ = Math.sin(a) * 0.13;
      builder.box(
        legX - 0.025,
        -0.24,
        legZ - 0.025,
        legX + 0.025,
        0.17,
        legZ + 0.025,
        {
          tile: "wood",
          skip: ["top"],
        }
      );
    }
    return this.add(
      "stool",
      body,
      [collider],
      new THREE.Mesh(builder.geometry(), this.material({ value: 1 })),
      {
        float: { pts: ringPoints(0.19, 0.24), k: 2.5, h: 0.48 },
        thudF: mass * 60,
        hp: 2,
        shard: { tile: "wood", n: 6, size: [0.03, 0.18, 0.03] },
      }
    );
  }
  chair(x: number, y: number, z: number, yaw = 0) {
    const body = this.phys.body(x, y + 0.45, z, { rotY: yaw }),
      mass = 6;
    const colliders = [
      this.phys.col(
        RAPIER.ColliderDesc.cuboid(0.21, 0.24, 0.21).setTranslation(0, -0.2, 0),
        body,
        { density: (mass * 0.6) / 0.085, friction: 0.7, events: mass * 60 }
      ),
      this.phys.col(
        RAPIER.ColliderDesc.cuboid(0.21, 0.26, 0.03).setTranslation(
          0,
          0.3,
          -0.19
        ),
        body,
        { density: (mass * 0.4) / 0.013, friction: 0.7 }
      ),
    ];
    const builder = new Builder();
    builder.box(-0.21, 0.0, -0.21, 0.21, 0.05, 0.21, {
      tile: "planks",
      uv: "cell",
      cell: 5,
    });
    for (const [legX, legZ] of [
      [-0.17, -0.17],
      [0.17, -0.17],
      [-0.17, 0.17],
      [0.17, 0.17],
    ]) {
      builder.box(
        legX - 0.025,
        -0.45,
        legZ - 0.025,
        legX + 0.025,
        0.0,
        legZ + 0.025,
        {
          tile: "wood",
          skip: ["top"],
        }
      );
    }
    for (const postX of [-0.18, 0.18]) {
      builder.box(postX - 0.025, 0.05, -0.21, postX + 0.025, 0.56, -0.16, {
        tile: "wood",
      });
    }
    for (const slatY of [0.28, 0.46]) {
      builder.box(-0.18, slatY, -0.2, 0.18, slatY + 0.07, -0.17, {
        tile: "wood",
      });
    }
    return this.add(
      "chair",
      body,
      colliders,
      new THREE.Mesh(builder.geometry(), this.material({ value: 1 })),
      {
        float: { pts: boxPoints(0.21, 0.24, 0.21), k: 2.5, h: 0.5 },
        thudF: mass * 60,
      }
    );
  }
  cup(x: number, y: number, z: number) {
    const body = this.phys.body(x, y + 0.06, z, { rotY: Math.random() * 6 }),
      mass = 0.3;
    const collider = this.phys.col(
      RAPIER.ColliderDesc.cylinder(0.06, 0.05),
      body,
      {
        density: mass / 0.0009,
        friction: 0.6,
        restitution: 0.2,
      }
    );
    const builder = new Builder();
    builder.prism(0, 0, -0.06, 0.06, 0.042, 0.052, 6, {
      tile: "clay",
      uRep: 1,
      vRep: 0.3,
      bottom: true,
    });
    return this.add(
      "cup",
      body,
      [collider],
      new THREE.Mesh(builder.geometry(), this.material({ value: 1 })),
      {
        float: {
          pts: [
            [0, -0.05, 0],
            [0.04, 0, 0],
            [-0.04, 0, 0],
          ],
          k: 3,
          h: 0.1,
        },
      }
    );
  }
  sack(x: number, y: number, z: number) {
    const body = this.phys.body(x, y + 0.22, z, {
        rotY: Math.random() * 6,
        ang: 0.6,
      }),
      mass = 18;
    const collider = this.phys.col(
      RAPIER.ColliderDesc.roundCuboid(0.22, 0.14, 0.16, 0.07),
      body,
      {
        density: mass / 0.1,
        friction: 1.0,
        restitution: 0.02,
        events: mass * 70,
      }
    );
    const builder = new Builder();
    builder.box(-0.28, -0.2, -0.22, 0.28, 0.16, 0.22, {
      tiles: { s: "sack", n: "sack", side: "sack", top: "sack" },
      uv: "cell",
      cell: 9,
    });
    builder.box(-0.2, 0.16, -0.14, 0.2, 0.22, 0.14, {
      tile: "sack",
      uv: "cell",
      cell: 9,
    });
    return this.add(
      "sack",
      body,
      [collider],
      new THREE.Mesh(builder.geometry(), this.material({ value: 1 })),
      {
        float: { pts: boxPoints(0.28, 0.2, 0.22), k: 0.6, h: 0.4 },
        thudF: mass * 70,
        hp: 1,
        shard: { tile: "sack", n: 4, size: [0.12, 0.08, 0.02], burst: true },
      }
    );
  }
}
