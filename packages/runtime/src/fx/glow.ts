// Things that glow by being added on rather than lit: fire cards and halos.
import * as THREE from "three";
import type { FireSpot } from "@df/core/world/data.ts";
import { Builder } from "@df/render/mesh/builder.ts";
import { mat } from "@df/render/material/material.ts";

/** a fire spot's flames, as crossed cards of the atlas's "fire" tile */
export function flameCards(
  scene: THREE.Object3D,
  atlas: THREE.Texture,
  list: FireSpot[]
) {
  // --- flames in the oven, the fireplace, the braziers and the torches: crossed cards of the fire tile, added on, scrolling up ---
  const fireMat = mat({
    map: atlas,
    tiled: true,
    mode: "unlit",
    blend: "add",
    scroll: [0, -0.8],
    side: THREE.DoubleSide,
    alphaTest: 0.5,
  });
  const fireMeshes = list.map((flame) => {
    const { dir, w, h } = flame;
    // every fire the build passes (and so the bake) file faces a way and has a size
    if (!dir || w === undefined || h === undefined) {
      throw new Error("a flame needs a facing and a size");
    }
    const flameBuilder = new Builder();
    flameBuilder.cards(0, 0, 0, w, h, "fire", {
      n: 2,
      a0: Math.atan2(dir[2], dir[0]) + Math.PI / 2,
      hint: {},
    });
    const mesh = new THREE.Mesh(flameBuilder.geometry(), fireMat);
    mesh.position.fromArray(flame.p);
    mesh.renderOrder = 2;
    scene.add(mesh);
    return mesh;
  });
  return { fireMat, fireMeshes };
}

/** an additive, unfogged glow ball, as a beacon seen from afar */
export function halo(
  group: THREE.Object3D,
  pos: number[],
  col: string,
  size: number,
  intensity = 0.5
) {
  const mesh = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1, 0),
    mat({
      color: col,
      mode: "unlit",
      blend: "add",
      intensity,
      fog: false,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  mesh.position.fromArray(pos);
  mesh.scale.setScalar(size);
  mesh.renderOrder = 3;
  group.add(mesh);
  return mesh;
}
