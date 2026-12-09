// Hollowmere: a small dark-fantasy PS1-style game. A knight in a village stuck in endless dusk under Blackspire
// Keep: run, jump, climb, swim, and gather the fifteen soul shards.
import * as THREE from "three";
import { setFog, setLight } from "@df/render/material/context.ts";
import { applyEnv } from "@df/runtime/env/env.ts";
import { Physics } from "@df/sim/physics.ts";
import { Feedback } from "@df/runtime/fx/feedback.ts";
import { createFx } from "@df/runtime/fx/particles.ts";
import { createRooms } from "@df/runtime/rooms/rooms.ts";
import { Clock } from "@df/core/time/clock.ts";
import { boot } from "@df/runtime/shell/boot.ts";
import { startLoop } from "@df/runtime/shell/loop.ts";
import { ModeStack } from "@df/runtime/shell/modes.ts";
import { Fish } from "../actors/fauna/fish.ts";
import { gemGeometry } from "../actors/fauna/gem.ts";
import { createSkulls } from "../actors/fauna/skulls.ts";
import { createFoes } from "../actors/foes.ts";
import { ATTACKS } from "../actors/player/knight-clips.ts";
import { KNIGHT } from "../actors/player/knight.ts";
import { Player } from "../actors/player/player.ts";
import { createSword } from "../actors/player/sword.ts";
import {
  createVillagerAI,
  giveWalks,
  stageVillagers,
} from "../actors/villagers.ts";
import { SWORD_OUCH, SWORD_OUCH_DAWN } from "../content/dialogue.ts";
import { HOLLOWMERE } from "../content/level-spec.ts";
import { createEmbers } from "../presentation/embers.ts";
import { createEventFx } from "../presentation/event-fx.ts";
import { HollowmereHud } from "../presentation/hud-screens.ts";
import { pickLook } from "../presentation/look.ts";
import { FOG_COLOR } from "../presentation/painters/sky.ts";
import { createFollowCam } from "../presentation/policies/camera.ts";
import { DUSK_ENV } from "../presentation/policies/climate.ts";
import { HOLLOWMERE_FEEL } from "../presentation/policies/feel.ts";
import { hollowmereFx } from "../presentation/policies/fx.ts";
import { HOLLOWMERE_INPUT } from "../presentation/policies/input.ts";
import { createRipples } from "../presentation/ripples.ts";
import { Sfx } from "../presentation/sfx.ts";
import { buildFar } from "../world/far/far.ts";
import { createAmbient } from "../world/hollowmere/ambient.ts";
import { createBanners } from "../world/hollowmere/banners.ts";
import { createBloom } from "../world/hollowmere/crystal.ts";
import { createKeep } from "../world/keep/keep.ts";
import { WATER_Y } from "../content/heights.ts";
import { buildLevel } from "../world/level.ts";
import { populate } from "../world/populate.ts";
import { HollowmereProps } from "../world/shared/props.ts";
import { createMagic, createWizard } from "../world/tower/magic.ts";
import { exposeDebug } from "./debug.ts";
import { createFinale } from "./finale.ts";
import { readFlags } from "./flags.ts";
import { createInput } from "./menus.ts";
import type { FogArgs } from "./render.ts";
import { createRender } from "./render.ts";
import { newGameState } from "./state.ts";
import { createGameStep, NONE } from "./step.ts";
import { createFrameSystems } from "./systems.ts";
import type { GameMode } from "./types.ts";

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
document.fonts
  ?.load('8px "Press Start 2P"')
  .then(() => hud.clearCache())
  .catch(() => {
    /* no-op */
  });

// the hit-feel numbers (hit-stop, shake, the HUD flashes) live in one system
const feedback = new Feedback(HOLLOWMERE_FEEL);

// ---------- skulls (the collectables) and the particle bits ----------
// the particles run on @df/runtime/fx/particles.ts with Hollowmere's sprays (policies/fx.ts)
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

const state = newGameState(flags.play, gems.length);
const modes = new ModeStack<GameMode>(state.mode, (mode) => {
  state.mode = mode;
});
// ---------- villagers (actors/villagers.ts) ----------
const npcs = stageVillagers(scene, world, level);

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

// ---------- physics: the props, the hanging signs, the rope bridge and the boat ----------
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

// ---------- life in the mere: schools of little fish, big carp, and a shark further out (actors/fauna/fish.ts) ----------
const fish = new Fish(scene, {
  world,
  player,
  sfx,
  splash: (pos, big) => splash(pos, big ? 16 : 7),
  ripple,
});

const banners = createBanners({ scene, phys, world, sfx });

// ---------- the dead and the fellable trees (actors/foes.ts) ----------
const { enemies, trees } = createFoes({
  scene,
  world,
  phys,
  player,
  sfx,
  level,
  props,
});
const embers = createEmbers({ scene, fx, sfx, feedback, state });

let { fps30 } = flags;
function toast(msg: string | null) {
  state.toast = msg;
  state.toastT = 2.2;
}

// ---------- the night's small motions (crows, smoke, wisps), and the keep's furniture (bell, doors, beam, ghost) ----------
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
const sword = createSword({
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

if (flags.at !== null) {
  const [x, z] = flags.at;
  player.respawn(new THREE.Vector3(x, world.ground(x, z, 99).y, z));
}
if (flags.yawDeg !== null) {
  player.facing = (flags.yawDeg * Math.PI) / 180;
}
cam.snap(player);

// ---------- input: the devices, the title/pause flow and the PS1 feature toggles (shell/menus.ts) ----------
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
const { startGame, toggle } = input;

// ---------- rooms: the camera's way in, walls and roofs that fade, a name card ----------
const { updateRooms } = createRooms({
  state,
  level,
  player,
  camera,
  focus: cam.policy,
});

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
  under: () => view.under(),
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
const events = createEventFx({
  fx,
  dust,
  splash,
  ripple,
  feedback,
  sfx,
  state,
  toast,
  swordHit: sword.swordHit,
  spawnEmber: (pos) => embers.spawn(pos),
});

// ---------- the picture, the frame's work list and the step (shell/) ----------
const view = createRender({
  scene,
  camera,
  frame,
  level,
  state,
  sfx,
  hud,
  feedback,
  player,
  fog: FOG,
  ready,
  fps30: () => fps30,
  invertY: input.invertY,
});
const frameSystems = createFrameSystems({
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
});
const step = createGameStep({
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
  events,
  ripples,
  sword,
  input,
  npcs,
  gems,
  finale,
  updateRooms,
  frameSystems,
});
const { render } = view;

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

exposeDebug({
  state,
  player,
  cam,
  camera,
  frame,
  level,
  world,
  gems,
  npcs,
  sfx,
  toggle,
  phys,
  boat,
  enemies,
  far,
  banners,
  embers,
  trees,
  fish,
  step,
  render,
  clock,
  startGame,
  modes,
});
