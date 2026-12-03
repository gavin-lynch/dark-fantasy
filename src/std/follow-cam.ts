// Follow camera for the knight: outdoor trail, swim/dive framing, indoor room blend.
import * as THREE from "three";
import { waveY } from "../engine/physics.ts";
import type { World } from "../engine/world.ts";

const damp = (k, dt) => 1 - Math.exp(-k * dt);
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// The camera. Outdoors it trails behind and swings round as you run; in the water it sits lower and further
// back; under water it drops level with you. Indoors (a room weight from 0 to 1, so it blends as you walk in
// through the door) it rises to look down into the room from its best side, narrows its field of view and
// ignores that house's walls (they fade away instead of shoving the camera in). Every setting eases on a
// spring, so changes of framing glide rather than cut.
export class FollowCam {
  cam: THREE.PerspectiveCamera;
  curDist: number;
  dist: number;
  fov: number;
  height: number;
  manualT: number;
  pitch: number;
  pitchUser: number;
  room: { yaw?: number; hi?: number } | null;
  roomW: number;
  target: THREE.Vector3;
  time: number;
  w: World;
  yaw: number;

  constructor(camera, world) {
    this.cam = camera;
    this.w = world;
    this.yaw = 0;
    this.pitch = 0.24;
    this.dist = 4.8;
    this.curDist = 4.8;
    this.height = 1.3;
    this.fov = 56;
    this.target = new THREE.Vector3();
    this.manualT = 9;
    this.room = null;
    this.roomW = 0;
    this.pitchUser = 0;
    this.time = 0;
  }
  snap(player) {
    this.yaw = player.facing + Math.PI;
    this.target.copy(player.pos).add(new THREE.Vector3(0, this.height, 0));
    this.apply();
  }
  update(dt, player, inp) {
    this.time = player.t;
    if (
      Math.abs(inp.camX) +
        Math.abs(inp.camY) +
        Math.abs(inp.mouseX) +
        Math.abs(inp.mouseY) >
      0.01
    ) {
      this.manualT = 0;
    } else {
      this.manualT += dt;
    }
    this.yaw -= inp.camX * 2.4 * dt + inp.mouseX * 0.0042;
    this.pitchUser = clamp(
      this.pitchUser + inp.camY * 1.4 * dt + inp.mouseY * 0.003,
      -0.5,
      0.9
    );
    // the framing we want right now
    const w = this.roomW;
    let pitch = 0.24 + (0.84 - 0.24) * w,
      dist = 4.8 + (5.6 - 4.8) * w,
      height = 1.3 - 0.15 * w,
      fov = 56 - 8 * w;
    if (player.swim) {
      pitch = 0.32;
      dist = 5.2;
      height = 1.0;
    }
    if (player.dive) {
      pitch = 0.12;
      dist = 4.4;
      height = 1.3;
    }
    const k = damp(3.2, dt);
    this.pitch +=
      (clamp(pitch + this.pitchUser * (1 - w * 0.6), -0.15, 1.3) - this.pitch) *
      k;
    this.dist += (dist - this.dist) * k;
    this.height += (height - this.height) * k;
    if (Math.abs(fov - this.fov) > 0.01) {
      this.fov += (fov - this.fov) * k;
      this.cam.fov = this.fov;
      this.cam.updateProjectionMatrix();
    }
    // yaw: indoors, drift toward the room's best viewing side; outdoors, swing in behind when running
    const hs = Math.hypot(player.vel.x, player.vel.z);
    if (w > 0.05 && this.room && this.manualT > 0.6) {
      const d = wrapA(this.room.yaw - this.yaw);
      this.yaw += d * damp(2.2, dt) * w;
    } else if (this.manualT > 1.0 && hs > 0.5 && player.dashT < 0) {
      const behind = player.facing + Math.PI,
        d = wrapA(behind - this.yaw);
      this.yaw +=
        d *
        damp(player.swim ? 0.8 : 1.1, dt) *
        Math.min(1, Math.abs(Math.sin(d)) + 0.25) *
        (Math.cos(d) < -0.5 ? 0.25 : 1);
    }
    // follow: tight sideways, loose vertically in the air (so jumps don't shake the view)
    const want = player.pos.clone().add(new THREE.Vector3(0, this.height, 0));
    this.target.x += (want.x - this.target.x) * damp(10, dt);
    this.target.z += (want.z - this.target.z) * damp(10, dt);
    this.target.y +=
      (want.y - this.target.y) *
      damp(player.grounded || player.swim ? 7 : 2.2, dt);
    if (want.y < this.target.y - 2.5) {
      this.target.y = want.y + 2.5;
    }
    this.apply(dt);
  }
  apply(dt = 1) {
    const dir = new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      Math.cos(this.yaw) * Math.cos(this.pitch)
    );
    const free = this.w.clearance(
      this.target,
      this.target.clone().addScaledVector(dir, this.dist),
      0.3,
      this.roomW > 0.3 ? this.room?.hi : null
    );
    const d = Math.max(1.5, Math.min(this.dist, free));
    this.curDist =
      d < this.curDist ? d : this.curDist + (d - this.curDist) * damp(2.5, dt);
    this.cam.position.copy(this.target).addScaledVector(dir, this.curDist);
    // never sit right on the water surface (it would cut the picture in two)
    const s = waveY(
      this.cam.position.x,
      this.cam.position.z,
      this.time,
      this.w.waterY
    );
    if (Math.abs(this.cam.position.y - s) < 0.2) {
      this.cam.position.y = s + (this.cam.position.y >= s ? 0.2 : -0.2);
    }
    this.cam.lookAt(this.target.x, this.target.y + 0.1, this.target.z);
  }
}
