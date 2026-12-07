// The picture, once a frame: the condition screen's framing (the knight alone
// on layer 1), the sky dome riding the camera, under water (blue-green fog, a
// wavy picture, muffled sound), the HUD over it all, and a tall picture's
// wider vertical view. The first frame up fades the loading card.
import { features, setFog } from "@df/render/material/context.ts";
import type { Feedback } from "@df/runtime/fx/feedback.ts";
import type { boot } from "@df/runtime/shell/boot.ts";
import { waveY } from "@df/sim/water.ts";
import type * as THREE from "three";
import type { Player } from "../actors/player/player.ts";
import type { HollowmereHud, PartToggle } from "../presentation/hud-screens.ts";
import { createPauseView } from "../presentation/pause-view.ts";
import type { Sfx } from "../presentation/sfx.ts";
import type { Level } from "../world/level.ts";
import type { GameState } from "./types.ts";

export interface FogTail {
  a: number;
  near: number;
  far: number;
}
export type FogArgs = [string, number, number, FogTail | null];

export interface RenderDeps {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  frame: Awaited<ReturnType<typeof boot>>["frame"];
  level: Level;
  state: GameState;
  sfx: Sfx;
  hud: HollowmereHud;
  feedback: Feedback;
  player: Player;
  fog: FogArgs;
  ready: () => void;
  fps30: () => boolean;
  invertY: () => boolean;
}

export function createRender({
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
  fps30,
  invertY,
}: RenderDeps) {
  // the camera's fov is always set as it would be for a 4:3 picture; a taller picture (a phone held upright) keeps the
  // same view across and widens the vertical angle to match, so it sees more above and below (applied in render())
  const vfov = (fov: number) =>
    frame.aspect >= 4 / 3 - 1e-3
      ? fov
      : (2 *
          Math.atan(
            (Math.tan((fov * Math.PI) / 360) * (4 / 3)) / frame.aspect
          ) *
          180) /
        Math.PI;
  const toggleList = (): PartToggle[] => {
    const contextFeatures = features();
    const frameFeatures = frame.features();
    return [
      ["1", "VERTEX SNAP", contextFeatures.snap],
      ["2", "AFFINE TEXTURES", contextFeatures.affine],
      ["3", "15-BIT + DITHER", frameFeatures.quantize],
      ["4", "320 X 240", frameFeatures.lowRes],
      ["5", "30 FPS", fps30()],
      ["6", "CRT", frameFeatures.crt],
      ["7", "INVERT CAMERA Y", invertY()],
    ];
  };
  const pauseView = createPauseView({ scene, camera, player, vfov });
  let under = false;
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
  return { render, under: () => under };
}
