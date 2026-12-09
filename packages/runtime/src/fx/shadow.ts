// The blob shadow: a flat quad on the ground with the shadow tile, drawn
// subtractively — any actor that stands on something gets one.

import { mat } from "@df/render/material/material.ts";
import { tileUV } from "@df/render/texture/textures.ts";
import * as THREE from "three";

// a flat quad on the ground with the blob-shadow tile, drawn as B - F (the PS1's subtractive mode)
export function blobShadow(atlas: THREE.Texture) {
  const tile = tileUV("shadow");
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(
      [
        -0.5, 0, 0.5, 0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, 0.5, 0.5, 0, -0.5,
        -0.5, 0, -0.5,
      ],
      3
    )
  );
  geometry.setAttribute(
    "uv",
    new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2)
  );
  geometry.setAttribute(
    "normal",
    new THREE.Float32BufferAttribute(
      new Array(18).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)),
      3
    )
  );
  geometry.setAttribute(
    "tile",
    new THREE.Float32BufferAttribute(new Array(6).fill(tile).flat(), 4)
  );
  const mesh = new THREE.Mesh(
    geometry,
    mat({
      map: atlas,
      tiled: true,
      mode: "unlit",
      blend: "sub",
      color: "#464646",
      decal: 2,
    })
  );
  mesh.renderOrder = 1;
  return mesh;
}

/** sit a blob shadow on the ground under (x, z), just clear of it */
export function placeShadow(
  shadow: THREE.Object3D,
  x: number,
  groundY: number,
  z: number
) {
  shadow.position.set(x, groundY + 0.03, z);
}

/** a blob shadow's size as what casts it rises: 1.3 on the ground, shrinking by falloff a metre down to min */
export const shadowShrink = (height: number, falloff: number, min: number) =>
  Math.max(min, 1.3 - height * falloff);
