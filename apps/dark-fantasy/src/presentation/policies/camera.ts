// Hollowmere's camera rules. Outdoors it trails behind and swings round as you
// run; in the water it sits lower and further back; under water it drops level
// with you. Indoors (a room weight from 0 to 1, so it blends as you walk in
// through the door) it rises to look down into the room from its best side,
// narrows its field of view and ignores that house's walls (they fade away
// instead of shoving the camera in). The runner eases every setting on a
// spring, so changes of framing glide rather than cut.
import type * as THREE from "three";
import type {
  Boom,
  CameraState,
  Follow,
  Framing,
  FramingPolicy,
  YawPull,
} from "@df/core/camera/framing.ts";
import type { Vec3 } from "@df/core/math/vec3.ts";
import { wrapA } from "@df/core/math/scalar.ts";
import { waveY } from "@df/sim/water.ts";
import { clamp } from "@df/core/math/scalar.ts";
import type { World } from "@df/sim/world.ts";
import { CameraRunner, worldCameraEnv } from "@df/runtime/camera/camera.ts";
import type { RoomFocus } from "@df/runtime/rooms/rooms.ts";

/** The slice of the knight the camera reads. */
export interface ChaseSubject {
  pos: Vec3;
  vel: Vec3;
  facing: number;
  grounded: boolean;
  swim: boolean;
  dive: boolean;
  dashT: number;
  t: number;
}

export interface ChaseInput {
  camX: number;
  camY: number;
  mouseX: number;
  mouseY: number;
}

const chaseOrbit = (inp: ChaseInput, dt: number) => ({
  active:
    Math.abs(inp.camX) +
      Math.abs(inp.camY) +
      Math.abs(inp.mouseX) +
      Math.abs(inp.mouseY) >
    0.01,
  yaw: inp.camX * 2.4 * dt + inp.mouseX * 0.0042,
  pitch: inp.camY * 1.4 * dt + inp.mouseY * 0.003,
});

const behind = (subject: ChaseSubject) => subject.facing + Math.PI;

// tight sideways, loose vertically in the air (so jumps don't shake the view)
const chaseFollow = (
  _s: Readonly<CameraState>,
  subject: ChaseSubject
): Follow => ({
  xz: 10,
  y: subject.grounded || subject.swim ? 7 : 2.2,
  maxDrop: 2.5,
});

export class HollowmereFraming
  implements FramingPolicy<ChaseSubject, ChaseInput>, RoomFocus
{
  readonly initial: Framing = { pitch: 0.24, dist: 4.8, height: 1.3, fov: 56 };
  readonly ease = 3.2;
  readonly pitchUserRange: [number, number] = [-0.5, 0.9];
  readonly lookOffset: Vec3 = { x: 0, y: 0.1, z: 0 };
  room: { yaw?: number; hi?: number } | null = null;
  roomW = 0;
  private readonly waterY: () => number;

  constructor(waterY: () => number) {
    this.waterY = waterY;
  }

  readonly orbit = chaseOrbit;
  readonly snapYaw = behind;
  readonly follow = chaseFollow;

  framing(state: Readonly<CameraState>, subject: ChaseSubject): Framing {
    const { roomW } = this;
    let pitch = 0.24 + (0.84 - 0.24) * roomW,
      dist = 4.8 + (5.6 - 4.8) * roomW,
      height = 1.3 - 0.15 * roomW;
    if (subject.swim) {
      pitch = 0.32;
      dist = 5.2;
      height = 1.0;
    }
    if (subject.dive) {
      pitch = 0.12;
      dist = 4.4;
      height = 1.3;
    }
    return {
      pitch: clamp(pitch + state.pitchUser * (1 - roomW * 0.6), -0.15, 1.3),
      dist,
      height,
      fov: 56 - 8 * roomW,
    };
  }

  // indoors, drift toward the room's best viewing side; outdoors, swing in behind when running
  yawPull(state: Readonly<CameraState>, subject: ChaseSubject): YawPull | null {
    const { roomW } = this;
    if (roomW > 0.05 && this.room && state.manualT > 0.6) {
      return { toward: this.room.yaw ?? state.yaw, rate: 2.2, gain: roomW };
    }
    if (
      state.manualT > 1.0 &&
      Math.hypot(subject.vel.x, subject.vel.z) > 0.5 &&
      subject.dashT < 0
    ) {
      const toward = subject.facing + Math.PI,
        offAngle = wrapA(toward - state.yaw);
      return {
        toward,
        rate: subject.swim ? 0.8 : 1.1,
        gain:
          Math.min(1, Math.abs(Math.sin(offAngle)) + 0.25) *
          (Math.cos(offAngle) < -0.5 ? 0.25 : 1),
      };
    }
    return null;
  }

  boom(): Boom {
    return {
      radius: 0.3,
      seeThrough: this.roomW > 0.3 ? this.room?.hi : null,
      minDist: 1.5,
      recover: 2.5,
    };
  }

  // never sit right on the water surface (it would cut the picture in two)
  adjust(pos: Vec3, _s: Readonly<CameraState>, subject: ChaseSubject) {
    const surfaceY = waveY(pos.x, pos.z, subject.t, this.waterY());
    if (Math.abs(pos.y - surfaceY) < 0.2) {
      pos.y = surfaceY + (pos.y >= surfaceY ? 0.2 : -0.2);
    }
  }
}

export type FollowCam = CameraRunner<
  ChaseSubject,
  ChaseInput,
  HollowmereFraming
>;

export function createFollowCam(
  camera: THREE.PerspectiveCamera,
  world: World
): FollowCam {
  return new CameraRunner(
    camera,
    worldCameraEnv(world),
    new HollowmereFraming(() => world.waterY)
  );
}
