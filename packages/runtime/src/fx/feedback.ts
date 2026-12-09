// The hit-feel system: the small decaying numbers that make impacts land.
// Hit-stop freezes the world for a few frames so a hit reads; shake jolts the
// camera; the flashes (pickup, hurt, heal) ride the HUD meters. Producers —
// the sword, the enemies' events, a skull coming in — call in; the game step
// ticks it once per frame; the HUD and the camera read it. How fast each
// meter falls is the title's (FeelRates).
import { decay, jolt, kick } from "@df/core/anim/feel.ts";

/** what is left of a stop after its last whole frame is float residue (0.05 − 3/60 ≈ 7e-18), not another frame */
const STOP_RESIDUE = 1e-6;

/** each meter's fall, per second */
export interface FeelRates {
  shake: number;
  pickup: number;
  hurt: number;
  heal: number;
}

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
  readonly rates: FeelRates;

  constructor(rates: FeelRates) {
    this.rates = rates;
  }

  /** a landed hit: freeze the world for `stop` seconds, jolt by `shakeAmt` */
  hit(stop: number, shakeAmt = 0) {
    this.hitstop = stop;
    if (shakeAmt) {
      this.shakeBy(shakeAmt);
    }
  }

  shakeBy(amt: number) {
    this.shake = kick(this.shake, amt);
  }

  flash(kind: "pickup" | "hurt" | "heal", amount = 1) {
    this[kind] = amount;
  }

  /** the pickup meter's decay, every frame */
  tick(dt: number) {
    this.pickup = decay(this.pickup, this.rates.pickup, dt);
  }

  /** the hit-stop countdown, on the steps that simulate; true = frozen */
  freezeTick(dt: number) {
    const frozen = this.hitstop > STOP_RESIDUE;
    if (frozen) {
      this.hitstop -= dt;
    }
    return frozen;
  }

  /** jolt a camera position by the current shake, then ease the shake down */
  jitter(target: { x: number; y: number; z: number }, dt: number) {
    if (this.shake <= 0) {
      return;
    }
    jolt(target, this.shake);
    this.shake = decay(this.shake, this.rates.shake, dt);
  }

  /** the hurt/heal meters' decay, on the steps that show the knight's state */
  tickMeters(dt: number) {
    this.hurt = decay(this.hurt, this.rates.hurt, dt);
    this.heal = decay(this.heal, this.rates.heal, dt);
  }
}
