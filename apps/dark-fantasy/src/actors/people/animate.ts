// The people's walk cycle (speed in m/s), and the idle sway, look and gestures when they stand.
import { legGait } from "@df/core/anim/pose.ts";
import type { Person } from "./people.ts";

// walk cycle (speed in m/s) or idle when speed is 0
export function animate(person: Person, speed: number, dt: number, t: number) {
  const moving = speed > 0.05;
  const gait = moving ? Math.min(1, speed / 1.1) : 0;
  person.phase += (dt * speed * 4.6) / person.scale;
  const sinPhase = Math.sin(person.phase),
    cosPhase = Math.cos(person.phase);
  if (!person.seated) {
    const stepAmp = 0.48 * person.stride, // shorter steps in a skirt or long coat
      legs = legGait(person.phase, stepAmp, 0.04, 0.04, gait);
    person.legs[0][0].rotation.x = legs.thighL;
    person.legs[1][0].rotation.x = legs.thighR;
    person.legs[0][1].rotation.x = legs.kneeL;
    person.legs[1][1].rotation.x = legs.kneeR;
    person.body.position.y = legs.bob;
    person.hips.rotation.y = -sinPhase * 0.07 * gait;
    person.torso.rotation.y = sinPhase * 0.12 * gait;
    person.hips.rotation.z = cosPhase * 0.03 * gait;
    person.torso.rotation.x =
      0.05 * gait + (moving ? 0 : Math.sin(t * 1.7 + person.phase) * 0.012);
  }
  const arm = (i: number, swing: number) => {
    const fixed = person.fixed[`arm${i}`];
    if (fixed) {
      person.arms[i][0].rotation.x = fixed[0];
      person.arms[i][1].rotation.x = fixed[1];
      return;
    }
    person.arms[i][0].rotation.x = swing * 0.42 * gait;
    person.arms[i][1].rotation.x = -0.18 - Math.max(0, -swing) * 0.45 * gait;
  };
  arm(0, sinPhase);
  arm(1, -sinPhase);
  if (person.wave) {
    person.arms[1][0].rotation.x = -1.1 + Math.sin(t * 3.2) * 0.75;
    person.arms[1][1].rotation.x = -0.15;
  }
  if (moving) {
    person.head.rotation.y *= 0.9;
  } else {
    person.head.rotation.y =
      Math.sin(t * 0.4 + person.phase) * 0.35 + (person.look || 0);
  }
  if (person.umb) {
    person.umb.rotation.z = Math.sin(person.phase * 0.5) * 0.04 * gait;
  }
}
