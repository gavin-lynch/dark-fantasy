// The proof for the engine split (docs/engine-split-plan.md, phase 6): a tiny
// "game" built on engine/ and kit/ — with the knight LOOK injected as
// content (apps/dark-fantasy/src/actors/player/knight.ts), exactly as the full game composes it.
// one walking biped on sim's kinematic mover (with its own, non-knight
// locomotion policy), one light. It imports nothing from src/game/, so every
// import here that resolves is a piece of machinery that survived being pulled
// out of Hollowmere. If this boots and plays, the boundary is real.

import { bake } from "@df/render/bake/bake.ts";
import { Builder } from "@df/render/mesh/builder.ts";
import { Frame } from "@df/render/material/frame.ts";
import { mat } from "@df/render/material/material.ts";
import { LOOKS } from "@df/render/material/psx.ts";
import { setFog } from "@df/render/material/context.ts";
import { setAmbient } from "@df/render/material/context.ts";
import { setLight } from "@df/render/material/context.ts";
import type { AtlasSpec } from "@df/render/texture/textures.ts";
import { makeAtlas } from "@df/render/texture/textures.ts";
import { World } from "@df/sim/world.ts";
import * as THREE from "three";

import { GROUP, GRAVITY, RAPIER, groups, initPhysics } from "@df/sim/rapier.ts";

import { KeyActions } from "@df/core/input/bindings.ts";
import { composeIntents } from "@df/core/input/intents.ts";
import type { Spray } from "@df/core/fx/particles.ts";
import { CameraRunner, worldCameraEnv } from "@df/runtime/camera/camera.ts";
import { applyEnv, fogHex } from "@df/runtime/env/env.ts";
import { createFx } from "@df/runtime/fx/particles.ts";
import { makeHero, skinHero } from "@df/runtime/hero/rig.ts";
import { KinematicMover } from "@df/sim/mover.ts";
import type { FieldInput, FieldSubject } from "./field-camera.ts";
import { FieldFraming } from "./field-camera.ts";
import { FIELD_CLIMATE } from "./field-day.ts";
import { FieldGlance } from "./field-glance.ts";
import { FIELD_INPUT, fieldInput } from "./field-input.ts";
import { createPlaces } from "./field-places.ts";
import type { Walker, WalkerInput } from "./field-walker.ts";

import {
  FIELD_LOCOMOTION,
  WALKER_MOVER,
  makeWalker,
  walkerInput,
} from "./field-walker.ts";

import { KNIGHT } from "../../apps/dark-fantasy/src/actors/player/knight.ts";

// ---------- the blank game's spec: its own sky, its own ground tile ----------
const SUN = new THREE.Vector3(0.5, 0.8, -0.3).normalize();
const LIGHT = {
  sun: { r: 1, g: 0.96, b: 0.88 },
  sunK: 1,
  sky: { r: 0.6, g: 0.69, b: 0.85 },
  skyK: 0.5,
  fillDir: { x: -0.4, y: 0.5, z: 0.6 },
  fill: { r: 1, g: 0.75, b: 0.63 },
  fillK: 0.2,
  bounceK: 0.12,
  bounce: { r: 0.54, g: 0.35, b: 0.23 },
  window: { col: { r: 0.55, g: 0.62, b: 0.95 }, k: 0.2, r: 4 },
};

// one painted tile is enough: a plain noisy meadow green
const atlasSpec: AtlasSpec = {
  tiles: { grass: [0, 0, 64, 64] },
  paint: {
    grass(ctx, w, h, rand) {
      ctx.fillStyle = "#587a3c";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 500; i += 1) {
        ctx.fillStyle = ["#4e6e34", "#628244", "#6d8e4c"][
          Math.trunc(rand() * 3)
        ];
        ctx.fillRect(Math.trunc(rand() * w), Math.trunc(rand() * h), 2, 1);
      }
    },
  },
  cut: new Set(),
  noQuant: new Set(["grass"]),
};

// the world boots from data, through the engine's own front door
const world = new World(SUN, { originX: -72, originZ: -120, cell: 2, n: 92 });
world.waterY = 0;
const atlas = makeAtlas(atlasSpec);

// ---------- the scene ----------
const canvas = document.querySelector<HTMLCanvasElement>("#c");
if (!canvas) {
  throw new Error("index.html has no #c canvas");
}
const frame = new Frame(canvas, LOOKS.period);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(56, 4 / 3, 0.15, 400);
setLight(
  0,
  SUN,
  new THREE.Color(LIGHT.sun.r, LIGHT.sun.g, LIGHT.sun.b),
  LIGHT.sunK
);
setAmbient(new THREE.Color("#9ab0d8"), LIGHT.skyK);
setFog("#8aa4c8", 30, 150, null);
scene.background = new THREE.Color("#8aa4c8");

const fieldMat = mat({ map: atlas, tiled: true, mode: "prelit" });

// the solids the walker stands on and bumps into, as Rapier boxes (min, max)
await initPhysics();
const solids = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
function solid(
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number
) {
  solids.createCollider(
    RAPIER.ColliderDesc.cuboid((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2)
      .setTranslation((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
      .setCollisionGroups(groups(GROUP.STATIC, 0xff_ff))
  );
}

// the ground: a flat field, one tile repeated, light baked per vertex, and a
// low dais the walker steps up onto
const ground = new Builder();
ground.box(-30, -0.5, -30, 30, 0, 30, { tile: "grass" });
ground.box(4, 0, 2, 8, 0.3, 6, { tile: "grass" });
solid(-30, -0.5, -30, 30, 0, 30);
solid(4, 0, 2, 8, 0.3, 6);
scene.add(
  new THREE.Mesh(
    ground.geometry({ colors: bake(ground, world, LIGHT, SUN) }),
    fieldMat
  )
);

// the one structure: a hut, built with the engine's builder like any game's
// content would be
const hut = new Builder();
hut.box(-2, 0, -1.5, 2, 2.2, 1.5, { tile: "grass" });
hut.prism(0, -1.5, 2.2, 3, 2.6, 0.3, 4, { tile: "grass" });
solid(-2, 0, -1.5, 2, 2.2, 1.5);
scene.add(
  new THREE.Mesh(
    hut.geometry({ colors: bake(hut, world, LIGHT, SUN) }),
    fieldMat
  )
);

// the one actor: the std tier's biped (the game's own pose tables would slot
// in here), moved by the field walker's policy on the kit mover
const sunUniform = { value: 1 };
const hero = makeHero(scene, KNIGHT, { sunK: sunUniform });
const walker = makeWalker({ x: 0, y: 0, z: 5 });
const mover = new KinematicMover<Walker, WalkerInput>(
  solids,
  walker.pos,
  WALKER_MOVER,
  FIELD_LOCOMOTION
);
hero.root.position.set(walker.pos.x, walker.pos.y, walker.pos.z);
const places = createPlaces();
// Hon-Meo's puff: a soft cloud that floats up and swells as it fades
const PUFF: Spray = {
  speed: 1.2,
  up: 0.9,
  size: 0.22,
  life: 0.6,
  add: false,
  grav: -1,
  grow: 1.6,
};
const { fx, updateBits } = createFx({
  scene,
  geo: new THREE.OctahedronGeometry(0.5),
});
let wasGrounded = true;
const glance = new FieldGlance();

// the camera: the same runner the knight's chase camera uses, with a squad-
// command field policy instead, read through the engine's intent path with
// this example's own map (field-input.ts)
const subject: FieldSubject = {
  pos: hero.root.position,
  facing: 0,
  speed: 0,
  airborne: false,
};
const camRunner = new CameraRunner<FieldSubject, FieldInput, FieldFraming>(
  camera,
  worldCameraEnv(world),
  new FieldFraming()
);
const keys = new KeyActions(FIELD_INPUT.keys);
const padPrev: boolean[] = [];
let wheel = 0;
addEventListener("keydown", (e) => {
  const b = e.repeat ? undefined : keys.down(e.code);
  if (b?.press) {
    keys.tap(b.press);
  }
});
addEventListener("keyup", (e) => keys.release(e.code));
addEventListener("blur", () => keys.clear());
addEventListener("wheel", (e) => {
  wheel += Math.sign(e.deltaY);
});
function readIntents() {
  const pad = [...(navigator.getGamepads?.() ?? [])].find((p) => p);
  const intents = composeIntents(FIELD_INPUT, {
    keys,
    pad: pad
      ? { axes: pad.axes, pressed: pad.buttons.map((b) => b.pressed) }
      : null,
    padPrev,
    touch: null,
    mouseX: 0,
    mouseY: 0,
    wheel,
  });
  keys.clearHits();
  wheel = 0;
  return intents;
}

let t = 0;
let last = 0;
let snapped = false;
function loop(now: number) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  t += dt;
  const env = FIELD_CLIMATE({ t: t + 6 });
  applyEnv(env);
  setFog(fogHex(env), 30, env.fogFar, null);
  (scene.background as THREE.Color).setRGB(env.fog.r, env.fog.g, env.fog.b);

  const intents = readIntents();
  const walkIn = walkerInput(intents);
  mover.update(walker, dt, walkIn, camRunner.state.yaw);
  for (const place of places.update(dt, walker.pos, walkIn.use)) {
    if (place.glance) {
      glance.start(place.glance, walker.pos);
    }
  }
  if (walker.grounded !== wasGrounded) {
    fx(
      new THREE.Vector3(walker.pos.x, walker.pos.y + 0.05, walker.pos.z),
      "#e8dcc0",
      walker.grounded ? 8 : 4,
      PUFF
    );
    wasGrounded = walker.grounded;
  }
  updateBits(dt);
  solids.timestep = Math.max(dt, 1e-3);
  solids.step();
  const speed = Math.hypot(walker.vel.x, walker.vel.z);
  hero.anim.update(dt, {
    speed,
    grounded: walker.grounded,
    vy: walker.vel.y,
    land: 0,
    dash: 0,
    push: false,
    skid: 0,
    bank: 0,
    accel: 0,
    swim: false,
    dive: false,
    divePitch: 0,
    strokePhase: 0,
    mantle: -1,
    lookYaw: null,
    lookPitch: null,
    talking: false,
    surprise: 0,
    t,
    drawn: false,
    hurt: 0,
    down: 0,
    attack: null,
  });
  hero.root.position.set(walker.pos.x, walker.pos.y, walker.pos.z);
  hero.root.rotation.y = walker.facing;
  skinHero(hero);

  subject.facing = walker.facing;
  subject.speed = speed;
  subject.airborne = !walker.grounded;
  if (snapped) {
    const camIn = fieldInput(intents);
    camRunner.update(dt, subject, camIn);
    glance.apply(
      dt,
      camera,
      camIn.rotate !== 0 || camIn.dragX !== 0 || camIn.dragY !== 0
    );
  } else {
    camRunner.snap(subject);
    snapped = true;
  }
  frame.render(scene, camera);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
