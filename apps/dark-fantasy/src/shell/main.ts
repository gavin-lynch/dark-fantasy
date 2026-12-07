// Hollowmere: a small dark-fantasy PS1-style game. A knight in a village stuck in endless dusk under Blackspire
// Keep: run, jump, climb, swim, and gather the fifteen soul shards.

import { uniforms } from "@df/render/material/uniforms.ts";
import { features } from "@df/render/material/context.ts";
import { setFog } from "@df/render/material/context.ts";
import { setLight } from "@df/render/material/context.ts";
import { nearest } from "@df/core/volumes/volumes.ts";
import { applyEnv } from "@df/runtime/env/env.ts";
import * as THREE from "three";
import { talkStep } from "../presentation/dialog-runtime.ts";
import type { PartToggle } from "../presentation/hud-screens.ts";
import { HollowmereHud } from "../presentation/hud-screens.ts";
import { buildLevel, WATER_Y } from "../world/level.ts";
import { pickLook } from "../presentation/look.ts";
import type { StepInput } from "../actors/player/player.ts";
import { Player } from "../actors/player/player.ts";
import type { ChaseInput } from "../presentation/policies/camera.ts";
import { createFollowCam } from "../presentation/policies/camera.ts";
import { DUSK_ENV } from "../presentation/policies/climate.ts";
import { HOLLOWMERE_FEEL } from "../presentation/policies/feel.ts";
import { hollowmereFx } from "../presentation/policies/fx.ts";
import type { KnightInput } from "../presentation/policies/input.ts";
import {
  HOLLOWMERE_INPUT,
  knightInput,
} from "../presentation/policies/input.ts";
import { Sfx } from "../presentation/sfx.ts";
import { FOG_COLOR } from "../presentation/texture-painters.ts";

import { waveY } from "@df/sim/water.ts";
import { Physics } from "@df/sim/physics.ts";

import { createInput } from "./menus.ts";
import { Scheduler } from "@df/core/time/scheduler.ts";
import { Feedback } from "@df/runtime/fx/feedback.ts";
import { createFx } from "@df/runtime/fx/particles.ts";
import { createRooms } from "@df/runtime/rooms/rooms.ts";
import { createSword } from "../actors/player/sword.ts";
import { createAmbient } from "../world/hollowmere/ambient.ts";
import { createBloom } from "../world/hollowmere/crystal.ts";
import { SWORD_OUCH, SWORD_OUCH_DAWN } from "../content/dialogue.ts";
import { FOES } from "../content/foes.ts";
import { readFlags } from "./flags.ts";
import { populate } from "../world/populate.ts";
import { createBanners } from "../world/hollowmere/banners.ts";
import { createEmbers } from "../presentation/embers.ts";
import { createRipples } from "../presentation/ripples.ts";
import { createEventFx } from "../presentation/event-fx.ts";
import { createPauseView } from "../presentation/pause-view.ts";
import {
  createVillagerAI,
  giveWalks,
  stageVillagers,
} from "../actors/villagers.ts";
import { createMagic, createWizard } from "../world/tower/magic.ts";
import type { Foe } from "../actors/enemies/enemies.ts";
import { Enemies } from "../actors/enemies/enemies.ts";
import { buildFar } from "../world/far/far.ts";
import { createFinale } from "./finale.ts";
import { Fish } from "../actors/fauna/fish.ts";
import { gemGeometry } from "../actors/fauna/gem.ts";
import { createKeep } from "../world/keep/keep.ts";
import { KNIGHT } from "../actors/player/knight.ts";
import { ATTACKS } from "../actors/player/knight-clips.ts";
import { HOLLOWMERE } from "../content/level-spec.ts";
import { createSkulls } from "../actors/fauna/skulls.ts";
import type { TreeItem } from "../actors/fauna/trees.ts";
import { Trees } from "../actors/fauna/trees.ts";
import { HollowmereProps } from "../world/shared/props.ts";
import type { GameMode, GameState, Npc } from "./types.ts";
import { Clock } from "@df/core/time/clock.ts";
import { boot } from "@df/runtime/shell/boot.ts";
import { startLoop } from "@df/runtime/shell/loop.ts";
import { ModeStack } from "@df/runtime/shell/modes.ts";

interface FogTail {
  a: number;
  near: number;
  far: number;
}
type FogArgs = [string, number, number, FogTail | null];
/** the controls the knight steps with: the read input, or NONE while he can't act */
type Controls = Omit<KnightInput, "start" | "shoulder">;

const flags = readFlags(location.search);
const look = pickLook(flags.look);
const { canvas, frame, scene, camera, ready } = await boot({ look });

// the GTE lights for everything that moves: the moon, a violet fill from the south, a little warm bounce
applyEnv(DUSK_ENV);
setLight(2, new THREE.Vector3(0, -1, 0), new THREE.Color("#8a5a3a"), 0.16);
// a near depth cue, then a long thin tail so the far lands fade in layers out to the horizon
// — the shape comes from the look; the colour is the valley's weather
const FOG: FogArgs = [FOG_COLOR, look.fog.near, look.fog.far, look.fog.tail];
setFog(...FOG);

const level = await buildLevel(scene, HOLLOWMERE, flags.levelFiles);
const { world } = level;
const far = buildFar(scene, level); // the lands beyond the valley, out to the horizon
const sfx = new Sfx();
const hud = new HollowmereHud();
// the camera's fov is always set as it would be for a 4:3 picture; a taller picture (a phone held upright) keeps the
// same view across and widens the vertical angle to match, so it sees more above and below (applied in render())
const vfov = (fov: number) =>
  frame.aspect >= 4 / 3 - 1e-3
    ? fov
    : (2 *
        Math.atan((Math.tan((fov * Math.PI) / 360) * (4 / 3)) / frame.aspect) *
        180) /
      Math.PI;
document.fonts
  ?.load('8px "Press Start 2P"')
  .then(() => hud.clearCache())
  .catch(() => {
    /* no-op */
  });

// the hit-feel numbers (hit-stop, shake, the HUD flashes) live in one system
const feedback = new Feedback(HOLLOWMERE_FEEL);

// ---------- skulls (the collectables) and the particle bits ----------
// the particles run on kit/fx.ts with Hollowmere's sprays (policies/fx.ts), the skulls in skulls.ts
const gemGeo = gemGeometry();
const { fx, updateBits } = createFx({ scene, geo: gemGeo });
const { burst, splash, dust } = hollowmereFx(fx, WATER_Y);
const skulls = createSkulls({
  feedback,
  scene,
  world,
  level,
  sfx,
  gemGeo,
  burst,
  onAllGems: () => finale.startFinale(),
});
const { gems, GEM_COLS, update: updateSkulls, returnSkulls } = skulls;

// ---------- state ----------
const state: GameState = {
  mode: flags.play ? "play" : "title",
  t: 0,
  gems: 0,
  total: gems.length,
  flash: 0,
  allDone: 0,
  prompt: null,
  promptKey: "E",
  dialog: null,
  toast: null,
  toastT: 0,
  music: true,
  toggles: [],
  page: 0,
  playT: 0,
  // hit-feel numbers live in the Feedback system below
  hp: 8,
  maxHp: 8,
  downFade: 0,
  dying: null,
  boss: null,
};
const modes = new ModeStack<GameMode>(state.mode, (mode) => {
  state.mode = mode;
});
// ---------- villagers (actors/villagers.ts) ----------
const npcs = stageVillagers(scene, world, level);

// ---------- physics: the props, the hanging signs, the rope bridge and the boat ----------
// ---------- Osric the Stargazer, practising his magic out on the landing before his tower's door (world/tower/magic.ts) ----------
const { tower } = level;
const wizard = createWizard({
  scene,
  world,
  tower,
  npcs,
  state,
  feedback,
  sfx,
  fx,
  knight: () => player,
});
const magic = createMagic({ scene, tower, fx, sfx, wizard });

const phys = new Physics(world, scene, sfx);
const props = new HollowmereProps(phys, level.atlas);
const boat = populate({
  level,
  phys,
  props,
  gems,
  fx,
  splash,
  dust,
  spawnEmber: (pos) => embers.spawn(pos),
});
const player = new Player(
  scene,
  world,
  phys,
  level.atlas,
  level.spawn,
  level.spawnYaw,
  sfx,
  KNIGHT
);
const cam = createFollowCam(camera, world);

// ---------- villagers stroll a little (content/walks.ts) ----------
// They're moving capsules, so you bump into them rather than walk through.
giveWalks(npcs, phys);
const villagerAI = createVillagerAI({
  world,
  state,
  player,
  sfx,
  finaleT: () => finale.t(),
});

const ripples = createRipples(scene);
const { ripple } = ripples;

// ---------- life in the mere: schools of little fish, big carp, and a shark further out (fish.js) ----------
const fish = new Fish(scene, {
  world,
  player,
  sfx,
  splash: (pos, big) => splash(pos, big ? 16 : 7),
  ripple,
});

const banners = createBanners({ scene, phys, world, sfx });

// ---------- the dead: grave thralls, gloom bats and barrow brutes across the land (none in the village) ----------
const enemies = new Enemies(scene, {
  world,
  phys,
  player,
  sfx,
  atlas: level.atlas,
});
// the valley's trees, each one fellable (trees.js); the sword finds them as it finds the dead
const trees = new Trees(scene, level, props, sfx);
player.enemies = (() => [
  ...enemies.targets(),
  ...trees.targets(),
]) as typeof player.enemies;
// the sword's targets all come from those two lists: a tree, or one of the dead
player.foeHit = (foe, dir, power, dmg, hitStep) =>
  foe.tree
    ? trees.hit(foe as TreeItem, dir, power, dmg)
    : enemies.hurt(foe as Foe, dir, power, dmg, hitStep);
for (const [kind, x, z, spawnOpts = {}] of FOES) {
  enemies.spawn(
    kind,
    x,
    world.ground(x, z, spawnOpts.feet ?? 99).y +
      (kind === "bat" ? (spawnOpts.alt ?? 3) : 0),
    z,
    spawnOpts
  );
}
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
const embers = createEmbers({ scene, fx, sfx, feedback, state });

let { fps30 } = flags;
const toggleList = (): PartToggle[] => {
  const contextFeatures = features();
  const frameFeatures = frame.features();
  return [
    ["1", "VERTEX SNAP", contextFeatures.snap],
    ["2", "AFFINE TEXTURES", contextFeatures.affine],
    ["3", "15-BIT + DITHER", frameFeatures.quantize],
    ["4", "320 X 240", frameFeatures.lowRes],
    ["5", "30 FPS", fps30],
    ["6", "CRT", frameFeatures.crt],
  ];
};
function toast(msg: string | null) {
  state.toast = msg;
  state.toastT = 2.2;
}

// ---------- the night's small motions, and the keep's furniture ----------
// the crows, smoke and wisps now live in ambient.ts; the bell, great doors,
// beam and ghost in keep.ts
const ambient = createAmbient({
  scene,
  level,
  world,
  camera,
  gemGeo,
  dawnK: () => finale.dawnK(),
});
const keep = createKeep({ scene, level, phys, npcs });

// ---------- the dawn crystal (crystal.ts): it grows the first time you come back to the square after dawn ----------
const bloom = createBloom({
  scene,
  level,
  state,
  player,
  sfx,
  gemGeo,
  gemCols: GEM_COLS,
  fx,
  finaleT: () => finale.t(),
});

// ---------- the sword: its trail, what a hit looks and sounds like, villagers' opinions of it ----------
// the sword now lives in sword.ts (HIT_COL is shared with the enemies' death bursts)
const {
  updateTrail,
  swordHit,
  swingAtVillagers,
  bladeBase: SWB,
  bladeTip: SWT,
} = createSword({
  attacks: ATTACKS,
  feedback,
  scene,
  state,
  sfx,
  player,
  npcs,
  fx,
  finaleT: () => finale.t(),
  ouch: SWORD_OUCH,
  ouchDawn: SWORD_OUCH_DAWN,
  sword: KNIGHT.sword,
});

// the finale itself now lives in finale.ts; it is built just below, after NONE

if (flags.at !== null) {
  const [x, z] = flags.at;
  player.respawn(new THREE.Vector3(x, world.ground(x, z, 99).y, z));
}
if (flags.yawDeg !== null) {
  player.facing = (flags.yawDeg * Math.PI) / 180;
}
cam.snap(player);

// ---------- input ----------
// the input system now lives in input.ts: keyboard, mouse, gamepad and touch,
// plus the title/pause flow and the PS1 feature toggles
const input = createInput({
  state,
  modes,
  sfx,
  cam,
  player,
  frame,
  hud,
  canvas,
  toast,
  fps30: {
    get: () => fps30,
    set: (v) => {
      fps30 = v;
      clock.renderEvery = v ? 1 / 30 : 0;
    },
  },
  map: HOLLOWMERE_INPUT,
});
const { startGame, togglePause, flipPage, toggle } = input;
const readInput = () => knightInput(input.readIntents());

let moveYaw = 0,
  moveSig = "";
// ---------- rooms: the camera's way in, walls and roofs that fade, a name card ----------
// the rooms system now lives in rooms.ts
const { updateRooms } = createRooms({
  state,
  level,
  player,
  camera,
  focus: cam.policy,
});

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

// ---------- the game step (60 Hz) ----------
const NONE: Controls = {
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

// the finale (see finale.ts): every shard found
const finale = createFinale({
  scene,
  camera,
  cam,
  player,
  sfx,
  level,
  enemies,
  state,
  modes,
  gemCount: gems.length,
  gemGeo,
  gemCols: GEM_COLS,
  fog: FOG,
  under: () => under,
  burst,
  beam: keep.beam,
  crows: ambient.crows,
  openDoors: keep.openDoors,
  ringBell: keep.ringBell,
  onFinaleEnd: () => {
    keep.ghost.hidden = false;
    keep.ghost.p.root.visible = true;
  },
  camNone: NONE,
});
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
const { enemyEvents, treeEvents, playerEvents } = createEventFx({
  fx,
  dust,
  splash,
  ripple,
  feedback,
  sfx,
  state,
  toast,
  swordHit,
  spawnEmber: (pos) => embers.spawn(pos),
});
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
function worldStep(dt: number) {
  // the world moving
  level.sails.rotation.z -= dt * 0.35;
  ambient.updateNight(dt, state.t);
  keep.update(dt, state.t);
  finale.stepDawn(dt);
  if (keep.beam.visible && finale.t() > 50) {
    keep.beam.material.setColor("#ffe8a8", 0.3 + 0.06 * Math.sin(state.t * 2));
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
  state.flash = Math.max(0, state.flash - dt * 2.2);
  state.toastT -= dt;
  state.allDone = Math.max(0, state.allDone - dt);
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
    state.downFade = Math.max(0, state.downFade - dt * 1.4);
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

const pauseView = createPauseView({ scene, camera, player, vfov });

let under = false;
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

function render() {
  camera.aspect = frame.aspect;
  const paused = state.mode === "paused",
    heldCam = paused && {
      pos: camera.position.clone(),
      q: camera.quaternion.clone(),
      fov: camera.fov,
    };
  if (paused) {
    pauseView.place(state.t);
    camera.layers.set(1);
  }
  level.sky.position.copy(camera.position);
  // under water: blue-green tint, a wavy picture, close murky fog, muffled sound
  const isUnder =
    !paused &&
    camera.position.y < waveY(camera.position.x, camera.position.z, state.t);
  if (isUnder !== under) {
    under = isUnder;
    if (isUnder) {
      setFog("#1e5a74", 1.5, 18);
    } else {
      setFog(...FOG);
    }
    sfx.underwater(isUnder);
  }
  frame.underwater = isUnder ? 1 : 0;
  frame.time = state.t;
  state.toggles = toggleList();
  hud.draw(state, feedback);
  hud.tex.needsUpdate = true;
  frame.hud = hud.tex;
  const { fov } = camera;
  camera.fov = vfov(fov);
  camera.updateProjectionMatrix();
  frame.render(scene, camera);
  camera.fov = fov;
  camera.updateProjectionMatrix();
  ready(); // the first frame is up: NOW LOADING fades
  if (heldCam) {
    camera.layers.set(0);
    camera.position.copy(heldCam.pos);
    camera.quaternion.copy(heldCam.q);
    camera.fov = heldCam.fov;
    camera.updateProjectionMatrix();
  }
}

// ---------- the loop: logic at 60 Hz, picture at 30 fps (like most PS1 3D games) ----------
const { fixedT } = flags;
const clock = new Clock(performance.now(), {
  step: 1 / 60,
  renderEvery: fps30 ? 1 / 30 : 0,
});
startLoop(clock, {
  step,
  render:
    fixedT === null
      ? render
      : () => {
          state.t = fixedT;
          render();
        },
  frozen: fixedT !== null,
});

// for poking at it from the console
(window as unknown as { game: Record<string, unknown> }).game = {
  state,
  player,
  cam,
  camera,
  frame,
  level,
  U: uniforms,
  world,
  gems,
  npcs,
  sfx,
  toggle,
  phys,
  boat,
  THREE,
  enemies,
  far,
  banners: banners.list,
  spawnEmber: embers.spawn,
  trees,
  fish,
  step(n = 1) {
    for (let i = 0; i < n; i += 1) {
      step(clock.step);
    }
    render();
  },
  render,
  start: startGame,
  view(x: number, y: number, z: number, tx: number, ty: number, tz: number) {
    modes.reset("shot");
    camera.position.set(x, y, z);
    camera.lookAt(tx, ty, tz);
    render();
  },
  go(x: number, z: number, yaw: number | null) {
    state.dying = null;
    player.respawn(
      new THREE.Vector3(x, world.ground(x, z, 99).y, z),
      yaw === null ? null : (yaw * Math.PI) / 180
    );
    cam.snap(player);
    modes.reset("play");
    render();
  },
};
