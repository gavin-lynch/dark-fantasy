// Debris: pieces thrown loose into the scene that tumble under gravity,
// bounce and settle on the ground they fell toward, then sink away and are
// removed — a body falling apart, a thing smashed.
import { sweep } from "@df/core/fx/sweep.ts";
import { GRAVITY } from "@df/sim/rapier.ts";
import type * as THREE from "three";

interface Piece {
  mesh: THREE.Object3D;
  /** velocity */
  v: THREE.Vector3;
  /** spin, radians a second about each axis */
  w: THREE.Vector3;
  /** the ground it settles on */
  groundY: number;
  /** seconds since it was thrown */
  t: number;
}

const FLY_S = 4;
const SINK_S = 6;

export class Debris {
  private readonly pieces: Piece[] = [];
  private readonly scene: THREE.Object3D;
  /** a hard bounce, now and then (three in ten) */
  private readonly onBounce?: () => void;
  constructor(scene: THREE.Object3D, onBounce?: () => void) {
    this.scene = scene;
    this.onBounce = onBounce;
  }
  /** throw a mesh already in the scene with velocity v and spin w, to settle on groundY */
  throw(
    mesh: THREE.Object3D,
    v: THREE.Vector3,
    w: THREE.Vector3,
    groundY: number
  ) {
    this.pieces.push({ mesh, v, w, groundY, t: 0 });
  }
  update(dt: number) {
    sweep(this.pieces, (piece) => this.step(piece, dt));
  }
  /** one piece's frame; false once it has sunk away */
  private step(piece: Piece, dt: number) {
    piece.t += dt;
    if (piece.t < FLY_S) {
      this.fly(piece, dt);
    } else if (piece.t < SINK_S) {
      piece.mesh.position.y -= dt * 0.35;
    } else {
      this.scene.remove(piece.mesh);
      return false;
    }
    return true;
  }
  private fly(piece: Piece, dt: number) {
    const { mesh, v, w } = piece;
    v.y -= GRAVITY * 0.9 * dt;
    mesh.position.addScaledVector(v, dt);
    mesh.rotation.x += w.x * dt;
    mesh.rotation.y += w.y * dt;
    mesh.rotation.z += w.z * dt;
    if (mesh.position.y >= piece.groundY + 0.05) {
      return;
    }
    mesh.position.y = piece.groundY + 0.05;
    if (v.y < -1.2) {
      v.y *= -0.32;
      v.x *= 0.55;
      v.z *= 0.55;
      w.multiplyScalar(0.5);
      if (Math.random() < 0.3) {
        this.onBounce?.();
      }
    } else {
      v.set(0, 0, 0);
      w.multiplyScalar(0.8);
    }
  }
}
