// The fixed world: the level's height field as one triangle mesh, its boxes,
// cylinders (rings round the rim, for a basin), turned boxes, and a sea bed
// far out — every one a collider on the one fixed body.

import type * as RapierNS from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import type { OrientedBox } from "@df/core/world/data.ts";
import { RAPIER } from "./rapier.ts";
import type { World } from "./world.ts";
import { ringAngle } from "@df/core/math/ring.ts";

/** what the physics reads off the level's World */
export type PhysicsWorld = Pick<
  World,
  | "n"
  | "originX"
  | "originZ"
  | "cell"
  | "hAt"
  | "sunlit"
  | "boxes"
  | "cylinders"
  | "waterY"
> & { orientedBoxes: OrientedBox[] };

type StaticCol = (desc: RapierNS.ColliderDesc) => RapierNS.Collider;

export function buildStatic(level: PhysicsWorld, staticCol: StaticCol) {
  const gridSize = level.n,
    verts = new Float32Array((gridSize + 1) * (gridSize + 1) * 3),
    idx: number[] = [];
  for (let j = 0; j <= gridSize; j += 1) {
    for (let i = 0; i <= gridSize; i += 1) {
      const k = (j * (gridSize + 1) + i) * 3;
      verts[k] = level.originX + i * level.cell;
      verts[k + 1] = level.hAt(i, j);
      verts[k + 2] = level.originZ + j * level.cell;
    }
  }
  const vertIndex = (i: number, j: number) => j * (gridSize + 1) + i;
  for (let j = 0; j < gridSize; j += 1) {
    for (let i = 0; i < gridSize; i += 1) {
      if (
        Math.max(
          level.hAt(i, j),
          level.hAt(i + 1, j),
          level.hAt(i, j + 1),
          level.hAt(i + 1, j + 1)
        ) < -4.3
      ) {
        continue;
      }
      const a = vertIndex(i, j + 1),
        b = vertIndex(i + 1, j + 1),
        c = vertIndex(i + 1, j),
        d = vertIndex(i, j);
      idx.push(a, b, c, a, c, d);
    }
  }
  const triFlags = RAPIER.TriMeshFlags
    ? RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES
    : undefined;
  staticCol(RAPIER.ColliderDesc.trimesh(verts, new Uint32Array(idx), triFlags));
  for (const box of level.boxes) {
    staticCol(
      RAPIER.ColliderDesc.cuboid(
        (box.x1 - box.x0) / 2,
        (box.y1 - box.y0) / 2,
        (box.z1 - box.z0) / 2
      ).setTranslation(
        (box.x0 + box.x1) / 2,
        (box.y0 + box.y1) / 2,
        (box.z0 + box.z1) / 2
      )
    );
  }
  for (const cyl of level.cylinders) {
    if (cyl.ri > 0) {
      // a ring (the fountain basin): segments round the rim, and its floor
      const segments = 14,
        midRadius = (cyl.r + cyl.ri) / 2,
        halfWidth = (cyl.r - cyl.ri) / 2,
        halfLength = midRadius * Math.tan(Math.PI / segments) + 0.02;
      for (let k = 0; k < segments; k += 1) {
        const angle = ringAngle(k, segments),
          quat = new THREE.Quaternion().setFromAxisAngle(
            new THREE.Vector3(0, 1, 0),
            -angle
          );
        staticCol(
          RAPIER.ColliderDesc.cuboid(
            halfWidth,
            (cyl.y1 - cyl.y0) / 2,
            halfLength
          )
            .setTranslation(
              cyl.x + Math.cos(angle) * midRadius,
              (cyl.y0 + cyl.y1) / 2,
              cyl.z + Math.sin(angle) * midRadius
            )
            .setRotation({ x: quat.x, y: quat.y, z: quat.z, w: quat.w })
        );
      }
      staticCol(
        RAPIER.ColliderDesc.cylinder(
          (cyl.innerTop - cyl.y0) / 2,
          cyl.ri
        ).setTranslation(cyl.x, (cyl.y0 + cyl.innerTop) / 2, cyl.z)
      );
    } else {
      staticCol(
        RAPIER.ColliderDesc.cylinder(
          (cyl.y1 - cyl.y0) / 2,
          cyl.r
        ).setTranslation(cyl.x, (cyl.y0 + cyl.y1) / 2, cyl.z)
      );
    }
  }
  for (const obb of level.orientedBoxes) {
    const quat = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      obb.yaw
    );
    staticCol(
      RAPIER.ColliderDesc.cuboid(obb.h[0], obb.h[1], obb.h[2])
        .setTranslation(obb.c[0], obb.c[1], obb.c[2])
        .setRotation({ x: quat.x, y: quat.y, z: quat.z, w: quat.w })
    );
  }
  staticCol(
    RAPIER.ColliderDesc.cuboid(400, 0.5, 400).setTranslation(0, -4.9, 0)
  ); // the sea bed far out
}
