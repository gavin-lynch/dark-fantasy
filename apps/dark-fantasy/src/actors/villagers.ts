// The villagers: Mira the baker, Old Tam at the jetty with his rod, Bram the
// digger with his spade and the Last Warden with his spear, staged where the
// level's spots put them; the walks they stroll (content/walks.ts) as moving
// capsules; and their little AI — strolling, stopping and turning to you when
// you come near, waving from a distance, Tam's nodding rod, Osric's casting
// pose, and the cheer each calls out the first time you pass once the bells
// have rung. (Osric himself is staged with his magic, world/tower/magic.ts.)
import * as THREE from "three";
import { damp, wrapA } from "@df/core/math/scalar.ts";
import { Waypath } from "@df/core/motion/paths.ts";
import { mat } from "@df/render/material/material.ts";
import type { Physics } from "@df/sim/physics.ts";
import { GROUP, groups, RAPIER } from "@df/sim/rapier.ts";
import type { World } from "@df/sim/world.ts";
import { SCRIPTS } from "../content/dialogue.ts";
import { villager } from "../content/villagers.ts";
import { WALKS } from "../content/walks.ts";
import type { Sfx } from "../presentation/sfx.ts";
import type { GameState, Npc } from "../shell/types.ts";
import type { Level } from "../world/level.ts";
import { WATER_Y } from "../world/level.ts";
import { placeAt } from "../world/shared/mesh.ts";
import { animate as animatePerson } from "./people/animate.ts";
import { makePerson, seat } from "./people/people.ts";
import type { Player } from "./player/player.ts";

type Person = Npc["p"];

export function stageVillagers(
  scene: THREE.Scene,
  world: World,
  level: Level
): Npc[] {
  const npcs: Npc[] = [];
  const sunAt = (pos: THREE.Vector3) => ({
    value: world.sunlit([pos.x, pos.y + 1.4, pos.z]) ? 1 : 0.2,
  });
  {
    const spot = level.npcSpots.baker;
    const spec = villager("baker");
    const person = makePerson(scene, spec.seed, {
      ...spec.o,
      page: spec.name,
      sunK: sunAt(spot.pos),
    });
    person.root.position.copy(spot.pos);
    person.root.rotation.y = spot.yaw;
    npcs.push({
      p: person,
      name: "MIRA THE BAKER",
      ...SCRIPTS["MIRA THE BAKER"],
      home: spot.yaw,
      face: true,
    });
  }
  {
    const spot = level.npcSpots.fisher;
    const spec = villager("fisher");
    const person = makePerson(scene, spec.seed, {
      ...spec.o,
      page: spec.name,
      sunK: { value: 1 },
    });
    seat(person, { legs: -1.4, knees: 1.5, arms: [-1.0, -0.5] });
    person.root.position.set(
      spot.pos.x + 0.05,
      spot.pos.y + 0.12 - 0.94 * person.scale,
      spot.pos.z
    );
    person.root.rotation.y = spot.yaw;
    const rod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.022, 2.6, 4),
      mat({ color: "#4a3424", amb: 0.4 })
    );
    rod.position.set(0, 2.0, 1.6);
    rod.rotation.x = 0.95;
    person.root.add(rod);
    person.root.updateMatrixWorld(true);
    const tip = person.root.localToWorld(
      new THREE.Vector3(
        0,
        2.0 + Math.cos(0.95) * 1.3,
        1.6 + Math.sin(0.95) * 1.3
      )
    );
    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      tip,
      new THREE.Vector3(tip.x + 0.3, WATER_Y, tip.z),
    ]);
    scene.add(new THREE.Line(lineGeo, mat({ color: "#a8b0c0", unlit: true })));
    const tamRod = { rod, lg: lineGeo, p: person };
    world.cyl(
      spot.pos.x - 0.1,
      spot.pos.z,
      0.38,
      spot.pos.y,
      spot.pos.y + 1.0,
      {
        cast: false,
      }
    );
    npcs.push({
      p: person,
      name: "OLD TAM",
      ...SCRIPTS["OLD TAM"],
      home: spot.yaw,
      face: false,
      rod: tamRod,
    });
  }
  {
    const spot = level.npcSpots.digger;
    const spec = villager("digger");
    const person = makePerson(scene, spec.seed, {
      ...spec.o,
      page: spec.name,
      sunK: sunAt(spot.pos),
    });
    person.root.position.copy(spot.pos);
    person.root.rotation.y = spot.yaw;
    // his spade in his right hand, upright like a staff (the arm holds still; the spade turns against it to stand straight)
    person.fixed.arm0 = [-0.32, -0.6];
    const spade = new THREE.Group();
    spade.rotation.x = 0.92;
    spade.position.set(
      0,
      -0.32 - 0.98 * Math.cos(0.92),
      0.03 - 0.98 * Math.sin(0.92)
    );
    person.arms[0][1].add(spade);
    const haft = mat({ color: "#5a4028", amb: 0.4 }),
      iron = mat({ color: "#6a6a76", amb: 0.45 });
    spade.add(
      placeAt(
        new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 1.28, 5), haft),
        0,
        0.78,
        0
      )
    );
    spade.add(
      placeAt(
        new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.03), haft),
        0,
        1.42,
        0
      )
    ); // the T-grip
    spade.add(
      placeAt(
        new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.28, 0.025), iron),
        0,
        0.06,
        0
      )
    );
    spade.add(
      placeAt(
        new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 0.035), iron),
        0,
        0.24,
        0
      )
    ); // the socket
    npcs.push({
      p: person,
      name: "BRAM THE DIGGER",
      ...SCRIPTS["BRAM THE DIGGER"],
      home: spot.yaw,
      face: true,
    });
  }
  {
    const spot = level.npcSpots.warden;
    const spec = villager("warden");
    const person = makePerson(scene, spec.seed, {
      ...spec.o,
      page: spec.name,
      sunK: sunAt(spot.pos),
    });
    person.root.position.copy(spot.pos);
    person.root.rotation.y = spot.yaw;
    const spear = new THREE.Group();
    spear.position.set(0.34, 0, 0.12);
    person.root.add(spear);
    spear.add(
      placeAt(
        new THREE.Mesh(
          new THREE.CylinderGeometry(0.022, 0.026, 2.3, 4),
          mat({ color: "#3a2a1e", amb: 0.4 })
        ),
        0,
        1.15,
        0
      )
    );
    spear.add(
      placeAt(
        new THREE.Mesh(
          new THREE.ConeGeometry(0.05, 0.3, 4),
          mat({ color: "#9a9aa6", amb: 0.5 })
        ),
        0,
        2.42,
        0
      )
    );
    npcs.push({
      p: person,
      name: "THE LAST WARDEN",
      ...SCRIPTS["THE LAST WARDEN"],
      home: spot.yaw,
      face: true,
    });
  }
  return npcs;
}

/** every walker gets its path and a kinematic capsule body */
export function giveWalks(npcs: Npc[], phys: Physics) {
  for (const npc of npcs) {
    const pts = WALKS[npc.name];
    if (!pts) {
      continue;
    }
    const pos = npc.p.root.position;
    npc.walk = new Waypath(pts);
    npc.body = phys.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
        pos.x,
        pos.y + 0.9,
        pos.z
      )
    );
    phys.world.createCollider(
      RAPIER.ColliderDesc.capsule(0.55, 0.32).setCollisionGroups(
        groups(GROUP.STATIC, 0xff_ff)
      ),
      npc.body
    );
  }
}

export interface VillagerDeps {
  world: World;
  state: GameState;
  player: Player;
  sfx: Sfx;
  finaleT: () => number;
}

export function createVillagerAI({
  world,
  state,
  player,
  sfx,
  finaleT,
}: VillagerDeps) {
  function walkNpc(npc: Npc, dt: number, dist: number) {
    // every walker got its body alongside its path (WALKS, above)
    const { walk: path, body } = npc,
      pos = npc.p.root.position;
    if (!(path && body)) {
      return 0;
    }
    if (dist < 4.2 || state.dialog?.npc === npc || state.mode !== "play") {
      return 0; // stop for you
    }
    // the circuit itself is the engine's Waypath; what's left here is the
    // villager's pose: turn into the walk, and keep the physics body in step
    const { sp: speed, heading } = path.step(
      pos,
      dt,
      npc.name === "THE LAST WARDEN" ? 1.0 : 0.85,
      (x, z, y) => world.ground(x, z, y).y
    );
    if (speed > 0 && heading !== null) {
      npc.p.root.rotation.y +=
        wrapA(heading - npc.p.root.rotation.y) * damp(6, dt);
      body.setNextKinematicTranslation({
        x: pos.x,
        y: pos.y + 0.9,
        z: pos.z,
      });
    }
    return speed;
  }
  function updateVillager(npc: Npc, dt: number) {
    const { p: person } = npc,
      dx = player.pos.x - person.root.position.x,
      dz = player.pos.z - person.root.position.z,
      dist = Math.hypot(dx, dz);
    const speed = npc.walk && !npc.hidden ? walkNpc(npc, dt, dist) : 0;
    person.wave =
      npc.face &&
      speed === 0 &&
      dist > 3 &&
      dist < 9 &&
      !state.dialog &&
      state.mode === "play";
    if (
      npc.face &&
      speed === 0 &&
      (dist < 6 || !npc.walk || npc.walk.face !== null)
    ) {
      let want: number;
      if (dist < 6) {
        want = Math.atan2(dx, dz);
      } else if (npc.walk) {
        want = npc.walk.face ?? npc.home;
      } else {
        want = npc.home;
      }
      person.root.rotation.y +=
        wrapA(want - person.root.rotation.y) * damp(4, dt);
    }
    animatePerson(person, speed, dt, state.t);
    if (npc.wizard) {
      wizardPose(npc, person, dist);
    }
    if (npc.rod) {
      rodPose(npc, person);
    }
    villagerCheer(npc, person, dist);
    if (!npc.face && dist < 4) {
      person.head.rotation.y = Math.max(
        -1.2,
        Math.min(1.2, Math.atan2(dx, dz) - person.root.rotation.y)
      );
    }
  }
  function wizardPose(npc: Npc, person: Person, dist: number) {
    // Osric: casting, staff high, the other hand weaving; at rest when you come near
    const busy = dist < 3.6 || state.dialog?.npc === npc,
      casting = busy ? 0 : 1;
    person.fixed.arm0 = [
      -0.35 - 1.75 * casting + 0.15 * casting * Math.sin(state.t * 1.3),
      -0.5 + 0.2 * casting,
    ];
    person.fixed.arm1 = [
      -0.4 - 1.0 * casting + 0.35 * casting * Math.sin(state.t * 2.1 + 1),
      -0.6 - 0.5 * casting * (0.5 + 0.5 * Math.sin(state.t * 1.7)),
    ];
    if (npc.staff) {
      npc.staff.rotation.x =
        -(person.fixed.arm0[0] + person.fixed.arm0[1]) - 0.45 * casting; // the staff stays upright in his hand (raised a little forward as he casts)
    }
  }
  function rodPose(npc: Npc, person: Person) {
    // Old Tam: the rod nods, and now and then he tugs it
    const rig = npc.rod;
    if (!rig) {
      return;
    }
    const phase = (state.t * 0.13 + 0.3) % 1,
      tug = phase < 0.08 ? Math.sin((phase / 0.08) * Math.PI) : 0;
    rig.rod.rotation.x = 0.95 - 0.28 * tug + Math.sin(state.t * 0.9) * 0.04;
    person.fixed.arm0 = [-1.0 - 0.45 * tug, -0.5 - 0.2 * tug];
    person.fixed.arm1 = person.fixed.arm0;
    rig.p.root.updateMatrixWorld(true);
    const tip = rig.p.root.localToWorld(
        new THREE.Vector3(
          0,
          2.0 + Math.cos(rig.rod.rotation.x) * 1.3,
          1.6 + Math.sin(rig.rod.rotation.x) * 1.3
        )
      ),
      linePos = rig.lg.attributes.position;
    linePos.setXYZ(0, tip.x, tip.y, tip.z);
    linePos.setXYZ(
      1,
      tip.x + 0.3,
      WATER_Y + Math.sin(state.t * 1.3) * 0.03,
      tip.z
    );
    linePos.needsUpdate = true;
  }
  // once the bells have rung, each villager calls out to you the first time you come near
  function villagerCheer(npc: Npc, person: Person, dist: number) {
    if (
      finaleT() > 1e8 &&
      npc.cheer &&
      !npc.cheered &&
      dist < 8 &&
      Math.abs(player.pos.y - person.root.position.y) < 3 &&
      !state.dialog &&
      !state.bark &&
      state.mode === "play"
    ) {
      npc.cheered = true;
      state.bark = { name: npc.name, text: npc.cheer, t: 3.5 };
      sfx.blip();
    }
  }
  return { update: updateVillager };
}
