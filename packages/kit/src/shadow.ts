// The blob shadow: a flat quad on the ground with the shadow tile, drawn
// subtractively — any actor that stands on something gets one.
import * as THREE from "three";
import { mat } from "@df/engine/ps1.ts";
import { tileUV } from "@df/engine/textures.ts";

// a flat quad on the ground with the blob-shadow tile, drawn as B - F (the PS1's subtractive mode)
export function blobShadow(atlas) {
  const t = tileUV("shadow");
  const g = new THREE.BufferGeometry();
  g.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(
      [
        -0.5, 0, 0.5, 0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, 0.5, 0.5, 0, -0.5,
        -0.5, 0, -0.5,
      ],
      3
    )
  );
  g.setAttribute(
    "uv",
    new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2)
  );
  g.setAttribute(
    "normal",
    new THREE.Float32BufferAttribute(
      new Array(18).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)),
      3
    )
  );
  g.setAttribute(
    "tile",
    new THREE.Float32BufferAttribute(new Array(6).fill(t).flat(), 4)
  );
  const m = new THREE.Mesh(
    g,
    mat({
      map: atlas,
      tiled: true,
      mode: "unlit",
      blend: "sub",
      color: "#464646",
      decal: 2,
    })
  );
  m.renderOrder = 1;
  return m;
}
