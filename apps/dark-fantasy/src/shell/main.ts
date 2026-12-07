// Hollowmere: a small dark-fantasy PS1-style game. A knight in a village stuck in endless dusk under Blackspire
// Keep: run, jump, climb, swim, and gather the fifteen soul shards.

import type { MatMesh } from "@df/render/material/material.ts";
import { mat } from "@df/render/material/material.ts";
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
import { KEEP_Y } from "../world/hollowmere/terrain.ts";
import { pickLook } from "../presentation/look.ts";
import type { PlayerEvent, StepInput } from "../actors/player/player.ts";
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

import { Banner } from "@df/runtime/props/banner.ts";
import { EventRouter } from "@df/core/time/events.ts";
import { createInput } from "./menus.ts";
import { Scheduler } from "@df/core/time/scheduler.ts";
import { Feedback } from "@df/runtime/fx/feedback.ts";
import { createFx } from "@df/runtime/fx/particles.ts";
import { createRooms } from "@df/runtime/rooms/rooms.ts";
import type { SwordHitEvent } from "../actors/player/sword.ts";
import { createSword, HIT_COL } from "../actors/player/sword.ts";
import { createAmbient } from "../world/hollowmere/ambient.ts";
import { bannerTexture } from "../presentation/banner-art.ts";
import { createBloom } from "../world/hollowmere/crystal.ts";
import { SWORD_OUCH, SWORD_OUCH_DAWN } from "../content/dialogue.ts";
import { FOES } from "../content/foes.ts";
import { readFlags } from "./flags.ts";
import {
  createVillagerAI,
  giveWalks,
  stageVillagers,
} from "../actors/villagers.ts";
import { createMagic, createWizard } from "../world/tower/magic.ts";
import type { EnemyEvent, Foe } from "../actors/enemies/enemies.ts";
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
import type { TreeEvent, TreeItem } from "../actors/fauna/trees.ts";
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
interface Ember {
  g: THREE.Group;
  base: THREE.Vector3;
  t: number;
  /** set once the ember has started flying to the knight */
  pull?: { t: number; p: THREE.Vector3; v: THREE.Vector3 };
}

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
for (const prop of level.props) {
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

// ---------- life in the mere: schools of little fish, big carp, and a shark further out (fish.js) ----------
const fish = new Fish(scene, {
  world,
  player,
  sfx,
  splash: (pos, big) => splash(pos, big ? 16 : 7),
  ripple,
});

// ---------- banners of cloth: in the square on the way up to the avenue, and a pair in the keep's courtyard ----------
// (in the keep's courtyard, a pair either side of the way in, so the view to the hall stays open)
const banners = [
  new Banner(scene, phys, {
    texture: bannerTexture(),
    pos: new THREE.Vector3(0, world.H(0, -12), -12),
    yaw: 0,
    sfx,
  }),
  ...[-1, 1].map(
    (side) =>
      new Banner(scene, phys, {
        texture: bannerTexture(),
        pos: new THREE.Vector3(side * 4.9, KEEP_Y, -72.0),
        yaw: 0,
        sfx,
      })
  ),
];
// a gusty breeze off the mere (the cloth and nothing else feels it, so far)
const windAt = (t: number) => {
  const gust =
    2.2 +
    1.7 * Math.sin(t * 0.61) * Math.sin(t * 0.23 + 1.3) +
    0.8 * Math.sin(t * 1.9 + Math.sin(t * 0.7) * 2);
  return new THREE.Vector3(0.55 * gust, 0, -0.84 * gust);
};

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
// life embers: dropped by the dead and now and then by smashed pots and urns; each gives back three. Come near
// and one comes to you, the way a gem flies to a little dragon (you can take them at full health too)
const EMBER_GEO = (() => {
  const geo = new THREE.OctahedronGeometry(0.26, 0)
    .scale(1, 1.35, 1)
    .toNonIndexed();
  geo.computeVertexNormals();
  return geo;
})();
const embers: Ember[] = [];
function spawnEmber(pos: THREE.Vector3Like) {
  const ember = new THREE.Group();
  ember.add(
    new THREE.Mesh(
      EMBER_GEO,
      mat({ color: "#ff3048", amb: 0.9, intensity: 1.35 })
    )
  );
  const halo = new THREE.Mesh(
    EMBER_GEO,
    mat({
      color: "#ff6070",
      mode: "unlit",
      blend: "add",
      intensity: 0.35,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  halo.scale.setScalar(1.9);
  halo.renderOrder = 3;
  ember.add(halo);
  scene.add(ember);
  embers.push({
    g: ember,
    base: new THREE.Vector3(pos.x, pos.y + 0.75, pos.z),
    t: 0,
  });
}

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
// ripples: rings that spread on the water and fade (B + F, the colour going to black)
const rings: { m: MatMesh; t: number; size: number }[] = [];
let rippleT = 0;
const RING_GEO = (() => {
  const verts: number[] = [],
    segments = 12;
  for (let k = 0; k < segments; k += 1) {
    const angle0 = (k / segments) * Math.PI * 2,
      angle1 = ((k + 1) / segments) * Math.PI * 2,
      ringPoint = (t: number, r: number) => [
        Math.cos(t) * r,
        0,
        Math.sin(t) * r,
      ];
    verts.push(
      ...ringPoint(angle0, 0.82),
      ...ringPoint(angle1, 1),
      ...ringPoint(angle0, 1),
      ...ringPoint(angle0, 0.82),
      ...ringPoint(angle1, 0.82),
      ...ringPoint(angle1, 1)
    );
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute(
    "normal",
    new THREE.Float32BufferAttribute(new Array(verts.length).fill(0), 3)
  );
  geo.setAttribute(
    "uv",
    new THREE.Float32BufferAttribute(
      new Array((verts.length / 3) * 2).fill(0),
      2
    )
  );
  return geo;
})();
function ripple(pos: THREE.Vector3Like, size = 1.2, delay = 0) {
  const mesh = new THREE.Mesh(
    RING_GEO,
    mat({
      color: "#a8d8f0",
      blend: "add",
      mode: "unlit",
      side: THREE.DoubleSide,
    })
  );
  mesh.position.set(pos.x, 0, pos.z);
  mesh.scale.setScalar(0.25);
  mesh.renderOrder = 3;
  mesh.visible = delay <= 0;
  scene.add(mesh);
  rings.push({ m: mesh, t: -delay, size });
}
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
  // rings on the water round a swimmer
  if (player.swim && !player.dive) {
    rippleT -= dt * (Math.hypot(player.vel.x, player.vel.z) > 0.5 ? 2.6 : 1.1);
    if (rippleT < 0) {
      rippleT = 1;
      ripple(player.pos, 1.1);
    }
  }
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
    const body = { pos: player.pos, vel: player.vel, r: 0.42, h: 1.75 },
      wind = windAt(state.t);
    for (const banner of banners) {
      banner.update(dt, state.t, body, blade, wind);
    }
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
// The routers call a handler only when its record's named field is set: the
// guard opening each handler never returns, it narrows the record's type.
const isSwordHit = (e: PlayerEvent): e is PlayerEvent & SwordHitEvent =>
  e.hit !== undefined &&
  e.kind !== undefined &&
  e.broke !== undefined &&
  e.power !== undefined;
const enemyEvents = new EventRouter<EnemyEvent>()
  .on("die", ({ die, kind }) => {
    if (!(die && kind)) {
      return;
    }
    fx(die, HIT_COL[kind], kind === "brute" ? 26 : 16, {
      speed: 3.4,
      up: 3.2,
      size: 0.14,
      life: 0.7,
      add: false,
      grav: 10,
    });
    fx(die, "#c8f8ff", 10, {
      speed: 2,
      up: 2.5,
      size: 0.12,
      life: 0.8,
      grav: -1,
    });
    dust(die.clone().setY(die.y - 0.6));
  })
  .on("slam", ({ slam }) => {
    if (!slam) {
      return;
    }
    dust(slam);
    dust(slam.clone().add(new THREE.Vector3(1, 0, 0)));
    dust(slam.clone().add(new THREE.Vector3(-1, 0, 0)));
    fx(slam.clone().add(new THREE.Vector3(0, 0.2, 0)), "#d8c8a8", 18, {
      speed: 4.5,
      up: 1.5,
      size: 0.18,
      life: 0.5,
      add: false,
      grav: 6,
    });
    ripple(slam, 2.8);
    feedback.shakeBy(0.32);
    sfx.slam();
  })
  .on("rise", ({ rise }) => {
    if (!rise) {
      return;
    }
    fx(rise.clone().add(new THREE.Vector3(0, 0.2, 0)), "#6a4a30", 16, {
      speed: 2,
      up: 3,
      size: 0.16,
      life: 0.7,
      add: false,
      grav: 9,
    });
    dust(rise);
    feedback.shakeBy(0.06);
  })
  .on("drop", ({ drop }) => {
    if (!drop) {
      return;
    }
    spawnEmber(drop);
  });
const treeEvents = new EventRouter<TreeEvent>()
  .on("chips", ({ chips }) => {
    if (!chips) {
      return;
    }
    fx(chips, "#c89a60", 8, {
      speed: 2.6,
      up: 2.2,
      size: 0.09,
      life: 0.5,
      add: false,
      grav: 10,
    });
  })
  .on("leaves", ({ leaves, n, wide }) => {
    if (!(leaves && n !== undefined)) {
      return;
    }
    fx(leaves, "#5aa860", n, {
      speed: wide ? 3.2 : 1.6,
      up: wide ? 2.5 : 1,
      size: 0.14,
      life: wide ? 1.4 : 0.9,
      add: false,
      grav: 2,
    });
  })
  .on("fell", ({ fell, along, heavy }) => {
    if (!(fell && along)) {
      return;
    }
    dust(fell);
    dust(along);
    dust(along.clone().lerp(fell, 0.5));
    fx(along, "#8a7a5a", 14, {
      speed: 3,
      up: 1.4,
      size: 0.16,
      life: 0.6,
      add: false,
      grav: 6,
    });
    feedback.shakeBy(heavy ? 0.28 : 0.18);
    sfx.thud(1, "barrel");
  });
const playerEvents = new EventRouter<PlayerEvent>()
  .on("hit", (e) => {
    if (!isSwordHit(e)) {
      return;
    }
    swordHit(e);
  })
  .on("hurt", ({ hurt, heavy }) => {
    if (!hurt) {
      return;
    }
    if (!state.tipHurt) {
      state.tipHurt = true;
      toast("ROLL TO DODGE!");
    }
    feedback.flash("hurt", heavy ? 0.7 : 0.5);
    feedback.shakeBy(heavy ? 0.3 : 0.15);
    feedback.hitstop = 0.06;
    sfx.hurt(heavy);
    fx(hurt.clone().add(new THREE.Vector3(0, 1.2, 0)), "#ff5060", 10, {
      speed: 2.6,
      up: 2,
      size: 0.1,
      life: 0.4,
      grav: 8,
    });
  })
  .on("clang", ({ clang }) => {
    if (!clang) {
      return;
    }
    fx(clang, "#fff4c0", 7, {
      speed: 2.5,
      up: 1.5,
      size: 0.08,
      life: 0.3,
      grav: 8,
    });
    sfx.clang();
    feedback.shakeBy(0.06);
  })
  .on("slam", ({ slam }) => {
    if (!slam) {
      return;
    }
    dust(slam);
    fx(slam.clone().add(new THREE.Vector3(0, 0.2, 0)), "#e8d8c0", 10, {
      speed: 3.2,
      up: 1.2,
      size: 0.16,
      life: 0.45,
      add: false,
      grav: 5,
    });
    feedback.shakeBy(0.16);
    sfx.thud(0.8, "hit");
  })
  .on("splash", ({ splash: pos, big }) => {
    if (!pos) {
      return;
    }
    splash(pos, big ? 18 : 10);
    ripple(pos, 1.6);
    if (big) {
      ripple(pos, 2.4, 0.15);
    }
  })
  .on("dust", ({ dust: pos }) => {
    if (!pos) {
      return;
    }
    dust(pos);
  })
  .on("bubble", ({ bubble }) => {
    if (!bubble) {
      return;
    }
    fx(bubble, "#d8f4ff", 1, {
      speed: 0.2,
      up: 1.2,
      size: 0.07,
      life: 1.4,
      add: false,
      grav: -1.5,
    });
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
function updateRings(dt: number) {
  for (let i = rings.length - 1; i >= 0; i -= 1) {
    const ring = rings[i];
    ring.t += dt;
    if (ring.t < 0) {
      continue;
    }
    ring.m.visible = true;
    const progress = ring.t / 1.3;
    ring.m.scale.setScalar(0.25 + progress * ring.size);
    ring.m.position.y =
      waveY(ring.m.position.x, ring.m.position.z, state.t) + 0.02;
    ring.m.material.setColor("#a8d8f0", Math.max(0, 1 - progress) * 0.8);
    if (progress >= 1) {
      scene.remove(ring.m);
      ring.m.material.dispose();
      rings.splice(i, 1);
    }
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
function updateEmbers(dt: number) {
  // life embers bob and turn. Come within 4.5 m and one pops up, curls round in an arc toward you, gathers speed and
  // shrinks into you with a burst of sparks and a chime (taken at full health too)
  const chest = new THREE.Vector3(
    player.pos.x,
    player.pos.y + 1.0,
    player.pos.z
  );
  for (let i = embers.length - 1; i >= 0; i -= 1) {
    updateEmber(embers[i], i, dt, chest);
  }
}
function updateEmber(
  ember: Ember,
  i: number,
  dt: number,
  chest: THREE.Vector3
) {
  ember.t += dt;
  if (!ember.pull) {
    ember.g.position.set(
      ember.base.x,
      ember.base.y + Math.sin(state.t * 3 + i) * 0.12,
      ember.base.z
    );
    ember.g.rotation.y += dt * 2.4;
    ember.g.visible = ember.t < 26 || Math.floor(ember.t * 8) % 2 === 0;
    if (
      ember.t > 0.5 &&
      player.downedT <= 0 &&
      state.mode === "play" &&
      ember.g.position.distanceTo(chest) < 4.5
    ) {
      const toChest = chest.clone().sub(ember.g.position).setY(0).normalize(),
        side = new THREE.Vector3(-toChest.z, 0, toChest.x).multiplyScalar(
          Math.random() < 0.5 ? -3.2 : 3.2
        );
      ember.pull = {
        t: 0,
        p: ember.g.position.clone(),
        v: side
          .add(new THREE.Vector3(0, 4.8, 0))
          .addScaledVector(toChest, -1.2),
      };
      sfx.emberPull();
    } else if (ember.t > 30) {
      scene.remove(ember.g);
      embers.splice(i, 1);
    }
    return;
  }
  const { pull } = ember;
  pull.t += dt;
  const toChest = chest.clone().sub(pull.p),
    dist = toChest.length();
  pull.v.addScaledVector(
    toChest.multiplyScalar(1 / Math.max(dist, 0.01)),
    (26 + pull.t * 110) * dt
  ); // pulled harder and harder
  pull.v.multiplyScalar(Math.exp(-1.6 * dt));
  pull.p.addScaledVector(pull.v, dt);
  ember.g.position.copy(pull.p);
  ember.g.rotation.y += dt * 16;
  ember.g.visible = true;
  ember.g.scale.setScalar(Math.max(0.3, Math.min(1, dist / 1.6)));
  if (Math.random() < 0.7) {
    fx(pull.p.clone(), Math.random() < 0.5 ? "#ff7a90" : "#ffd070", 1, {
      speed: 0.4,
      up: 0.4,
      size: 0.07,
      life: 0.35,
      grav: -1,
    });
  }
  if (dist < 0.5 || pull.t > 2.2) {
    player.hp = Math.min(player.maxHp, player.hp + 3);
    feedback.flash("heal", 1);
    feedback.flash("hurt", 0);
    sfx.heal();
    fx(chest.clone(), "#ff6a80", 14, {
      speed: 2.6,
      up: 1.6,
      size: 0.1,
      life: 0.5,
      grav: 0,
    });
    fx(chest.clone(), "#ffe090", 10, {
      speed: 1.6,
      up: 2.8,
      size: 0.08,
      life: 0.7,
      grav: -2,
    });
    scene.remove(ember.g);
    embers.splice(i, 1);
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

// the condition screen's backdrop: dark leather with faint swirls (behind the knight, who is on layer 1)
const backdrop = (() => {
  const backCanvas = document.createElement("canvas");
  backCanvas.width = 256;
  backCanvas.height = 192;
  const ctx = backCanvas.getContext("2d");
  if (!ctx) {
    throw new Error("main: no 2D canvas context for the pause backdrop");
  }
  for (let y = 0; y < 192; y += 1) {
    for (let x = 0; x < 256; x += 1) {
      const grain =
          Math.sin(x * 0.9 + y * 0.31) * Math.sin(x * 0.23 - y * 0.8) +
          Math.random() * 0.6,
        vignette = 1 - 0.35 * Math.hypot((x - 170) / 200, (y - 96) / 140);
      ctx.fillStyle = `rgb(${Math.trunc((70 + grain * 12) * vignette)},${Math.trunc((38 + grain * 8) * vignette)},${Math.trunc(
        (44 + grain * 9) * vignette
      )})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  ctx.strokeStyle = "rgba(150,100,110,0.28)";
  ctx.lineWidth = 1;
  for (const [cx, cy, r0] of [
    [40, 30, 60],
    [200, 160, 70],
    [230, 20, 40],
    [90, 170, 45],
  ]) {
    for (let k = 0; k < 4; k += 1) {
      ctx.beginPath();
      ctx.arc(cx, cy, r0 - k * 9, k * 0.8, k * 0.8 + 4.2);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(backCanvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.NoColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    mat({ map: tex, mode: "unlit", fog: false, depthWrite: false })
  );
  mesh.renderOrder = -20;
  mesh.frustumCulled = false;
  mesh.layers.set(1);
  scene.add(mesh);
  return mesh;
})();
{
  const { hero } = player;
  hero.root.traverse((obj) => obj.layers.enable(1));
  for (const tail of hero.tails) {
    tail.mesh.layers.enable(1);
  }
  hero.cloak.mesh.layers.enable(1);
  player.shadow.layers.enable(1);
}
function pauseView() {
  const { pos } = player,
    angle = player.facing + 0.45 + Math.sin(state.t * 0.35) * 0.4;
  const dx = Math.sin(angle),
    dz = Math.cos(angle),
    right = new THREE.Vector3(dz, 0, -dx);
  camera.position.set(pos.x + dx * 4.2, pos.y + 1.25, pos.z + dz * 4.2);
  camera.fov = 40;
  camera.updateProjectionMatrix();
  camera.lookAt(pos.x - right.x * 1.25, pos.y + 0.98, pos.z - right.z * 1.25);
  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
  backdrop.position.copy(camera.position).addScaledVector(fwd, 12);
  backdrop.quaternion.copy(camera.quaternion);
  const viewH =
    2 * 12 * Math.tan(THREE.MathUtils.degToRad(vfov(40) / 2)) * 1.05;
  backdrop.scale.set(viewH * camera.aspect, viewH, 1);
}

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
  .add({ name: "rings", update: (dt) => updateRings(dt) })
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
  .add({ name: "embers", update: (dt) => updateEmbers(dt) })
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
    pauseView();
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
  banners,
  spawnEmber,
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
