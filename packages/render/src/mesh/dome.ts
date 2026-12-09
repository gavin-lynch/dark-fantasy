// The sky's dome: rings of quads from below the horizon to the zenith,
// u round the sky and v up the painted band (el0 at its foot, el1 at its
// top). Normals are left at zero: the dome is drawn unlit.
import * as THREE from "three";
import { ringAngle } from "@df/core/math/ring.ts";

export interface DomeSpec {
  /** the rings' elevations in degrees, from the lowest up */
  rings: readonly number[];
  /** the elevations the sky's painting runs between (v = 0 and v = 1) */
  el0: number;
  el1: number;
  radius?: number;
  /** quads round each ring */
  segs?: number;
}

export function skyDome({
  rings,
  el0,
  el1,
  radius = 300,
  segs = 16,
}: DomeSpec): THREE.BufferGeometry {
  const domePoint = (az: number, el: number) => {
    const elevRad = (el * Math.PI) / 180;
    return [
      Math.cos(az) * Math.cos(elevRad) * radius,
      Math.sin(elevRad) * radius,
      Math.sin(az) * Math.cos(elevRad) * radius,
    ];
  };
  const vCoord = (el: number) => (el - el0) / (el1 - el0);
  const positions: number[] = [],
    uv: number[] = [];
  for (let j = 0; j < rings.length - 1; j += 1) {
    for (let i = 0; i < segs; i += 1) {
      const a0 = ringAngle(i, segs),
        a1 = ringAngle(i, segs, 1),
        e0 = rings[j],
        e1 = rings[j + 1];
      const quad = [
        [a0, e0],
        [a1, e0],
        [a1, e1],
        [a0, e1],
      ];
      for (const k of [0, 1, 2, 0, 2, 3]) {
        positions.push(...domePoint(quad[k][0], quad[k][1]));
        uv.push(quad[k][0] / (Math.PI * 2), vCoord(quad[k][1]));
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3)
  );
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute(
    "normal",
    new THREE.Float32BufferAttribute(new Array(positions.length).fill(0), 3)
  );
  return geometry;
}
