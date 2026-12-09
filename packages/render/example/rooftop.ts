import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { PSXContext } from "../src/psx/index.ts";
import { createPSXGui } from "../src/psx/adapters/gui.ts";

// Ported from three-psx's neon-rain example: same scene, same values,
// drawn through lopoly.
// Neon rain rooftop — a fictional dense city at night. Cold city glow from
// above, violet haze fog, and the neon doing all the color work.

const psx = new PSXContext({ width: 320, height: 240, dither: 1.0 });
psx.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(psx.domElement);
psx.domElement.style.width = "100vw";
psx.domElement.style.height = "100vh";

psx.setLight([-0.5, -0.65, -0.35], 0x6a_74_aa, 0x4a_46_70);
psx.setFog(0x24_1c_3e, 12, 130);

// Vertex snapping off for this scene. Screen-space snapping is a per-vertex
// effect, so it reads as authentic only when edges are dense enough for the
// wobble to land on many small steps. These buildings are big flat slabs with
// vertices metres apart, so snapping just makes long silhouettes visibly
// crawl. Turn it back up in the GUI (Vertex FX > screen snapping) to compare.
psx.shared.jitter.value = 0;

createPSXGui(psx);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a_0a_16);
const camera = new THREE.PerspectiveCamera(60, psx.viewAspect, 0.1, 600);
camera.position.set(8, 2.4, 6.5);

const controls = new OrbitControls(camera, psx.domElement);
controls.target.set(-4, 1.4, -3.5);
controls.maxDistance = 24;
controls.maxPolarAngle = Math.PI / 2 + 0.25; // allow peeking over the edge

const textureLoader = new THREE.TextureLoader();

// --- environment ------------------------------------------------------------

const flickerMats: THREE.ShaderMaterial[] = []; // sign materials that buzz

new GLTFLoader().load("./public/rooftop/rooftop.glb", (gltf) => {
  // Note the source material names before applyToGLTF() replaces them.
  const signs: THREE.Mesh[] = [];
  gltf.scene.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) {
      return;
    }
    if ((mesh.material as THREE.Material)?.name === "Sign_green_unlit") {
      signs.push(mesh);
    }
  });

  psx.applyToGLTF(gltf.scene);

  for (const mesh of signs) {
    const mat = mesh.material as THREE.ShaderMaterial;
    mat.transparent = true; // the buzz drives uOpacity, so it needs blending
    flickerMats.push(mat);
  }

  scene.add(gltf.scene);
});

// --- night sky dome ---------------------------------------------------------

const sky = new THREE.Mesh(
  new THREE.SphereGeometry(420, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2),
  psx.material({
    map: textureLoader.load("./public/rooftop/sky_night.png"),
    unlit: true,
    noFog: true,
    doubleSide: true,
  })
);
scene.add(sky);

// --- rain: two nested cylinders that follow the camera ----------------------

function rainLayer(
  radius: number,
  speed: number,
  opacity: number,
  repeat: number
) {
  const rainTex = textureLoader.load("./public/rooftop/rain.png");
  rainTex.repeat.set(repeat, 1.5);
  const mat = psx.material({
    map: rainTex,
    unlit: true,
    noFog: true,
    opacity,
    // Positive v-scroll = falling. The shader adds uScroll*uTime to the
    // sampled UV, so a feature sits where v = V - speed*t: increasing speed
    // walks it toward v=0, which is the bottom of the cylinder.
    scroll: [0, speed],
    doubleSide: true,
  });
  mat.depthWrite = false;
  return new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, 16, 10, 1, true),
    mat
  );
}

const rainNear = rainLayer(4, 2.6, 0.5, 5);
const rainFar = rainLayer(9, 1.9, 0.35, 8);
scene.add(rainNear, rainFar);

// --- antenna beacon ---------------------------------------------------------

const beacon = new THREE.Mesh(
  new THREE.SphereGeometry(0.14, 6, 4),
  psx.material({ color: 0xff_20_20, unlit: true })
);
beacon.material.transparent = true; // blinks via uOpacity
beacon.position.set(-8.5, 6.6, 5.5); // mast top (blender y -> three -z)
scene.add(beacon);

window.addEventListener("resize", () => {
  psx.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();

function loop() {
  requestAnimationFrame(loop);
  const elapsed = clock.getElapsedTime();

  controls.update();
  rainNear.position.copy(camera.position);
  rainFar.position.copy(camera.position);

  // sign buzz: mostly on, dropping out in irregular bursts
  const buzz =
    Math.sin(elapsed * 31) * Math.sin(elapsed * 7.3) > -0.35 ||
    Math.sin(elapsed * 0.9) > 0.8;
  for (const flickerMat of flickerMats) {
    flickerMat.uniforms.uOpacity.value = buzz ? 1.0 : 0.25;
  }

  // beacon: slow blink
  beacon.material.uniforms.uOpacity.value = elapsed % 2.2 < 1.4 ? 1.0 : 0.0;

  if (camera.aspect !== psx.viewAspect) {
    camera.aspect = psx.viewAspect;
    camera.updateProjectionMatrix();
  }
  psx.render(scene, camera, elapsed);
}
loop();
