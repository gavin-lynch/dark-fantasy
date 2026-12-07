// The camera runner: owns a three.js camera and the orbit state, and drives
// them with whatever FramingPolicy the title hands it. A chase camera, a
// squad-command field camera and a cutscene rail differ only in the policy.
import type * as THREE from "three";
import type {
  CameraEnv,
  CameraState,
  FramingPolicy,
  Vec3,
} from "@df/engine/camera.ts";
import {
  applyYawPull,
  boomStep,
  followStep,
  orbitDir,
} from "@df/engine/camera.ts";
import { damp } from "@df/engine/motion.ts";
import { clamp } from "@df/engine/v3.ts";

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
      pitchUser: 0,
      manualT: 9,
      curDist: f.dist,
      target: { x: 0, y: 0, z: 0 },
    };
  }

  /** Cut: face the subject's heading and drop the followed point on it. */
  snap(subject: S) {
    const s = this.state;
    s.yaw = this.policy.snapYaw(subject);
    s.target.x = subject.pos.x;
    s.target.y = subject.pos.y + s.height;
    s.target.z = subject.pos.z;
    this.apply(subject);
  }

  update(dt: number, subject: S, input: I) {
    const s = this.state,
      p = this.policy;
    const o = p.orbit(input, dt);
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
      s.yaw = applyYawPull(s.yaw, pull, dt);
    }

    this.want.x = subject.pos.x;
    this.want.y = subject.pos.y + s.height;
    this.want.z = subject.pos.z;
    followStep(s.target, this.want, p.follow(s, subject), dt);
    this.apply(subject, dt);
  }

  private apply(subject: S, dt = 1) {
    const s = this.state,
      p = this.policy,
      d = orbitDir(s.yaw, s.pitch, this.dir),
      b = p.boom(s, subject);
    this.probe.x = s.target.x + d.x * s.dist;
    this.probe.y = s.target.y + d.y * s.dist;
    this.probe.z = s.target.z + d.z * s.dist;
    const free = this.env.clearance(
      s.target,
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
      s.target.x + d.x * s.curDist,
      s.target.y + d.y * s.curDist,
      s.target.z + d.z * s.curDist
    );
    p.adjust?.(pos, s, subject);
    const lo = p.lookOffset;
    this.cam.lookAt(
      s.target.x + (lo?.x ?? 0),
      s.target.y + (lo?.y ?? 0),
      s.target.z + (lo?.z ?? 0)
    );
  }
}
