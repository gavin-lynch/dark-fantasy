// The people's walk cycle (speed in m/s), and the idle sway, look and gestures when they stand.
import type { Person } from "./people.ts";

// walk cycle (speed in m/s) or idle when speed is 0
export function animate(person: Person, speed: number, dt: number, t: number) {
  const moving = speed > 0.05;
  const gait = moving ? Math.min(1, speed / 1.1) : 0;
  person.phase += (dt * speed * 4.6) / person.scale;
  const sinPhase = Math.sin(person.phase),
    cosPhase = Math.cos(person.phase);
  if (!person.seated) {
    const stepAmp = 0.48 * person.stride; // shorter steps in a skirt or long coat
    person.legs[0][0].rotation.x = -sinPhase * stepAmp * gait;
    person.legs[1][0].rotation.x = sinPhase * stepAmp * gait;
    person.legs[0][1].rotation.x = 0.04 + Math.max(0, cosPhase) * 0.85 * gait;
    person.legs[1][1].rotation.x = 0.04 + Math.max(0, -cosPhase) * 0.85 * gait;
    person.body.position.y = (Math.abs(cosPhase) - 0.6) * 0.04 * gait;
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
  if (person.smoker) {
    // a drag every few seconds
    const dragPhase = (t * 0.22 + person.phase) % 1,
      lift = dragPhase < 0.25 ? Math.sin((dragPhase / 0.25) * Math.PI) : 0;
    person.arms[0][0].rotation.x = -0.1 - lift * 0.45;
    person.arms[0][1].rotation.x = -0.4 - lift * 1.75;
    person.arms[0][0].rotation.z = 0.1 + lift * 0.35;
  }
  if (person.wave) {
    person.arms[1][0].rotation.x = -1.1 + Math.sin(t * 3.2) * 0.75;
    person.arms[1][1].rotation.x = -0.15;
  }
  if (person.cook) {
    person.arms[0][1].rotation.x = -1.2 + Math.sin(t * 5) * 0.25;
    person.arms[1][1].rotation.x = -1.1 + Math.sin(t * 3.3 + 1) * 0.2;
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
