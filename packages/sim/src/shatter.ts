// A breakable prop shatters into shards of its own material that scatter
// (away from a blow, if there was one), settle and fade: pots and urns into
// sherds, pumpkins into chunks, crates into boards, barrels into staves.
// The shards are bodies here; what each looks like is the view's business
// (Physics.shardView).

import type { Physics, Prop } from "./physics.ts";
import { flags, GROUP, RAPIER } from "./rapier.ts";
import { ringAngle } from "@df/core/math/ring.ts";

/** what a broken prop scatters into: tile, count, half extents of one shard */
export interface ShardSpec {
  tile: string;
  n: number;
  size: number[];
  burst?: boolean;
}

const SHERDS: ShardSpec = {
  tile: "clay",
  n: 10,
  size: [0.065, 0.055, 0.012],
};

export function shatter(
  phys: Physics,
  prop: Prop,
  push: { x: number; z: number } | null
) {
  const pos = prop.body.translation(),
    linvel = prop.body.linvel(),
    shard = prop.shard ?? SHERDS;
  phys.remove(prop);
  const pushX = push ? push.x : 0,
    pushZ = push ? push.z : 0;
  const [halfX, halfY, halfZ] = shard.size;
  for (let k = 0; k < shard.n; k += 1) {
    const angle = ringAngle(k, shard.n, 0, Math.random() * 0.4),
      offsetY = (k % 3) * 0.17 - 0.15;
    const body = phys.body(
      pos.x + Math.cos(angle) * 0.17,
      pos.y + offsetY,
      pos.z + Math.sin(angle) * 0.17,
      { lin: 0.2, ang: 0.4, rotY: -angle + Math.PI / 2 }
    );
    const collider = phys.col(
      RAPIER.ColliderDesc.cuboid(halfX, halfY, halfZ),
      body,
      {
        density: 400,
        friction: 0.8,
        restitution: 0.2,
        member: GROUP.SHARD,
        filter: flags(GROUP.STATIC, GROUP.PROP, GROUP.PLANK),
      }
    );
    const speed = 2.2 + Math.random() * 1.8;
    body.setLinvel(
      {
        x: linvel.x * 0.6 + Math.cos(angle) * speed + pushX * 3.5,
        y: 2.2 + Math.random() * 2.5,
        z: linvel.z * 0.6 + Math.sin(angle) * speed + pushZ * 3.5,
      },
      true
    );
    body.setAngvel(
      {
        x: (Math.random() - 0.5) * 20,
        y: (Math.random() - 0.5) * 20,
        z: (Math.random() - 0.5) * 20,
      },
      true
    );
    const mesh = phys.shardView?.(shard) ?? null;
    if (mesh) {
      phys.scene.add(mesh);
    }
    phys.shards.push({
      body,
      mesh,
      life: 4 + Math.random() * 1.5,
      col: collider,
    });
  }
  if (
    prop.kind === "crate" ||
    prop.kind === "barrel" ||
    prop.kind === "stool"
  ) {
    phys.sfx?.splinter();
  } else if (prop.kind === "pumpkin") {
    phys.sfx?.squelch();
  } else if (prop.kind === "sack") {
    phys.sfx?.thud(0.5);
  } else {
    phys.sfx?.crash();
  }
  phys.onBreak?.(pos, prop.kind);
}
