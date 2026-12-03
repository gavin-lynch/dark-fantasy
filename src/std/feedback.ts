// The hit-feel system: the small decaying numbers that make impacts land.
// Hit-stop freezes the world for a few frames so a hit reads; shake jolts the
// camera; the flashes (pickup, hurt, heal) ride the HUD meters. Producers —
// the sword, the enemies' events, a skull coming in — call in; the game step
// ticks it once per frame; the HUD and the camera read it.
import * as THREE from "three";

export class Feedback {
  /** seconds of world-freeze left on the current hit */
  hitstop = 0;
  /** camera jolt, 0..~0.4 */
  shake = 0;
  /** a skull came in */
  pickup = 0;
  /** the knight took a hit */
  hurt = 0;
  /** the knight's life came back */
  heal = 0;

  /** a landed hit: freeze the world for `stop` seconds, jolt by `shakeAmt` */
  hit(stop: number, shakeAmt = 0) {
    this.hitstop = stop;
    if (shakeAmt) {
      this.shakeBy(shakeAmt);
    }
  }

  shakeBy(amt: number) {
    this.shake = Math.max(this.shake, amt);
  }

  flash(kind: "pickup" | "hurt" | "heal", k = 1) {
    this[kind] = k;
  }

  /** the pickup meter's decay, every frame */
  tick(dt: number) {
    this.pickup = Math.max(0, this.pickup - dt * 2.5);
  }

  /** the hit-stop countdown, on the steps that simulate; true = frozen */
  freezeTick(dt: number) {
    const frozen = this.hitstop > 0;
    if (frozen) {
      this.hitstop -= dt;
    }
    return frozen;
  }

  /** jolt a camera position by the current shake, then ease the shake down */
  jitter(target: THREE.Vector3, dt: number) {
    if (this.shake <= 0) {
      return;
    }
    target.add(
      new THREE.Vector3(
        Math.random() - 0.5,
        Math.random() - 0.5,
        Math.random() - 0.5
      ).multiplyScalar(this.shake)
    );
    this.shake = Math.max(0, this.shake - dt * 0.9);
  }

  /** the hurt/heal meters' decay, on the steps that show the knight's state */
  tickMeters(dt: number) {
    this.hurt = Math.max(0, this.hurt - dt * 1.6);
    this.heal = Math.max(0, this.heal - dt * 1.8);
  }
}
