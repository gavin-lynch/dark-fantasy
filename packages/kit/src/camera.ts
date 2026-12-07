// The camera runner: owns a three.js camera and the orbit state, and drives
// them with whatever FramingPolicy the title hands it. A chase camera, a
// squad-command field camera and a cutscene rail differ only in the policy.
import * as THREE from "three";
import type {
  CameraEnv,
  CameraState,
  FramingPolicy,
  Vec3,
} from "@df/engine/camera.ts";
import {
  applyYawPull,
  boomStep,
  focusOf,
  followStep,
  orbitDir,
} from "@df/engine/camera.ts";
import { damp } from "@df/engine/motion.ts";
import { clamp } from "@df/engine/v3.ts";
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
    const f = policy.initial;
    this.state = {
      ...f,
      yaw: 0,
      yawVel: 0,
      pitchUser: 0,
      manualT: 9,
      curDist: f.dist,
      target: { x: 0, y: 0, z: 0 },
      focus: { x: 0, y: 0, z: 0 },
    };
  }

  /** Cut: face the subject's heading and drop the followed point on it. */
  snap(subject: S) {
    const s = this.state;
    s.yaw = this.policy.snapYaw(subject);
    s.yawVel = 0;
    s.target.x = subject.pos.x;
    s.target.y = subject.pos.y + s.height;
    s.target.z = subject.pos.z;
    focusOf(s.target, undefined, s.focus);
    this.apply(subject);
  }

  update(dt: number, subject: S, input: I) {
    const s = this.state,
      p = this.policy;
    const o = p.orbit(input, dt, s, subject);
    s.manualT = o.active ? 0 : s.manualT + dt;
    s.yaw -= o.yaw;
    s.pitchUser = clamp(
      s.pitchUser + o.pitch,
      p.pitchUserRange[0],
      p.pitchUserRange[1]
    );

    const f = p.framing(s, subject);
    const k = damp(p.ease, dt);
    s.pitch += (f.pitch - s.pitch) * k;
    s.dist += (f.dist - s.dist) * k;
    s.height += (f.height - s.height) * k;
    if (Math.abs(f.fov - s.fov) > 0.01) {
      s.fov += (f.fov - s.fov) * k;
      this.cam.fov = s.fov;
      this.cam.updateProjectionMatrix();
    }

    const pull = p.yawPull(s, subject);
    if (pull) {
      applyYawPull(s, pull, dt);
    }

    this.want.x = subject.pos.x;
    this.want.y = subject.pos.y + s.height;
    this.want.z = subject.pos.z;
    const follow = p.follow(s, subject);
    followStep(s.target, this.want, follow, dt);
    focusOf(s.target, follow.lead, s.focus);
    this.apply(subject, dt);
  }

  private apply(subject: S, dt = 1) {
    const s = this.state,
      p = this.policy,
      c = s.focus,
      d = orbitDir(s.yaw, s.pitch, this.dir),
      b = p.boom(s, subject);
    this.probe.x = c.x + d.x * s.dist;
    this.probe.y = c.y + d.y * s.dist;
    this.probe.z = c.z + d.z * s.dist;
    const free = this.env.clearance(
      c,
      this.probe,
      b.radius,
      b.seeThrough ?? null
    );
    s.curDist = boomStep(
      s.curDist,
      Math.max(b.minDist, Math.min(s.dist, free)),
      b.recover,
      dt
    );
    const pos = this.cam.position;
    pos.set(
      c.x + d.x * s.curDist,
      c.y + d.y * s.curDist,
      c.z + d.z * s.curDist
    );
    p.adjust?.(pos, s, subject);
    const lo = p.lookOffset;
    this.cam.lookAt(c.x + (lo?.x ?? 0), c.y + (lo?.y ?? 0), c.z + (lo?.z ?? 0));
  }
}

/** The engine's collision World answers the camera's clearance query. */
export function worldCameraEnv(world: World): CameraEnv {
  const a = new THREE.Vector3(),
    b = new THREE.Vector3();
  return {
    clearance: (from, to, radius, seeThrough) =>
      world.clearance(
        a.set(from.x, from.y, from.z),
        b.set(to.x, to.y, to.z),
        radius,
        seeThrough ?? null
      ),
  };
}
