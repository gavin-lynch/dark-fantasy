// Verlet cloth, shared: a point moves on by its own last step (damped by
// keep) plus its acceleration, and links pull pairs of points back toward
// their rest length. Two storages, one rule: THREE vectors for the small
// cloths (the hero's scarf, plume and cloak), flat xyz arrays with pins for
// the big ones (banners).

import * as THREE from "three";

const _delta = new THREE.Vector3();

/** one verlet step for a point: on by (point - prev) * keep, plus accel * dt² */
export function integrate(
  point: THREE.Vector3,
  prev: THREE.Vector3,
  keep: number,
  accel: THREE.Vector3,
  dt: number
) {
  _delta.subVectors(point, prev).multiplyScalar(keep);
  prev.copy(point);
  point.add(_delta).addScaledVector(accel, dt * dt);
}

/** pull a and b toward rest apart; weightA is a's share of the correction (0: a is pinned) */
export function relax(
  a: THREE.Vector3,
  b: THREE.Vector3,
  rest: number,
  weightA = 0.5
) {
  _delta.subVectors(b, a);
  const dist = _delta.length() || 1e-6,
    stretch = (dist - rest) / dist;
  a.addScaledVector(_delta, stretch * weightA);
  b.addScaledVector(_delta, -stretch * (1 - weightA));
}

/** relax one link of a flat xyz cloth, at a stiffness; a pinned point does not move */
export function relaxFlat(
  pos: Float32Array,
  pin: Uint8Array,
  ia: number,
  ib: number,
  rest: number,
  stiffness: number
) {
  const offA = ia * 3,
    offB = ib * 3;
  const dx = pos[offB] - pos[offA],
    dy = pos[offB + 1] - pos[offA + 1],
    dz = pos[offB + 2] - pos[offA + 2],
    dist = Math.hypot(dx, dy, dz) || 1e-6;
  const pull = ((dist - rest) / dist) * stiffness,
    pinA = pin[ia],
    pinB = pin[ib];
  if (pinA && pinB) {
    return;
  }
  let weightA = 0.5,
    weightB = 0.5;
  if (pinA) {
    weightA = 0;
    weightB = 1;
  } else if (pinB) {
    weightA = 1;
    weightB = 0;
  }
  pos[offA] += dx * pull * weightA;
  pos[offA + 1] += dy * pull * weightA;
  pos[offA + 2] += dz * pull * weightA;
  pos[offB] -= dx * pull * weightB;
  pos[offB + 1] -= dy * pull * weightB;
  pos[offB + 2] -= dz * pull * weightB;
}

/** every link of a flat cloth, passes times over; links packs [a, b, rest, stiffness] per link */
export function solveLinks(
  pos: Float32Array,
  pin: Uint8Array,
  links: Float32Array,
  passes: number
) {
  for (let pass = 0; pass < passes; pass += 1) {
    for (let at = 0; at < links.length; at += 4) {
      relaxFlat(
        pos,
        pin,
        links[at],
        links[at + 1],
        links[at + 2],
        links[at + 3]
      );
    }
  }
}
