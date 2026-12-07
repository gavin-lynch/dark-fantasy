import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { PSXContext } from "../src/psx/index.ts";
import { createPSXGui } from "../src/psx/adapters/gui.ts";

// Ported from three-psx's hero example: same scene, same values, drawn
// through lopoly.
// The hero demo: a lone bus stop at night. Model authored in Blender with
// name-flagged materials (*_unlit, *_nofog) that applyToGLTF() picks up.

const psx = new PSXContext({
  width: 320,
  height: 240,
  bloom: 0.4,
  bloomThreshold: 0.5,
  contrast: 1.07,
  saturation: 1.18,
});
psx.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(psx.domElement);
psx.domElement.style.width = "100vw";
psx.domElement.style.height = "100vh";

psx.setFog(0x0c_14_24, 14, 85);
psx.setLight([-0.3, -0.8, -0.4], 0x2c_3a_5e, 0x1c_24_40);
psx.setPointLight([0, 2.15, -0.62], 0xff_ca_80, 9.0); // the sodium tube

createPSXGui(psx);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a_10_20);
const camera = new THREE.PerspectiveCamera(55, psx.viewAspect, 0.1, 600);
camera.position.set(6.5, 1.6, 6.2);

const controls = new OrbitControls(camera, psx.domElement);
controls.target.set(0, 1.15, -0.6);
controls.maxDistance = 30;
controls.maxPolarAngle = Math.PI / 2 - 0.01;

new GLTFLoader().load("./public/busstop/busstop.glb", (gltf) => {
  psx.applyToGLTF(gltf.scene);
  scene.add(gltf.scene);
});

const sky = new THREE.Mesh(
  new THREE.SphereGeometry(420, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2),
  psx.material({
    map: new THREE.TextureLoader().load("./public/busstop/sky_bluenight.png"),
    unlit: true,
    noFog: true,
    doubleSide: true,
  })
);
scene.add(sky);

// moths around the lamp
const LAMP = new THREE.Vector3(0, 2.18, -0.62);
const moths: THREE.Mesh[] = [];
const mothGeo = new THREE.PlaneGeometry(0.055, 0.045);
for (let i = 0; i < 6; i += 1) {
  const moth = new THREE.Mesh(
    mothGeo,
    psx.material({
      color: 0xff_ec_cc,
      unlit: true,
      doubleSide: true,
      opacity: 0.95,
    })
  );
  moth.userData = {
    speed: 1.6 + i * 0.37,
    phase: i * 2.1,
    rx: 0.25 + (i % 3) * 0.16,
    rz: 0.2 + ((i + 1) % 3) * 0.14,
    wob: 2.6 + (i % 4),
  };
  moths.push(moth);
  scene.add(moth);
}

window.addEventListener("resize", () => {
  psx.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();
const baseRange = psx.shared.pointRange.value;

function loop() {
  requestAnimationFrame(loop);
  const elapsed = clock.getElapsedTime();
  controls.update();

  // fluorescent breathing
  psx.shared.pointRange.value =
    baseRange * (1 + 0.02 * Math.sin(elapsed * 43) * Math.sin(elapsed * 3.7));

  for (const moth of moths) {
    const motion = moth.userData;
    const a = elapsed * motion.speed + motion.phase;
    moth.position.set(
      LAMP.x + motion.rx * Math.sin(a * 1.7 + 0.8 * Math.sin(a * motion.wob)),
      LAMP.y + 0.13 * Math.sin(a * 3.9) - 0.06,
      LAMP.z +
        motion.rz * Math.cos(a * 1.3 + 0.6 * Math.sin(a * (motion.wob + 1.3)))
    );
    moth.rotation.set(0, a * 2, Math.sin(a * 9) * 0.6);
  }

  if (camera.aspect !== psx.viewAspect) {
    camera.aspect = psx.viewAspect;
    camera.updateProjectionMatrix();
  }
  psx.render(scene, camera, elapsed);
}
loop();
