import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { PSXContext } from "../src/psx/index.ts";
import { createPSXGui } from "../src/psx/adapters/gui.ts";

// Ported from three-psx's golden-hour example: same scene, same values,
// drawn through lopoly.
// An outdoor pool at golden hour. Sun low in the west, warm key light, and a
// purple-blue ambient bounced off the sky.

const psx = new PSXContext({ width: 320, height: 240, dither: 1.0 });
psx.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(psx.domElement);
psx.domElement.style.width = "100vw";
psx.domElement.style.height = "100vh";

psx.setLight([0.85, -0.28, 0.1], 0xff_b0_70, 0x8c_80_a2);
psx.setFog(0xc9_7b_4e, 40, 230);

createPSXGui(psx); // after the golden-hour values so the panel shows them

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x2e_2a_5a);
const camera = new THREE.PerspectiveCamera(60, psx.viewAspect, 0.1, 600);
camera.position.set(15, 3.8, 10);

const controls = new OrbitControls(camera, psx.domElement);
controls.target.set(0, 0.5, 0);
controls.maxPolarAngle = Math.PI / 2 - 0.02;
controls.maxDistance = 60;

const textureLoader = new THREE.TextureLoader();

function tex(name: string, repeatX = 1, repeatY = repeatX) {
  const t = textureLoader.load(`./public/pool/${name}.png`);
  t.repeat.set(repeatX, repeatY);
  return t;
}

// --- environment model ------------------------------------------------------
// Blender-authored, with *_unlit on the baked-bright surfaces (pool basin,
// ropes) and *_nofog on the painted mountain backdrop.

new GLTFLoader().load("./public/pool/pool_env.glb", (gltf) => {
  psx.applyToGLTF(gltf.scene);
  scene.add(gltf.scene);
});

// --- water ------------------------------------------------------------------

const water = new THREE.Mesh(
  new THREE.PlaneGeometry(25.8, 13.3, 8, 4),
  psx.material({
    map: tex("water", 6, 3),
    unlit: true,
    opacity: 0.72,
    scroll: [0.012, 0.006],
  })
);
water.rotation.x = -Math.PI / 2;
water.position.y = -0.15;
scene.add(water);

// --- sky dome + sun ---------------------------------------------------------

const sky = new THREE.Mesh(
  new THREE.SphereGeometry(420, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2),
  psx.material({
    map: tex("sky_goldenhour"),
    unlit: true,
    noFog: true,
    doubleSide: true,
  })
);
scene.add(sky);

const sun = new THREE.Mesh(
  new THREE.CircleGeometry(22, 12),
  psx.material({ color: 0xff_e3_b0, unlit: true, noFog: true })
);
sun.position.set(-360, 88, 40);
sun.lookAt(0, 0, 0);
scene.add(sun);

// --- clouds: flat billboards drifting slowly around the sky -----------------

const clouds = new THREE.Group();
{
  const cloudRng = (start: number) => {
    let seed = start;
    return () => {
      seed = (seed * 16_807) % 2_147_483_647;
      return seed / 2_147_483_647;
    };
  };
  const rand = cloudRng(1234);
  for (let i = 0; i < 11; i += 1) {
    const mat = psx.material({
      map: tex(`cloud_${1 + (i % 3)}`),
      unlit: true,
      noFog: true,
      doubleSide: true,
    });
    const width = 70 + rand() * 80;
    const cloud = new THREE.Mesh(
      new THREE.PlaneGeometry(width, width / 2),
      mat
    );
    const ang = rand() * Math.PI * 2;
    const dist = 250 + rand() * 90;
    cloud.position.set(
      Math.cos(ang) * dist,
      55 + rand() * 90,
      Math.sin(ang) * dist
    );
    cloud.lookAt(0, cloud.position.y * 0.6, 0); // face inward, slight tilt
    clouds.add(cloud);
  }
}
scene.add(clouds);

window.addEventListener("resize", () => {
  psx.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();

function loop() {
  requestAnimationFrame(loop);
  const elapsed = clock.getElapsedTime();

  controls.update();
  clouds.rotation.y = elapsed * 0.0035; // slow drift

  if (camera.aspect !== psx.viewAspect) {
    camera.aspect = psx.viewAspect;
    camera.updateProjectionMatrix();
  }
  psx.render(scene, camera, elapsed);
}
loop();
