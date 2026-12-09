// The lands beyond the valley, so the world runs on to the horizon instead of stopping at the cliffs and the
// mere's edge. None of it can be reached: it's a backdrop built the way PS1 games built theirs, with big
// triangles, texture windows, light baked into vertex colours, and the long fog tail fading it in layers.
//  - north, behind the keep: a wooded valley; the gorge runs on up it to the Weeping Falls, which pour off a
//    great scarp; snow peaks behind. North-east, Duskmourne: a far castle on a rock spire, a violet beacon on top
//  - east: the plateau rolls on into farm country (fields, farmsteads with lit windows, turning windmills) and woods
//  - south: the mere opens into a lake 250 m across: Sword Isle (a colossal blade driven into a rock), a ruined
//    chapel on an islet with a broken causeway, two ships with lanterns, a town on the far shore and the Lantern Bearer, a
//    colossal hooded statue holding a fire basket aloft on a headland
//  - west: high moor, a ruined watchtower with its beacon fire, a ring of standing stones
// The ground is a ring mesh round the valley's own height field (the grid in level-spec.ts: x -72..112, z -120..64): the
// first ring tucks just under the valley's edge, then it blends out into the far landscape over 70 m.
import * as THREE from "three";
import { bake } from "@df/render/bake/bake.ts";
import { Builder } from "@df/render/mesh/builder.ts";
import { mat } from "@df/render/material/material.ts";
import { rng } from "@df/core/math/random.ts";
import type { World } from "@df/sim/world.ts";
import { DUSK, FALLS, STONES, WATCH } from "../../content/far-places.ts";
import { LIGHT, SUN } from "../../content/lights.ts";
import { lanternBearer } from "./bearer.ts";
import type { PointLight } from "@df/core/world/data.ts";
import type { FarCtx, FarLevel } from "./ctx.ts";
import { duskBase, duskBeacon, duskKeep, duskTowers } from "./duskmourne.ts";
import { farH, farShore } from "./heights.ts";
import { chapelIsle, swordIsle } from "./isles.ts";
import { falls, farWater, ground, moor, woods } from "./lands.ts";
import { halo } from "./pieces.ts";
import { farms, farTown } from "./town.ts";
import { turn } from "@df/core/math/ring.ts";

export function buildFar(scene: THREE.Scene, level: FarLevel) {
  const { world, atlas } = level,
    rand = rng(808);
  const landBuilder = new Builder(),
    cardBuilder = new Builder(),
    waterBuilder = new Builder(),
    fireBuilder = new Builder(); // ground and buildings; cut-out cards; water; fires
  const group = new THREE.Group();
  scene.add(group);
  const lights: PointLight[] = [];
  const H = (x: number, z: number) => farH(world, x, z);
  const ctx: FarCtx = {
    level,
    world,
    atlas,
    rand,
    landBuilder,
    cardBuilder,
    waterBuilder,
    fireBuilder,
    group,
    lights,
    H,
  };

  ground(ctx);
  woods(ctx);
  farWater(ctx);
  const { bladeAt, runes } = swordIsle(ctx);
  chapelIsle(ctx);
  farTown(ctx);
  const { lantern } = lanternBearer(ctx);
  const { mills } = farms(ctx);
  const { watchTower } = moor(ctx);
  duskBase(ctx);
  duskTowers(ctx);
  duskKeep(ctx);
  duskBeacon(ctx);
  const { mists } = falls(ctx);
  const bakeMeshes = () => {
    // --- bake and make meshes ---
    const stub: Pick<World, "sunlit" | "H" | "boxes" | "rooms" | "lights"> = {
      sunlit: () => true,
      H: () => -1e9,
      boxes: [],
      rooms: [],
      lights,
    };
    const farMat = mat({ map: atlas, tiled: true, mode: "prelit" }),
      cardMat = mat({
        map: atlas,
        tiled: true,
        mode: "prelit",
        side: THREE.DoubleSide,
      });
    for (const [b, material] of [
      [landBuilder, farMat],
      [cardBuilder, cardMat],
    ] as const) {
      const mesh = new THREE.Mesh(
        b.geometry({ colors: bake(b, stub as World, LIGHT, SUN) }),
        material
      );
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
    }
    const water = new THREE.Mesh(
      waterBuilder.geometry({
        colors: new Float32Array(waterBuilder.positions.length).fill(0.95),
      }),
      level.meshes.water.material
    );
    water.renderOrder = 2;
    water.matrixAutoUpdate = false;
    group.add(water);
    const runeMesh = new THREE.Mesh(
      runes.geometry(),
      mat({
        map: atlas,
        tiled: true,
        mode: "unlit",
        color: "#6af4ff",
        intensity: 1.2,
      })
    );
    group.add(runeMesh);
    if (fireBuilder.positions.length) {
      const fire = new THREE.Mesh(fireBuilder.geometry(), level.fireMat);
      fire.renderOrder = 3;
      group.add(fire);
    }
  };
  bakeMeshes();
  const movers = () => {
    // --- things that move or glow ---
    const beacons = [
      {
        m: halo(group, [DUSK.x, DUSK.top + 69, DUSK.z], "#d070ff", 7, 0.55),
        base: 7,
        sp: 1.6,
      },
      {
        m: halo(group, [DUSK.x, DUSK.top + 68, DUSK.z], "#ffffff", 2.6, 0.7),
        base: 2.6,
        sp: 2.3,
      },
      {
        m: halo(
          group,
          [WATCH.x, watchTower.g + 21, WATCH.z],
          "#ff9a40",
          5,
          0.35
        ),
        base: 5,
        sp: 5,
      },
      { m: halo(group, lantern, "#ff8a30", 4.6, 0.36), base: 4.6, sp: 4.4 },
      {
        m: halo(
          group,
          [STONES.x, H(STONES.x, STONES.z) + 2.4, STONES.z],
          "#6ae8d0",
          2.6,
          0.4
        ),
        base: 2.6,
        sp: 1.1,
      },
      {
        m: halo(group, [104, H(104, 122) + 2.6, 122], "#6ae8d0", 1.8, 0.45),
        base: 1.8,
        sp: 1.4,
      },
      {
        m: halo(group, bladeAt(0, -2, 0.5), "#6af4ff", 7, 0.16),
        base: 7,
        sp: 0.8,
      },
    ];
    // windmill sails
    const sailGeo = (() => {
      const sailBuilder = new Builder();
      for (let k = 0; k < 4; k += 1) {
        const angle = turn(k, 2),
          cosA = Math.cos(angle),
          sinA = Math.sin(angle),
          sailPt = (u: number, v: number) => [
            0,
            cosA * u - sinA * v,
            sinA * u + cosA * v,
          ];
        sailBuilder.patch(
          sailPt(0.6, -0.25),
          sailPt(9.5, -0.25),
          sailPt(9.5, 0.25),
          sailPt(0.6, 0.25),
          {
            tile: "wood",
            nu: 1,
            nv: 1,
            uRep: 3,
            vRep: 1,
            want: [-1, 0, 0],
          }
        );
        sailBuilder.patch(
          sailPt(2, 0.25),
          sailPt(9.2, 0.25),
          sailPt(9.2, 2.6),
          sailPt(2, 2.6),
          {
            tile: "sail",
            nu: 1,
            nv: 1,
            uRep: 1,
            vRep: 1,
            want: [-1, 0, 0],
          }
        );
      }
      return sailBuilder.geometry({
        colors: new Float32Array(sailBuilder.positions.length).fill(0.8),
      });
    })();
    const sailMat = mat({
      map: atlas,
      tiled: true,
      mode: "prelit",
      side: THREE.DoubleSide,
    });
    const sails = mills.map((pos, i) => {
      const sail = new THREE.Mesh(sailGeo, sailMat);
      sail.position.fromArray(pos);
      sail.rotation.x = i;
      group.add(sail);
      return sail;
    });
    // two ships with lanterns: one crossing the lake, one riding at anchor off the town
    const shipGeo = (() => {
      const hullBuilder = new Builder();
      hullBuilder.prism(0, 0, -1.2, 1.4, 2.2, 2.8, 8, {
        tile: "hull",
        top: true,
        capTile: "planks",
        uRep: 4,
        vRep: 1,
      });
      const hullGeo = hullBuilder.geometry();
      hullGeo.scale(3.2, 1, 1);
      const rigBuilder = new Builder();
      rigBuilder.box(-0.25, 1.4, -0.25, 0.25, 15, 0.25, { tile: "wood" });
      rigBuilder.patch(
        [0, 4, -3.6],
        [0, 4, 3.6],
        [0, 13.5, 3.0],
        [0, 13.5, -3.0],
        {
          tile: "sail",
          nu: 1,
          nv: 1,
          uRep: 1,
          vRep: 1,
        }
      );
      rigBuilder.box(-8.2, 1.4, -0.9, -5.5, 3.6, 0.9, {
        tiles: { side: "planks", top: "wood" },
      }); // the stern castle, a lantern on its rail
      rigBuilder.box(-9.0, 2.6, -0.3, -8.4, 3.4, 0.3, {
        tile: "lamp",
        hint: { mode: 2, k: 1.4 },
      });
      rigBuilder.patch(
        [0, 14.5, 0],
        [-3.5, 14.2, 0],
        [-3.5, 13.8, 0],
        [0, 13.6, 0],
        {
          tile: "banner",
          nu: 1,
          nv: 1,
          uRep: 1,
          vRep: 1,
        }
      );
      return [hullGeo, rigBuilder.geometry()];
    })();
    const shipMat = mat({
      map: atlas,
      tiled: true,
      mode: "lit",
      side: THREE.DoubleSide,
      amb: 0.35,
    });
    const ships = [
      { x: -260, z: 172, v: 1.6, yaw: 0 },
      { x: -124, z: farShore(-124) - 20, v: 0, yaw: 0.4 },
    ].map((ship) => {
      const g = new THREE.Group();
      for (const geo of shipGeo) {
        g.add(new THREE.Mesh(geo, shipMat));
      }
      g.scale.setScalar(1.2);
      halo(g, [-8.7, 3, 0], "#ffb060", 1.1, 0.6);
      group.add(g);
      return { ...ship, g };
    });
    return { beacons, sails, ships };
  };
  const { beacons, sails, ships } = movers();
  return {
    group,
    H,
    update(dt: number, t: number) {
      for (const beacon of beacons) {
        beacon.m.scale.setScalar(
          beacon.base *
            (0.9 +
              0.12 * Math.sin(t * beacon.sp) +
              0.05 * Math.sin(t * beacon.sp * 3.7))
        );
      }
      for (const sail of sails) {
        sail.rotation.x -= dt * 0.6;
      }
      for (const mist of mists) {
        const phase = (t * 0.35 + mist.ph) % 1;
        mist.m.scale.setScalar(0.7 + phase * 0.8);
        mist.m.position.y = FALLS.foot - 1 + phase * 5;
        mist.m.material.uniforms.uColor.value.setScalar(
          0.5 * Math.sin(phase * Math.PI)
        );
      }
      for (const ship of ships) {
        if (ship.v) {
          ship.x += ship.v * dt;
          if (ship.x > 330) {
            ship.x = -330;
          }
          ship.z = 172 + 10 * Math.sin(ship.x * 0.012);
          ship.yaw = -Math.atan2(10 * 0.012 * Math.cos(ship.x * 0.012), 1);
        }
        ship.g.position.set(
          ship.x,
          0.3 + Math.sin(t * 0.8 + ship.x) * 0.25,
          ship.z
        );
        ship.g.rotation.set(
          Math.sin(t * 0.7 + ship.x) * 0.04,
          ship.yaw,
          Math.sin(t * 0.9) * 0.05
        );
      }
    },
  };
}
