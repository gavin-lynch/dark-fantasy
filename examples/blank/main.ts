// The proof for the engine split (docs/engine-split-plan.md, phase 6): a tiny
// "game" built on engine/ and kit/ — with the knight LOOK injected as
// content (apps/dark-fantasy/src/knight.ts), exactly as the full game composes it.
// one walking biped, one light. It imports nothing from src/game/, so every
// import here that resolves is a piece of machinery that survived being pulled
// out of Hollowmere. If this boots and plays, the boundary is real.
import * as THREE from "three";
import {
  Frame,
  LOOKS,
  mat,
  setLight,
  setAmbient,
  setFog,
} from "@df/engine/ps1.ts";
import { Builder } from "@df/engine/builder.ts";
import { World } from "@df/engine/world.ts";
import { makeAtlas } from "@df/engine/textures.ts";
import type { AtlasSpec } from "@df/engine/textures.ts";
import { bake } from "@df/engine/bake.ts";
import { makeHero, skinHero } from "@df/kit/hero.ts";
import { CameraRunner, worldCameraEnv } from "@df/kit/camera.ts";
import { KeyActions } from "@df/engine/bindings.ts";
import { composeIntents } from "@df/engine/intents.ts";
import { FIELD_INPUT, fieldInput } from "./field-input.ts";
import type { FieldInput, FieldSubject } from "./field-camera.ts";
import { FieldFraming } from "./field-camera.ts";
import { KNIGHT } from "../../apps/dark-fantasy/src/knight.ts";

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
};

// one painted tile is enough: a plain noisy meadow green
const atlasSpec: AtlasSpec = {
  tiles: { grass: [0, 0, 64, 64] },
  paint: {
    grass(g, w, h, r) {
      g.fillStyle = "#587a3c";
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 500; i += 1) {
        g.fillStyle = ["#4e6e34", "#628244", "#6d8e4c"][Math.trunc(r() * 3)];
        g.fillRect(Math.trunc(r() * w), Math.trunc(r() * h), 2, 1);
      }
    },
  },
  cut: new Set(),
  noQuant: new Set(["grass"]),
};

// the world boots from data, through the engine's own front door
const world = new World(SUN);
world.waterY = 0;
const atlas = makeAtlas(atlasSpec);

// ---------- the scene ----------
const canvas = document.querySelector<HTMLCanvasElement>("#c");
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

// the ground: a flat field, one tile repeated, light baked per vertex
const B = new Builder();
B.box(-30, -0.5, -30, 30, 0, 30, { tile: "grass" });
scene.add(
  new THREE.Mesh(B.geometry({ colors: bake(B, world, LIGHT, SUN) }), fieldMat)
);

// the one structure: a hut, built with the engine's builder like any game's
// content would be
const hut = new Builder();
hut.box(-2, 0, -1.5, 2, 2.2, 1.5, { tile: "grass" });
hut.prism(0, -1.5, 2.2, 3, 2.6, 0.3, 4, { tile: "grass" });
scene.add(
  new THREE.Mesh(
    hut.geometry({ colors: bake(hut, world, LIGHT, SUN) }),
    fieldMat
  )
);

// the one actor: the std tier's biped, walking its default walk cycle round
// the field (the game's own pose tables would slot in here)
const sunUniform = { value: 1 };
const hero = makeHero(scene, KNIGHT, { sunK: sunUniform });
hero.root.position.set(0, 0, 0);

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
function readField() {
  const pad = [...(navigator.getGamepads?.() ?? [])].find((p) => p);
  const f = composeIntents(FIELD_INPUT, {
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
  return fieldInput(f);
}

let t = 0;
let last = 0;
let snapped = false;
function loop(now) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  t += dt;

  // walk: phase forward, swing round the field
  hero.anim.update(dt, {
    speed: 2,
    grounded: true,
    vy: 0,
    land: 0,
    dash: 0,
    push: false,
    skid: 0,
    bank: 0,
    accel: 1,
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
  const R = 8;
  hero.root.position.set(Math.cos(t * 0.5) * R, 0, Math.sin(t * 0.5) * R);
  hero.root.rotation.y = -t * 0.5 + Math.PI / 2;
  skinHero(hero);

  subject.facing = Math.atan2(-Math.sin(t * 0.5), Math.cos(t * 0.5));
  subject.speed = R * 0.5;
  if (snapped) {
    camRunner.update(dt, subject, readField());
  } else {
    camRunner.snap(subject);
    snapped = true;
  }
  frame.render(scene, camera);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
