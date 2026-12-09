// blank: a second, tiny title on the packages alone, the proof that they are
// an engine and not Hollowmere in pieces. It boots, loops and reads its
// devices through @df/runtime's shell, stands on @df/sim's physics, draws
// through @df/render, and brings its own content: a meadow, a hut, a day
// that turns, a squad captain (field-hero.ts) walked by its own locomotion
// policy on sim's kinematic mover, a field camera and a few places to visit,
// fitted to the window and laid open as window.game like any title.
// It imports nothing from apps/, so if this boots and plays, the boundary is real.

import { solidBox } from "@df/runtime/world/solid.ts";
import { snapPainter } from "@df/render/texture/pen.ts";
import { bakeLayer } from "@df/runtime/world/static-layer.ts";
import { Builder } from "@df/render/mesh/builder.ts";
import { mat } from "@df/render/material/material.ts";
import { LOOKS } from "@df/render/material/psx.ts";
import { setAmbient, setFog, setLight } from "@df/render/material/context.ts";
import type { AtlasSpec } from "@df/render/texture/textures.ts";
import { makeAtlas } from "@df/render/texture/textures.ts";
import { World } from "@df/sim/world.ts";
import { Physics } from "@df/sim/physics.ts";
import { KinematicMover } from "@df/sim/mover.ts";
import * as THREE from "three";

import { Clock } from "@df/core/time/clock.ts";
import type { Spray } from "@df/core/fx/particles.ts";
import { CameraRunner, worldCameraEnv } from "@df/runtime/camera/camera.ts";
import { applyEnv, fogHex } from "@df/runtime/env/env.ts";
import { createFx } from "@df/runtime/fx/particles.ts";
import { restAnimState } from "@df/core/hero/channels.ts";
import { makeHero, skinHero } from "@df/runtime/hero/rig.ts";
import { InputDevices } from "@df/runtime/input/devices.ts";
import { boot } from "@df/runtime/shell/boot.ts";
import { startLoop } from "@df/runtime/shell/loop.ts";
import { exposeGame, fitView } from "@df/runtime/shell/page.ts";
import type { FieldInput, FieldSubject } from "./field-camera.ts";
import { FieldFraming } from "./field-camera.ts";
import { FIELD_CLIMATE } from "./field-day.ts";
import { FieldGlance } from "./field-glance.ts";
import { CAPTAIN } from "./field-hero.ts";
import { FIELD_INPUT, fieldInput } from "./field-input.ts";
import { createPlaces } from "./field-places.ts";
import type { Walker, WalkerInput } from "./field-walker.ts";
import {
  FIELD_LOCOMOTION,
  WALKER_MOVER,
  makeWalker,
  walkerInput,
} from "./field-walker.ts";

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
      const rect = snapPainter(ctx);
      rect(0, 0, w, h, "#587a3c");
      for (let i = 0; i < 500; i += 1) {
        const fleck = ["#4e6e34", "#628244", "#6d8e4c"][Math.trunc(rand() * 3)];
        rect(Math.trunc(rand() * w), Math.trunc(rand() * h), 2, 1, fleck);
      }
    },
  },
  cut: new Set(),
  noQuant: new Set(["grass"]),
};

const { canvas, frame, scene, camera, ready } = await boot({
  look: LOOKS.period,
  far: 400,
});
const GRID = { originX: -72, originZ: -120, cell: 2, n: 92 };
const world = new World(SUN, GRID);
world.waterY = 0;
const atlas = makeAtlas(atlasSpec);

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

// the solids the walker stands on and bumps into: a world of their own, from
// which sim's physics builds its fixed colliders (the field camera's framing
// and glances read the open field, not these)
const solids = new World(SUN, GRID);

// the ground: a flat field, one tile repeated, light baked per vertex, and a
// low dais the walker steps up onto; then the one structure, a hut built with
// the builder like any game's content would be — each box seen and solid
const ground = new Builder();
solidBox(ground, solids, -30, -0.5, -30, 30, 0, 30, { tile: "grass" });
solidBox(ground, solids, 4, 0, 2, 8, 0.3, 6, { tile: "grass" });
const hut = new Builder();
solidBox(hut, solids, -2, 0, -1.5, 2, 2.2, 1.5, { tile: "grass" });
hut.prism(0, -1.5, 2.2, 3, 2.6, 0.3, 4, { tile: "grass" });
for (const mesh of [ground, hut]) {
  bakeLayer(
    scene,
    [{ name: "field", builder: mesh, material: fieldMat }],
    world,
    LIGHT,
    SUN,
    {}
  );
}

const phys = new Physics(solids, scene, null);

// the one actor: the captain on the runtime's biped rig, moved by the field
// walker's policy on sim's mover
const hero = makeHero(scene, CAPTAIN, { sunK: { value: 1 } });
const walker = makeWalker({ x: 0, y: 0, z: 5 });
const mover = new KinematicMover<Walker, WalkerInput>(
  phys.world,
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
// command field policy instead, read from the runtime's devices through this
// example's own map (field-input.ts)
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
const devices = new InputDevices(canvas, FIELD_INPUT, { touch: {} });

let t = 0;
let snapped = false;
function step(dt: number) {
  t += dt;
  const env = FIELD_CLIMATE({ t: t + 6 });
  applyEnv(env);
  setFog(fogHex(env), 30, env.fogFar, null);
  (scene.background as THREE.Color).setRGB(env.fog.r, env.fog.g, env.fog.b);

  const intents = devices.read();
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
  phys.step(dt, t);
  const speed = Math.hypot(walker.vel.x, walker.vel.z);
  hero.anim.update(dt, {
    ...restAnimState(t),
    speed,
    grounded: walker.grounded,
    vy: walker.vel.y,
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
}

function render() {
  frame.render(scene, camera);
  ready();
}
const clock = new Clock(performance.now());
startLoop(clock, { step, render });
fitView(() => frame.resize());
exposeGame(
  { scene, camera, hero, walker, world: solids },
  { step, render, clock }
);
