// The level's physical things brought to life: every prop the build listed
// (crates, barrels, pots, balls and the village's own wares), the doors of
// the rooms, the hanging signs and the moored boat; what a splash and a
// smashed prop throw up (and the life ember a smashed one now and then
// drops); and the gem that rides in the boat.
import * as THREE from "three";
import type { createFx } from "@df/runtime/fx/particles.ts";
import type { Physics } from "@df/sim/physics.ts";
import type { createSkulls } from "../actors/fauna/skulls.ts";
import type { hollowmereFx } from "../presentation/policies/fx.ts";
import type { Level } from "./level.ts";
import type { HollowmereProps } from "./shared/props.ts";
import type { PropDef } from "@df/core/world/data.ts";

type Fx = ReturnType<typeof createFx>["fx"];
type Sprays = ReturnType<typeof hollowmereFx>;

export interface PopulateDeps {
  level: Level;
  phys: Physics;
  props: HollowmereProps;
  gems: ReturnType<typeof createSkulls>["gems"];
  fx: Fx;
  splash: Sprays["splash"];
  dust: Sprays["dust"];
  spawnEmber: (pos: THREE.Vector3Like) => void;
}

export function populate({
  level,
  phys,
  props,
  gems,
  fx,
  splash,
  dust,
  spawnEmber,
}: PopulateDeps) {
  for (const prop of level.props) {
    spawnProp(props, prop);
  }
  for (const room of level.rooms) {
    for (const door of room.doors) {
      if (!door.noPhys) {
        props.door(door);
      }
    }
  }
  for (const sign of level.signs) {
    props.sign(sign.pivot, sign.tile);
  }
  const boat = props.boat(level.boatGeo, level.boat.pos, level.boat.moor);
  phys.onSplash = (pos) => splash(pos, 6);
  phys.onBreak = (pos, kind) => {
    breakFx(pos, kind, fx, dust);
    if (Math.random() < 0.2) {
      spawnEmber(pos);
    }
  };
  // the gem in the boat rides with it
  {
    const boatPos = boat.body.translation(),
      gem = gems.reduce((closest, other) =>
        other.base.distanceTo(
          new THREE.Vector3(boatPos.x, boatPos.y, boatPos.z)
        ) <
        closest.base.distanceTo(
          new THREE.Vector3(boatPos.x, boatPos.y, boatPos.z)
        )
          ? other
          : closest
      );
    gem.follow = {
      body: boat.body,
      local: gem.base
        .clone()
        .sub(new THREE.Vector3(boatPos.x, boatPos.y, boatPos.z)),
    };
  }
  return boat;
}

function spawnProp(props: HollowmereProps, prop: PropDef) {
  if (prop.kind === "crate") {
    props.crate(prop.x, prop.y, prop.z, prop.s ?? 1, { mass: prop.mass });
  } else if (prop.kind === "barrel") {
    props.barrel(prop.x, prop.y, prop.z);
  } else if (prop.kind === "pot") {
    props.pot(prop.x, prop.y, prop.z);
  } else if (prop.kind === "ball") {
    props.ball(prop.x, prop.y, prop.z, prop.r, {
      tile: prop.tile,
      mass: prop.mass,
      restitution: prop.restitution,
    });
  } else if (prop.kind === "loaf") {
    props.loaf(prop.x, prop.y, prop.z);
  } else if (prop.kind === "stool") {
    props.stool(prop.x, prop.y, prop.z);
  } else if (prop.kind === "chair") {
    props.chair(prop.x, prop.y, prop.z, prop.rot ?? undefined);
  } else if (prop.kind === "cup") {
    props.cup(prop.x, prop.y, prop.z);
  } else if (prop.kind === "sack") {
    props.sack(prop.x, prop.y, prop.z);
  } else if (prop.kind === "pumpkin") {
    props.pumpkin(prop.x, prop.y, prop.z, prop.s ?? 1);
  } else if (prop.kind === "urn") {
    props.urn(prop.x, prop.y, prop.z);
  }
}

/** what a smashed prop throws up: a puff of flour, pumpkin flesh, or dust */
function breakFx(
  pos: THREE.Vector3Like,
  kind: string,
  fx: Fx,
  dust: Sprays["dust"]
) {
  if (kind === "sack") {
    fx(new THREE.Vector3(pos.x, pos.y + 0.2, pos.z), "#f4f0e4", 16, {
      speed: 1.6,
      up: 1.4,
      size: 0.22,
      life: 0.9,
      add: false,
      grav: 1,
    }); // a puff of flour
  } else if (kind === "pumpkin") {
    fx(new THREE.Vector3(pos.x, pos.y, pos.z), "#f08a2a", 10, {
      speed: 2.4,
      up: 2.5,
      size: 0.12,
      life: 0.6,
      add: false,
      grav: 10,
    });
  } else {
    dust(pos);
  }
}
