// One game step at 60 Hz: the input read and the title/pause flow, talk, the
// controls the knight steps with (none while he can't act), the knight and
// the world a step (physics, the dead, the banners, the trees, the magic, the
// fish) with the hit-stop holding it, the events turned into feel, the
// camera, and then the frame's work list.
import { nearest } from "@df/core/volumes/volumes.ts";
import type { Feedback } from "@df/runtime/fx/feedback.ts";
import type { createRooms } from "@df/runtime/rooms/rooms.ts";
import type { Physics } from "@df/sim/physics.ts";
import type { Scheduler } from "@df/core/time/scheduler.ts";
import * as THREE from "three";
import type { Enemies } from "../actors/enemies/enemies.ts";
import type { Fish } from "../actors/fauna/fish.ts";
import type { createSkulls } from "../actors/fauna/skulls.ts";
import type { Trees } from "../actors/fauna/trees.ts";
import type { Player, StepInput } from "../actors/player/player.ts";
import type { createSword } from "../actors/player/sword.ts";
import { talkStep } from "../presentation/dialog-runtime.ts";
import type { createEventFx } from "../presentation/event-fx.ts";
import type { ChaseInput, FollowCam } from "../presentation/policies/camera.ts";
import type { KnightInput } from "../presentation/policies/input.ts";
import { knightInput } from "../presentation/policies/input.ts";
import type { createRipples } from "../presentation/ripples.ts";
import type { Sfx } from "../presentation/sfx.ts";
import type { createBanners } from "../world/hollowmere/banners.ts";
import type { Level } from "../world/level.ts";
import type { createMagic, Wizard } from "../world/tower/magic.ts";
import type { createFinale } from "./finale.ts";
import type { createInput } from "./menus.ts";
import type { GameState, Npc } from "./types.ts";

/** the controls the knight steps with: the read input, or NONE while he can't act */
export type Controls = Omit<KnightInput, "start" | "shoulder">;
export const NONE: Controls = {
  x: 0,
  y: 0,
  camX: 0,
  camY: 0,
  jump: false,
  jumpHeld: false,
  use: false,
  dash: false,
  diveHeld: false,
  mouseX: 0,
  mouseY: 0,
  attack: false,
};

export interface StepDeps {
  state: GameState;
  player: Player;
  cam: FollowCam;
  camera: THREE.PerspectiveCamera;
  feedback: Feedback;
  sfx: Sfx;
  phys: Physics;
  enemies: Enemies;
  trees: Trees;
  fish: Fish;
  banners: ReturnType<typeof createBanners>;
  magic: ReturnType<typeof createMagic>;
  wizard: Wizard;
  tower: Level["tower"];
  events: ReturnType<typeof createEventFx>;
  ripples: ReturnType<typeof createRipples>;
  sword: ReturnType<typeof createSword>;
  input: ReturnType<typeof createInput>;
  npcs: Npc[];
  gems: ReturnType<typeof createSkulls>["gems"];
  finale: ReturnType<typeof createFinale>;
  updateRooms: ReturnType<typeof createRooms>["updateRooms"];
  frameSystems: Scheduler;
}

export function createGameStep({
  state,
  player,
  cam,
  camera,
  feedback,
  sfx,
  phys,
  enemies,
  trees,
  fish,
  banners,
  magic,
  wizard,
  tower,
  events: { enemyEvents, treeEvents, playerEvents },
  ripples,
  sword: { updateTrail, swingAtVillagers, bladeBase: SWB, bladeTip: SWT },
  input,
  npcs,
  gems,
  finale,
  updateRooms,
  frameSystems,
}: StepDeps) {
  const { startGame, togglePause, flipPage } = input;
  const readInput = () => knightInput(input.readIntents());
  let moveYaw = 0,
    moveSig = "";
  // what the knight glances at: the nearest gem or villager close by
  function lookTarget() {
    let best: THREE.Vector3 | null = null,
      bestDist = 6.5;
    for (const gem of gems) {
      if (!gem.got) {
        const dist = gem.base.distanceTo(player.pos);
        if (dist < bestDist) {
          bestDist = dist;
          best = gem.base;
        }
      }
    }
    for (const npc of npcs) {
      if (npc.hidden) {
        continue;
      }
      const pos = npc.p.root.position,
        dist = Math.hypot(pos.x - player.pos.x, pos.z - player.pos.z);
      if (dist < Math.min(bestDist, 4)) {
        bestDist = dist;
        best = new THREE.Vector3(pos.x, pos.y + 1.5, pos.z);
      }
    }
    return best;
  }
  function step(dt: number) {
    state.t += dt;
    const inp = readInput();
    modeInput(inp);
    const playing = state.mode === "play";
    if (playing) {
      state.playT += dt;
    }
    feedback.tick(dt);

    // talk
    state.prompt = null;
    const near = nearestNpc();
    const talked = talkStep(dt, inp, playing, near, {
      state,
      player,
      sfx,
      finaleT: () => finale.t(),
    });
    if (playing && !near && inp.use && navigator.getGamepads?.()[0]) {
      inp.attack = true;
    }

    const ctl =
      playing && !state.dialog && !talked
        ? inp
        : {
            ...NONE,
            mouseX: playing ? inp.mouseX : 0,
            mouseY: playing ? inp.mouseY : 0,
          };
    if (state.mode === "paused") {
      pausedPose(dt);
    } else {
      playStep(dt, ctl);
    }
    cameraStep(dt, ctl);

    // the per-frame work list, in the order it was declared below
    frameSystems.run({ dt, t: state.t, playing });
  }
  // start, pause, and the condition screen's page flip
  function modeInput(inp: KnightInput) {
    if (inp.start) {
      if (state.mode === "title") {
        startGame();
      } else {
        togglePause();
      }
    }
    if (state.mode === "title" && (inp.jump || inp.use)) {
      startGame();
    }
    if (state.mode === "paused" && inp.shoulder) {
      flipPage();
    }
  }
  // the villager the knight is nearest to (within talking distance)
  function nearestNpc(): Npc | null {
    return nearest(
      player.pos,
      npcs,
      2.6,
      (npc) => npc.p.root.position,
      (npc) => !npc.hidden && Math.abs(npc.p.root.position.y - player.pos.y) < 2
    );
  }
  // paused: the knight keeps breathing on the condition screen (standing, whatever he was doing)
  function pausedPose(dt: number) {
    // paused: the knight keeps breathing on the condition screen (standing, whatever he was doing)
    const savedVel = player.vel.clone(),
      wasGrounded = player.grounded,
      wasSwim = player.swim;
    player.vel.set(0, 0, 0);
    player.grounded = true;
    player.swim = false;
    player.animate(dt, state.t);
    player.vel.copy(savedVel);
    player.grounded = wasGrounded;
    player.swim = wasSwim;
  }
  function playStep(dt: number, ctl: Controls) {
    player.talking = !!state.dialog;
    player.lookAt = lookTarget();
    steadyMoveYaw(ctl);
    // hit-stop: a hit freezes the world for a few frames, so it lands
    // (events are only read on a step the knight actually moved, or the same hit would fire again as it ends)
    const frozen = feedback.freezeTick(dt);
    if (frozen) {
      player.animate(0, state.t);
    } else {
      simStep(dt, ctl);
    }
    if (!frozen) {
      playerEvents.drain(player.events);
    }
    ripples.wake(dt, player);
    if (!frozen) {
      player.animate(dt, state.t);
    }
    updateTrail();
    swingAtVillagers();
  }
  function steadyMoveYaw(ctl: Controls) {
    // keep the walking direction steady while the stick is held, even as the camera swings round (it only
    // catches up when you let go, change direction, or turn the camera yourself)
    const sig = `${Math.sign(Math.round(ctl.x * 3))},${Math.sign(Math.round(ctl.y * 3))}`;
    if (
      Math.hypot(ctl.x, ctl.y) < 0.1 ||
      sig !== moveSig ||
      Math.abs(ctl.camX) + Math.abs(ctl.mouseX) > 0.01
    ) {
      moveYaw = cam.state.yaw;
    }
    moveSig = sig;
  }
  // the world a step: the knight, physics, enemies, banners, trees, magic, fish
  function simStep(dt: number, ctl: StepInput) {
    player.update(dt, ctl, moveYaw, state.t);
    phys.step(dt, state.t);
    enemies.update(dt, state.t, state.mode === "play" && !state.dialog);
    {
      const { sword } = player.hero;
      let blade: [THREE.Vector3, THREE.Vector3] | null = null;
      if (player.hero.anim.trail && sword.visible) {
        sword.updateMatrixWorld(true);
        blade = [
          sword.localToWorld(SWB.clone()),
          sword.localToWorld(SWT.clone()),
        ];
      }
      const body = { pos: player.pos, vel: player.vel, r: 0.42, h: 1.75 };
      banners.update(dt, state.t, body, blade);
    }
    enemyEvents.drain(enemies.events);
    trees.update(dt);
    magic.update(
      dt,
      state.t,
      state.dialog?.npc === wizard || player.pos.distanceTo(tower.osric) < 3.6,
      player.pos
    );
    fish.update(dt, state.t);
    treeEvents.drain(trees.events);
  }
  function cameraStep(dt: number, ctl: ChaseInput) {
    if (state.mode === "title") {
      // attract mode: a slow orbit over the plaza
      const angle = Math.sin(state.t * 0.07) * 0.55;
      camera.position.set(
        Math.sin(angle) * 26,
        7.5 + Math.sin(state.t * 0.3) * 1.0,
        14 + Math.cos(angle) * 8
      );
      camera.lookAt(0, 12, -34);
    } else if (state.mode === "play") {
      updateRooms(dt);
      cam.update(dt, player, ctl);
      feedback.jitter(camera.position, dt);
    } else if (state.mode === "finale") {
      finale.runFinale(dt);
    }
  }
  return step;
}
