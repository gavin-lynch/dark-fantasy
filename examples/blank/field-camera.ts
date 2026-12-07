// A squad-command field camera (Hon-Meo's CameraRig rules) as a FramingPolicy
// on the same runner as Hollowmere's chase camera. Zoom snaps between presets
// along a geometric distance curve with pitch rising late; Q/E turn in 45
// degree steps on a speed-capped spring; it drifts in behind only after a
// spell of walking with no hand on the camera; and it leads ahead of the
// walker and toward the cursor so you see where you are going.
import type {
  Boom,
  CameraState,
  Follow,
  Framing,
  FramingPolicy,
  OrbitInput,
  YawPull,
} from "@df/core/camera/framing.ts";
import type { Vec3 } from "@df/core/math/vec3.ts";
import { damp, lerp, wrapA } from "@df/core/math/scalar.ts";
import { clamp } from "@df/core/math/scalar.ts";

export const ZOOM_PRESETS = [
  { name: "Close", t: 0 },
  { name: "Medium", t: 0.5 },
  { name: "Far", t: 1 },
] as const;
const NEAR_DIST = 6.5;
const FAR_DIST = 28;
const NEAR_PITCH = 0.2;
const FAR_PITCH = 0.8;
const WHEEL_STEP = 0.1;
const STEP = Math.PI / 4;
const STEP_REPEAT_START = 0.5;
const STEP_REPEAT_MIN = 0.22;
const DRIFT_DELAY = 0.35;
const DRIFT_RATE = 1.3;
const DRIFT_MAX_SPEED = 0.9;
const DRIFT_MAX_ANGLE = 2.3;
const MANUAL_HOLD = 3;
const TURN = { spring: 6, maxSpeed: 4.8 };

// distance grows geometrically so each wheel notch feels like the same step;
// pitch rises late so close views stay low
export const distAt = (t: number) => NEAR_DIST * (FAR_DIST / NEAR_DIST) ** t;
export const pitchAt = (t: number) =>
  NEAR_PITCH + (FAR_PITCH - NEAR_PITCH) * t ** 1.5;

const fieldBoom = (): Boom => ({ radius: 0.3, minDist: 3.5, recover: 2 });

export interface FieldSubject {
  pos: Vec3;
  facing: number;
  speed: number;
  airborne: boolean;
  /** the ground point under the pointer, for aim lead */
  cursor?: Vec3;
}

export interface FieldInput {
  rotate: -1 | 0 | 1;
  recenter: boolean;
  cycleZoom: boolean;
  wheel: number;
  dragX: number;
  dragY: number;
}

export class FieldFraming implements FramingPolicy<FieldSubject, FieldInput> {
  readonly initial: Framing;
  readonly ease = 5;
  readonly pitchUserRange: [number, number] = [-0.6, 0.6];
  zoom: number = ZOOM_PRESETS[1].t;
  private targetYaw = 0;
  private repeat = 0;
  private holdTime = 0;
  private walkTime = 0;
  private manualCooldown = 0;
  private readonly lead: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly vel = { x: 0, z: 0 };
  private readonly last = { x: 0, z: 0 };

  constructor() {
    this.initial = {
      pitch: pitchAt(this.zoom),
      dist: distAt(this.zoom),
      height: 1,
      fov: 50,
    };
  }

  get zoomName() {
    let best: (typeof ZOOM_PRESETS)[number] = ZOOM_PRESETS[0];
    for (const preset of ZOOM_PRESETS) {
      if (Math.abs(preset.t - this.zoom) < Math.abs(best.t - this.zoom)) {
        best = preset;
      }
    }
    return best.name;
  }

  get lookOffset(): Vec3 {
    return { x: 0, y: distAt(this.zoom) * 0.1, z: 0 };
  }

  orbit(
    inp: FieldInput,
    dt: number,
    state: Readonly<CameraState>,
    sub: FieldSubject
  ): OrbitInput {
    this.stepRotate(dt, inp.rotate);
    if (inp.recenter) {
      this.targetYaw = state.yaw + wrapA(sub.facing + Math.PI - state.yaw);
    }
    if (inp.cycleZoom) {
      this.zoom = (
        ZOOM_PRESETS.find((preset) => preset.t > this.zoom + 0.01) ??
        ZOOM_PRESETS[0]
      ).t;
    }
    if (inp.wheel) {
      this.zoom = clamp(this.zoom + inp.wheel * WHEEL_STEP, 0, 1);
    }
    this.targetYaw -= inp.dragX * 0.006;
    const manual = inp.rotate !== 0 || inp.dragX !== 0 || inp.recenter;
    if (manual) {
      this.manualCooldown = MANUAL_HOLD;
    }
    this.manualCooldown -= dt;
    this.drift(dt, sub);
    this.updateLead(dt, sub);
    return { yaw: 0, pitch: inp.dragY * 0.004, active: manual };
  }

  framing(state: Readonly<CameraState>): Framing {
    return {
      pitch: clamp(pitchAt(this.zoom) + state.pitchUser, 0.06, 1.5),
      dist: distAt(this.zoom),
      height: 1,
      fov: 50,
    };
  }

  yawPull(): YawPull {
    return {
      toward: this.targetYaw,
      rate: 0,
      spring: { k: TURN.spring, maxSpeed: TURN.maxSpeed },
    };
  }

  // keep up when the walker runs; rise slowly with jumps so the view doesn't
  // bob, but drop quickly after a fall
  follow(state: Readonly<CameraState>, sub: FieldSubject): Follow {
    const falling = sub.pos.y + 1 < state.target.y - 2;
    let y = 3;
    if (sub.airborne) {
      y = falling ? 4 : 0.8;
    }
    return { xz: 3.2 + Math.min(1.5, sub.speed) * 3, y, lead: this.lead };
  }

  readonly boom = fieldBoom;

  snapYaw(sub: FieldSubject) {
    this.targetYaw = sub.facing + Math.PI;
    this.walkTime = 0;
    this.lead.x = 0;
    this.lead.z = 0;
    this.last.x = sub.pos.x;
    this.last.z = sub.pos.z;
    return this.targetYaw;
  }

  private stepRotate(dt: number, dir: -1 | 0 | 1) {
    if (dir === 0) {
      this.repeat = 0;
      this.holdTime = 0;
      return;
    }
    this.holdTime += dt;
    this.repeat -= dt;
    if (this.repeat <= 0) {
      this.targetYaw += dir * STEP;
      this.repeat = Math.max(
        STEP_REPEAT_MIN,
        STEP_REPEAT_START - this.holdTime * 0.25
      );
    }
  }

  private drift(dt: number, sub: FieldSubject) {
    const active = sub.speed > 0.1 && this.manualCooldown <= 0;
    this.walkTime = active ? this.walkTime + dt : 0;
    if (this.walkTime <= DRIFT_DELAY) {
      return;
    }
    const diff = wrapA(sub.facing + Math.PI - this.targetYaw);
    if (Math.abs(diff) > DRIFT_MAX_ANGLE) {
      return;
    }
    const lean = lerp(1.1, 0.45, this.zoom);
    const ramp = Math.min(1, (this.walkTime - DRIFT_DELAY) / 1.2);
    const step = diff * damp(DRIFT_RATE * lean * ramp, dt);
    const cap = DRIFT_MAX_SPEED * lean * dt;
    this.targetYaw += clamp(step, -cap, cap);
  }

  private updateLead(dt: number, sub: FieldSubject) {
    if (dt > 0) {
      const velBlend = damp(3, dt);
      this.vel.x += ((sub.pos.x - this.last.x) / dt - this.vel.x) * velBlend;
      this.vel.z += ((sub.pos.z - this.last.z) / dt - this.vel.z) * velBlend;
    }
    this.last.x = sub.pos.x;
    this.last.z = sub.pos.z;
    const ahead = lerp(1.25, 0.7, this.zoom);
    let leadX = this.vel.x * 0.55 + Math.sin(sub.facing) * ahead;
    let leadZ = this.vel.z * 0.55 + Math.cos(sub.facing) * ahead;
    if (sub.cursor) {
      const aimX = sub.cursor.x - sub.pos.x,
        aimZ = sub.cursor.z - sub.pos.z,
        aimDist = Math.hypot(aimX, aimZ);
      if (aimDist > 0) {
        const pull = Math.min(aimDist * 0.1, 1.5) / aimDist;
        leadX += aimX * pull;
        leadZ += aimZ * pull;
      }
    }
    const reach = 4.5 + Math.min(1.5, sub.speed) * 2,
      leadLen = Math.hypot(leadX, leadZ);
    if (leadLen > reach) {
      leadX *= reach / leadLen;
      leadZ *= reach / leadLen;
    }
    const leadBlend = damp(1.6, dt);
    this.lead.x += (leadX - this.lead.x) * leadBlend;
    this.lead.z += (leadZ - this.lead.z) * leadBlend;
  }
}
