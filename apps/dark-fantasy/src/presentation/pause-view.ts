// The condition screen's view: the knight (on layer 1) framed off-centre and
// slowly orbited, in front of a backdrop of dark leather with faint swirls.
import { mat } from "@df/render/material/material.ts";
import * as THREE from "three";
import type { Player } from "../actors/player/player.ts";

export interface PauseViewDeps {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  player: Player;
  vfov: (fov: number) => number;
}

export function createPauseView({
  scene,
  camera,
  player,
  vfov,
}: PauseViewDeps) {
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
  function place(t: number) {
    const { pos } = player,
      angle = player.facing + 0.45 + Math.sin(t * 0.35) * 0.4;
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
  return { place };
}
