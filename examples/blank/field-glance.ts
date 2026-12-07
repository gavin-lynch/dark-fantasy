// A short look at a place, laid over whatever camera rig is in charge
// (Hon-Meo's opening glance): ease in, hold on the spot, ease back on the
// engine's envelope. The rig keeps running underneath, so the hand-back is
// seamless; any manual camera input ends it at once.
import * as THREE from "three";
import { envelope } from "@df/core/time/timeline.ts";

const RISE = 0.45,
  HOLD = 1.1,
  FALL = 0.6,
  TOTAL = RISE + HOLD + FALL;
/** closer than this, the spot is already in plain view */
const NEAR = 5;

export class FieldGlance {
  private time = TOTAL;
  private readonly target = new THREE.Vector3();
  private readonly rig = new THREE.Quaternion();
  private readonly lifted = new THREE.Vector3();

  get active() {
    return this.time < TOTAL;
  }

  start(
    spot: { x: number; y: number; z: number },
    from: { x: number; z: number }
  ) {
    if (Math.hypot(spot.x - from.x, spot.z - from.z) < NEAR) {
      return false;
    }
    this.target.set(spot.x, spot.y + 1, spot.z);
    this.time = 0;
    return true;
  }

  /** after the rig has placed the camera this frame */
  apply(dt: number, camera: THREE.PerspectiveCamera, manual: boolean) {
    if (!this.active) {
      return;
    }
    this.time = manual ? TOTAL : this.time + dt;
    const weight = envelope(this.time, RISE, HOLD, FALL);
    if (weight <= 0) {
      return;
    }
    this.rig.copy(camera.quaternion);
    // rise a little, so the spot is seen over whatever stands in front of it
    this.lifted.copy(camera.position);
    this.lifted.y += 2.5;
    camera.position.lerp(this.lifted, weight);
    camera.lookAt(this.target);
    camera.quaternion.slerp(this.rig, 1 - weight);
  }
}
