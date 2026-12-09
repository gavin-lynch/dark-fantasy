// The zero-asset demo (mirroring three-psx's basic example, minus the gui):
// a checkerboard cube over a checkerboard floor, orbiting camera, through
// the context. If this renders, phase 0 works.
import * as THREE from "three";
import { PSXContext } from "../src/psx/index.ts";

function checkerTexture(colorA: string, colorB: string): THREE.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("no 2d canvas for the checker texture");
  }
  for (let y = 0; y < 8; y += 1) {
    for (let x = 0; x < 8; x += 1) {
      ctx.fillStyle = (x + y) % 2 ? colorA : colorB;
      ctx.fillRect(x * 8, y * 8, 8, 8);
    }
  }
  return new THREE.CanvasTexture(canvas);
}

const psx = new PSXContext({ width: 320, height: 240 });
psx.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(psx.domElement);
psx.domElement.style.width = "100vw";
psx.domElement.style.height = "100vh";

psx.setFog(0x10_10_18, 4, 30);
psx.setLight([-0.5, -1, -0.3], 0xff_ff_ff, 0x40_40_50);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x10_10_18);
const camera = new THREE.PerspectiveCamera(60, psx.viewAspect, 0.1, 100);

const floorTex = checkerTexture("#3a5", "#294");
floorTex.repeat.set(12, 12);
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(30, 30, 10, 10),
  psx.material({ map: floorTex })
);
floor.rotation.x = -Math.PI / 2;
scene.add(floor);

const cube = new THREE.Mesh(
  new THREE.BoxGeometry(2, 2, 2),
  psx.material({ map: checkerTexture("#d84", "#a52") })
);
cube.position.y = 1.6;
scene.add(cube);

addEventListener("resize", () => {
  psx.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();
function loop() {
  requestAnimationFrame(loop);
  const t = clock.getElapsedTime();
  cube.rotation.y = t * 0.6;
  camera.position.set(Math.sin(t * 0.25) * 7, 3, Math.cos(t * 0.25) * 7);
  camera.lookAt(0, 1.2, 0);
  if (camera.aspect !== psx.viewAspect) {
    camera.aspect = psx.viewAspect;
    camera.updateProjectionMatrix();
  }
  psx.render(scene, camera, t);
}
loop();
