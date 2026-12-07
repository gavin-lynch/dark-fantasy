// The camera runner: owns a three.js camera and the orbit state, and drives
// them with whatever FramingPolicy the title hands it. A chase camera, a
// squad-command field camera and a cutscene rail differ only in the policy.
import * as THREE from "three";
import type {
  CameraEnv,
  CameraState,
  FramingPolicy,
} from "@df/core/camera/framing.ts";
import type { Vec3 } from "@df/core/math/vec3.ts";
import {
  applyYawPull,
  boomStep,
  focusOf,
  followStep,
  orbitDir,
} from "@df/core/camera/framing.ts";
import { damp } from "@df/core/math/scalar.ts";
import { clamp } from "@df/core/math/scalar.ts";
import type { World } from "@df/engine/world.ts";

export class CameraRunner<
  S extends { pos: Vec3 },
  I,
  P extends FramingPolicy<S, I> = FramingPolicy<S, I>,
> {
  readonly cam: THREE.PerspectiveCamera;
  readonly env: CameraEnv;
  readonly policy: P;
  readonly state: CameraState;
  private readonly dir: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly want: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly probe: Vec3 = { x: 0, y: 0, z: 0 };

  constructor(camera: THREE.PerspectiveCamera, env: CameraEnv, policy: P) {
    this.cam = camera;
    this.env = env;
    this.policy = policy;
    const { initial } = policy;
    this.state = {
      ...initial,
      yaw: 0,
      yawVel: 0,
      pitchUser: 0,
      manualT: 9,
      curDist: initial.dist,
      target: { x: 0, y: 0, z: 0 },
      focus: { x: 0, y: 0, z: 0 },
    };
  }

  /** Cut: face the subject's heading and drop the followed point on it. */
  snap(subject: S) {
    const { state } = this;
    state.yaw = this.policy.snapYaw(subject);
    state.yawVel = 0;
    state.target.x = subject.pos.x;
    state.target.y = subject.pos.y + state.height;
    state.target.z = subject.pos.z;
    focusOf(state.target, undefined, state.focus);
    this.apply(subject);
  }

  update(dt: number, subject: S, input: I) {
    const { state, policy } = this;
    const orbit = policy.orbit(input, dt, state, subject);
    state.manualT = orbit.active ? 0 : state.manualT + dt;
    state.yaw -= orbit.yaw;
    state.pitchUser = clamp(
      state.pitchUser + orbit.pitch,
      policy.pitchUserRange[0],
      policy.pitchUserRange[1]
    );

    const framing = policy.framing(state, subject);
    const blend = damp(policy.ease, dt);
    state.pitch += (framing.pitch - state.pitch) * blend;
    state.dist += (framing.dist - state.dist) * blend;
    state.height += (framing.height - state.height) * blend;
    if (Math.abs(framing.fov - state.fov) > 0.01) {
      state.fov += (framing.fov - state.fov) * blend;
      this.cam.fov = state.fov;
      this.cam.updateProjectionMatrix();
    }

    const pull = policy.yawPull(state, subject);
    if (pull) {
      applyYawPull(state, pull, dt);
    }

    this.want.x = subject.pos.x;
    this.want.y = subject.pos.y + state.height;
    this.want.z = subject.pos.z;
    const follow = policy.follow(state, subject);
    followStep(state.target, this.want, follow, dt);
    focusOf(state.target, follow.lead, state.focus);
    this.apply(subject, dt);
  }

  private apply(subject: S, dt = 1) {
    const { state, policy } = this,
      { focus } = state,
      dir = orbitDir(state.yaw, state.pitch, this.dir),
      boom = policy.boom(state, subject);
    this.probe.x = focus.x + dir.x * state.dist;
    this.probe.y = focus.y + dir.y * state.dist;
    this.probe.z = focus.z + dir.z * state.dist;
    const free = this.env.clearance(
      focus,
      this.probe,
      boom.radius,
      boom.seeThrough ?? null
    );
    state.curDist = boomStep(
      state.curDist,
      Math.max(boom.minDist, Math.min(state.dist, free)),
      boom.recover,
      dt
    );
    const pos = this.cam.position;
    pos.set(
      focus.x + dir.x * state.curDist,
      focus.y + dir.y * state.curDist,
      focus.z + dir.z * state.curDist
    );
    policy.adjust?.(pos, state, subject);
    const lookOff = policy.lookOffset;
    this.cam.lookAt(
      focus.x + (lookOff?.x ?? 0),
      focus.y + (lookOff?.y ?? 0),
      focus.z + (lookOff?.z ?? 0)
    );
  }
}

/** The engine's collision World answers the camera's clearance query. */
export function worldCameraEnv(world: World): CameraEnv {
  const fromVec = new THREE.Vector3(),
    toVec = new THREE.Vector3();
  return {
    clearance: (from, to, radius, seeThrough) =>
      world.clearance(
        fromVec.set(from.x, from.y, from.z),
        toVec.set(to.x, to.y, to.z),
        radius,
        seeThrough ?? null
      ),
  };
}
