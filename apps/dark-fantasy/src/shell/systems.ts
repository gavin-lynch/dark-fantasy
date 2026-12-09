// The frame's work list and the world's own clockwork: the far lands, the
// skulls, the sparks, the rings, the dawn crystal, the villagers, the world
// ticking over (sails, the night, the keep, the dawn, the fires, the music),
// the embers, falling and rising again, and a brute's name over the fight.
import { decay } from "@df/core/anim/feel.ts";
import { uniforms } from "@df/render/material/uniforms.ts";
import type { Feedback } from "@df/runtime/fx/feedback.ts";
import type { createFx } from "@df/runtime/fx/particles.ts";
import type { FollowCam } from "../presentation/policies/camera.ts";
import { Scheduler } from "@df/core/time/scheduler.ts";
import type { World } from "@df/sim/world.ts";
import * as THREE from "three";
import type { Enemies } from "../actors/enemies/enemies.ts";
import type { createSkulls } from "../actors/fauna/skulls.ts";
import type { Player } from "../actors/player/player.ts";
import type { createVillagerAI } from "../actors/villagers.ts";
import type { createEmbers } from "../presentation/embers.ts";
import type { createRipples } from "../presentation/ripples.ts";
import type { Sfx } from "../presentation/sfx.ts";
import type { buildFar } from "../world/far/far.ts";
import type { createAmbient } from "../world/hollowmere/ambient.ts";
import type { createBloom } from "../world/hollowmere/crystal.ts";
import type { createKeep } from "../world/keep/keep.ts";
import type { Level } from "../world/level.ts";
import type { createFinale } from "./finale.ts";
import type { GameState, Npc } from "./types.ts";

type Skulls = ReturnType<typeof createSkulls>;

export interface SystemsDeps {
  state: GameState;
  player: Player;
  cam: FollowCam;
  level: Level;
  world: World;
  sfx: Sfx;
  feedback: Feedback;
  enemies: Enemies;
  far: ReturnType<typeof buildFar>;
  ambient: ReturnType<typeof createAmbient>;
  keep: ReturnType<typeof createKeep>;
  finale: ReturnType<typeof createFinale>;
  bloom: ReturnType<typeof createBloom>;
  ripples: ReturnType<typeof createRipples>;
  embers: ReturnType<typeof createEmbers>;
  villagerAI: ReturnType<typeof createVillagerAI>;
  npcs: Npc[];
  updateSkulls: Skulls["update"];
  updateBits: ReturnType<typeof createFx>["updateBits"];
  returnSkulls: Skulls["returnSkulls"];
  toast: (msg: string | null) => void;
}

export function createFrameSystems({
  state,
  player,
  cam,
  level,
  world,
  sfx,
  feedback,
  enemies,
  far,
  ambient,
  keep,
  finale,
  bloom,
  ripples,
  embers,
  villagerAI,
  npcs,
  updateSkulls,
  updateBits,
  returnSkulls,
  toast,
}: SystemsDeps) {
  // falling: you rise again where you began, in the square, with full life, and every skull you'd gathered goes back to
  // where it lay (until the bells have rung: then there's nothing left to lose). The dead you put down stay down; the
  // rest give up the chase and go home
  function revive() {
    const { spawn } = level;
    player.respawn(
      new THREE.Vector3(spawn.x, world.ground(spawn.x, spawn.z, 99).y, spawn.z),
      level.spawnYaw
    );
    player.hp = player.maxHp;
    player.invulnT = 2.5;
    cam.snap(player);
    enemies.calm();
    state.dying = null;
    const lost = finale.t() < 0 ? returnSkulls(state) : 0;
    toast(lost ? `${lost} SKULL${lost > 1 ? "S" : ""} LOST` : "YOU RISE AGAIN"); // short: it sits top right, clear of the soul meter
    if (lost) {
      state.toastT = 4; // long enough to read
    }
  }
  function worldStep(dt: number) {
    // the world moving
    level.sails.rotation.z -= dt * 0.35;
    ambient.updateNight(dt, state.t);
    keep.update(dt, state.t);
    finale.stepDawn(dt);
    if (keep.beam.visible && finale.t() > 50) {
      keep.beam.material.setColor(
        "#ffe8a8",
        0.3 + 0.06 * Math.sin(state.t * 2)
      );
    }
    level.fireMat.setColor(
      "#ffffff",
      0.78 +
        0.14 * Math.sin(state.t * 17.3) * Math.sin(state.t * 6.1) +
        0.08 * Math.sin(state.t * 31)
    );
    if (state.area) {
      state.area.t -= dt;
      if (state.area.t <= 0) {
        state.area = null;
      }
    }
    uniforms.uTime.value = state.t;
    sfx.sea(Math.max(0, Math.min(1, (player.pos.z - 2) / 16)), state.t);
    sfx.tick(
      dt,
      state.t,
      Math.hypot(player.pos.x - level.keepTop.x, player.pos.z - level.keepTop.z)
    );
    state.flash = decay(state.flash, 2.2, dt);
    state.toastT -= dt;
    state.allDone = decay(state.allDone, 1, dt);
    if (state.bark) {
      state.bark.t -= dt;
      if (state.bark.t <= 0) {
        state.bark = null;
      }
    }
  }
  function dyingStep(dt: number) {
    // falling: the knight sinks to one knee, the picture goes dark red, and he rises again in the square (revive())
    if (state.dying === null && player.downedT > 0) {
      state.dying = 0;
      sfx.fall();
    }
    if (state.dying === null) {
      state.downFade = decay(state.downFade, 1.4, dt);
    } else {
      state.dying += dt;
      state.downFade = Math.min(1, Math.max(0, (state.dying - 1.1) / 0.9));
      if (state.dying > 2.5) {
        revive();
      }
    }
    feedback.tickMeters(dt);
    state.hp = player.hp;
    state.maxHp = player.maxHp;
  }
  function updateBoss() {
    // a brute you're fighting puts its name up
    let boss: (typeof enemies.list)[number] | null = null;
    for (const foe of enemies.list) {
      if (
        foe.kind === "brute" &&
        foe.alive &&
        !["idle", "return", "buried"].includes(foe.state) &&
        foe.pos.distanceTo(player.pos) < 18
      ) {
        boss = foe;
      }
    }
    state.boss =
      boss && state.mode === "play"
        ? { name: "BARROW BRUTE", hp: Math.max(0, boss.hp), max: boss.K.hp }
        : null;
  }
  // ---------- the frame's work list ----------
  // every per-frame job the world runs, in order, as systems (engine/scheduler.ts).
  // The gates read the context: `playing` is the common one; jobs that must run
  // under the title card or the finale leave `when` out.
  const frameSystems = new Scheduler();
  frameSystems
    .add({ name: "far", update: (dt, c) => far.update(dt, c.t) })
    .add({
      name: "skulls",
      update: (dt, c) => updateSkulls(dt, c.playing, state, player),
    })
    .add({ name: "bits", update: (dt) => updateBits(dt) })
    .add({ name: "rings", update: (dt, c) => ripples.update(dt, c.t) })
    .add({ name: "bloom", update: (dt, c) => bloom.update(dt, c.t) })
    .add({
      name: "villagers",
      update: (dt) => {
        for (const n of npcs) {
          villagerAI.update(n, dt);
        }
      },
    })
    .add({ name: "world", update: (dt) => worldStep(dt) })
    .add({ name: "embers", update: (dt) => embers.update(dt, player) })
    .add({ name: "dying", update: (dt) => dyingStep(dt) })
    .add({ name: "boss", update: () => updateBoss() });
  return frameSystems;
}
