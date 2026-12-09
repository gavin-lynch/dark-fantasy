// A fish's model: a low-poly body, a hinged tail plate and fins (the shark's
// dorsal fin, side fins and a toothed jaw), every kind on its own skin.
import { trisGeometry } from "@df/render/mesh/tris.ts";
import type { SkinKind } from "./fish-skin.ts";
import { skin } from "./fish-skin.ts";
import { mat } from "@df/render/material/material.ts";
import * as THREE from "three";

// a fish's body: a nose, a ring round its thickest part, a tail joint; the tail and fins are separate thin plates
function bodyGeo(bodyLen: number, width: number, height: number) {
  const nose = [0, -height * 0.1, bodyLen * 0.5],
    ring = [
      [0, height, bodyLen * 0.1],
      [width, 0, bodyLen * 0.08],
      [0, -height * 0.85, bodyLen * 0.1],
      [-width, 0, bodyLen * 0.08],
    ],
    tail = [0, 0, -bodyLen * 0.42];
  const positions: number[] = [],
    uv: number[] = [],
    uvOf = (point: number[]) => [
      0.5 + point[2] / bodyLen,
      0.5 + point[1] / (2 * height),
    ];
  for (let i = 0; i < 4; i += 1) {
    const a = ring[i],
      b = ring[(i + 1) % 4];
    positions.push(...nose, ...b, ...a);
    uv.push(...uvOf(nose), ...uvOf(b), ...uvOf(a));
    positions.push(...a, ...b, ...tail);
    uv.push(...uvOf(a), ...uvOf(b), ...uvOf(tail));
  }
  return trisGeometry(positions, uv);
}

const plate = (pts: number[][], uvs: number[][]) =>
  trisGeometry(pts.flat(), uvs.flat());

export function makeFish(kind: SkinKind, bodyLen: number) {
  const width = bodyLen * (kind === "shark" ? 0.13 : 0.11);
  let height = bodyLen * 0.14;
  if (kind === "carp") {
    height = bodyLen * 0.17;
  } else if (kind === "shark") {
    height = bodyLen * 0.15;
  }
  const tex = skin(kind),
    bodyMat = mat({
      map: tex,
      amb: 0.55,
      intensity: kind === "minnow" ? 1.15 : 1,
    }),
    finMat = mat({ map: tex, amb: 0.55, side: THREE.DoubleSide });
  const root = new THREE.Group(),
    body = new THREE.Mesh(bodyGeo(bodyLen, width, height), bodyMat);
  root.add(body);
  const tailPivot = new THREE.Group();
  tailPivot.position.z = -bodyLen * 0.4;
  root.add(tailPivot);
  const tailLen = kind === "shark" ? 0.34 : 0.26;
  tailPivot.add(
    new THREE.Mesh(
      plate(
        [
          [0, 0, 0],
          [0, height * (kind === "shark" ? 1.9 : 1.2), -bodyLen * tailLen],
          [
            0,
            -height * (kind === "shark" ? 1.0 : 1.1),
            -bodyLen * tailLen * 0.9,
          ],
        ],
        [
          [0.1, 0.5],
          [0, 1],
          [0, 0],
        ]
      ),
      finMat
    )
  );
  if (kind === "shark") {
    root.add(
      new THREE.Mesh(
        plate(
          [
            [0, height * 0.9, bodyLen * 0.08],
            [0, height * 0.9 + bodyLen * 0.19, -bodyLen * 0.06],
            [0, height * 0.85, -bodyLen * 0.14],
          ],
          [
            [0.5, 0.9],
            [0.45, 1],
            [0.4, 0.9],
          ]
        ),
        finMat
      )
    ); // the dorsal fin
    for (const side of [-1, 1]) {
      root.add(
        new THREE.Mesh(
          plate(
            [
              [side * width * 0.8, -height * 0.4, bodyLen * 0.12],
              [side * (width + bodyLen * 0.16), -height * 0.9, -bodyLen * 0.04],
              [side * width * 0.8, -height * 0.5, -bodyLen * 0.04],
            ],
            [
              [0.6, 0.3],
              [0.5, 0.1],
              [0.55, 0.3],
            ]
          ),
          finMat
        )
      );
    }
    const jaw = new THREE.Group();
    jaw.position.set(0, -height * 0.55, bodyLen * 0.2);
    root.add(jaw);
    root.userData.jaw = jaw; // hinged at the back of the mouth
    jaw.add(
      new THREE.Mesh(
        plate(
          [
            [-width * 0.6, 0, bodyLen * 0.24],
            [width * 0.6, 0, bodyLen * 0.24],
            [0, -height * 0.22, 0],
          ],
          [
            [0.9, 0.2],
            [0.9, 0.2],
            [0.7, 0.1],
          ]
        ),
        mat({ color: "#e8e0dc", amb: 0.6, side: THREE.DoubleSide })
      )
    );
    for (const toothX of [-0.4, 0, 0.4]) {
      jaw.add(
        new THREE.Mesh(
          plate(
            [
              [toothX * width - 0.03, 0, bodyLen * 0.2],
              [toothX * width + 0.03, 0, bodyLen * 0.2],
              [toothX * width, 0.07, bodyLen * 0.21],
            ],
            [
              [0.95, 0.5],
              [0.95, 0.5],
              [0.95, 0.6],
            ]
          ),
          mat({ color: "#ffffff", mode: "unlit", side: THREE.DoubleSide })
        )
      );
    }
  } else {
    root.add(
      new THREE.Mesh(
        plate(
          [
            [0, height * 0.9, bodyLen * 0.06],
            [0, height * 1.5, -bodyLen * 0.08],
            [0, height * 0.85, -bodyLen * 0.18],
          ],
          [
            [0.5, 0.9],
            [0.45, 1],
            [0.4, 0.9],
          ]
        ),
        finMat
      )
    );
  }
  root.userData.tail = tailPivot;
  return root;
}
