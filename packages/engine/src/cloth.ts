// Cloth banners: a verlet cloth hanging from a crossbar between two posts, so
// you can walk straight through it. ~200 points tied by stretch, shear and bend
// links, stepped twice a frame. Gusty wind
// presses on each bit of cloth by how squarely it faces the wind, so it billows and ripples. The knight's body
// shoves it aside as you walk or roll through, and the sword's blade sweeps it with its own speed, so a slash
// makes it whip and swing. Lit on both faces (two meshes sharing the points, normals turned), so its folds catch
// the moonlight.

import * as THREE from "three";
import type { Physics } from "@df/sim/physics.ts";
import { RAPIER } from "@df/sim/rapier.ts";
import { mat } from "@df/render/material/material.ts";

const COLS = 11,
  ROWS = 18,
  SUB = 2,
  ITER = 6;
const _v3 = () => new THREE.Vector3();

const clothId = (i: number, j: number) => j * COLS + i;

// the stretch, shear and bend links that start at point (i, j)
function addLinksAt(
  add: (a: number, b: number, stiffness: number) => void,
  i: number,
  j: number
) {
  const id = clothId;
  if (i < COLS - 1) {
    add(id(i, j), id(i + 1, j), 1);
  }
  if (j < ROWS - 1) {
    add(id(i, j), id(i, j + 1), 1);
  }
  if (i < COLS - 1 && j < ROWS - 1) {
    add(id(i, j), id(i + 1, j + 1), 0.7);
    add(id(i + 1, j), id(i, j + 1), 0.7);
  }
  if (i < COLS - 2) {
    add(id(i, j), id(i + 2, j), 0.28);
  }
  if (j < ROWS - 2) {
    add(id(i, j), id(i, j + 2), 0.28);
  }
}

interface BladeSweep {
  B0: THREE.Vector3;
  B1: THREE.Vector3;
  V0: THREE.Vector3;
  V1: THREE.Vector3;
}

/** the sounds a banner makes: a flap at the given volume */
export interface BannerSfx {
  cloth: (volume: number) => void;
}

export interface BannerOptions {
  texture: THREE.Texture;
  pos: THREE.Vector3;
  yaw?: number;
  w?: number;
  h?: number;
  top?: number;
  sfx?: BannerSfx | null;
}

/** the knight's body as the cloth feels it: feet position, velocity, capsule radius and height */
export interface BannerBody {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  r: number;
  h: number;
}

export class Banner {
  restLengths: Float32Array;
  blade: [THREE.Vector3, THREE.Vector3] | null;
  brushT: number;
  backGeo: THREE.BufferGeometry;
  frontGeo: THREE.BufferGeometry;
  h: number;
  normal: THREE.Vector3;
  points: Float32Array;
  pin: Uint8Array;
  pos: THREE.Vector3;
  sfx: BannerSfx | null;
  tex: THREE.Texture;
  swungAt: number;
  top: number;
  w: number;
  x: Float32Array;

  // pos: the ground in the middle under the crossbar; yaw: which way the cloth faces; sfx for the sounds
  constructor(
    scene: THREE.Scene,
    phys: Physics,
    {
      pos,
      yaw = 0,
      w: width = 1.7,
      h: height = 3.05,
      top = 3.85,
      sfx = null,
      texture,
    }: BannerOptions
  ) {
    this.sfx = sfx;
    this.tex = texture; // the banner's picture, painted by the game
    this.pos = pos.clone();
    this.top = top;
    this.w = width;
    this.h = height;
    const along = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)); // along the crossbar
    this.normal = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)); // the way the cloth faces
    const count = COLS * ROWS;
    this.x = new Float32Array(count * 3);
    this.points = new Float32Array(count * 3);
    this.pin = new Uint8Array(count);
    this.initPoints(along);
    this.restLengths = new Float32Array(this.buildLinks());
    ({ frontGeo: this.frontGeo, backGeo: this.backGeo } =
      this.buildMesh(scene));
    this.buildFrame(scene, phys, along, yaw);
    this.blade = null;
    this.swungAt = -9;
    this.brushT = 0;
  }

  initPoints(along: THREE.Vector3) {
    const { pos, top, w: width, h: height } = this;
    for (let j = 0; j < ROWS; j += 1) {
      for (let i = 0; i < COLS; i += 1) {
        const offset = clothId(i, j) * 3,
          across = i / (COLS - 1) - 0.5,
          down = j / (ROWS - 1);
        const X = pos.x + along.x * across * width,
          Y = pos.y + top - down * height,
          Z = pos.z + along.z * across * width;
        this.x.set([X, Y, Z], offset);
        this.points.set([X, Y, Z], offset);
        if (j === 0) {
          this.pin[clothId(i, j)] = 1;
        }
      }
    }
  }

  // links: [a, b, rest, stiffness]
  buildLinks() {
    const links: number[] = [];
    const add = (a: number, b: number, stiffness: number) => {
      const offA = a * 3,
        offB = b * 3;
      links.push(
        a,
        b,
        Math.hypot(
          this.x[offA] - this.x[offB],
          this.x[offA + 1] - this.x[offB + 1],
          this.x[offA + 2] - this.x[offB + 2]
        ),
        stiffness
      );
    };
    for (let j = 0; j < ROWS; j += 1) {
      for (let i = 0; i < COLS; i += 1) {
        addLinksAt(add, i, j);
      }
    }
    return links;
  }

  // the mesh: front and back share the points; the back's triangles turn the other way with flipped normals
  buildMesh(scene: THREE.Object3D) {
    const count = COLS * ROWS;
    const pos3 = new THREE.BufferAttribute(this.x, 3),
      uv: number[] = [],
      front: number[] = [],
      back: number[] = [];
    for (let j = 0; j < ROWS; j += 1) {
      for (let i = 0; i < COLS; i += 1) {
        uv.push(i / (COLS - 1), 1 - j / (ROWS - 1));
      }
    }
    for (let j = 0; j < ROWS - 1; j += 1) {
      for (let i = 0; i < COLS - 1; i += 1) {
        const a = clothId(i, j),
          b = clothId(i + 1, j),
          c = clothId(i + 1, j + 1),
          d = clothId(i, j + 1);
        front.push(a, d, c, a, c, b);
        back.push(a, b, c, a, c, d);
      }
    }
    const makeGeo = (idx: number[]) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", pos3);
      geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      geo.setAttribute(
        "normal",
        new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3)
      );
      geo.setIndex(idx);
      return geo;
    };
    const frontGeo = makeGeo(front);
    const backGeo = makeGeo(back);
    const material = mat({
      map: this.tex,
      mode: "lit",
      amb: 0.5,
      alphaTest: 0.5,
    });
    for (const g of [frontGeo, backGeo]) {
      const mesh = new THREE.Mesh(g, material);
      mesh.frustumCulled = false;
      scene.add(mesh);
    }
    return { frontGeo, backGeo };
  }

  // the frame: two dark posts, a crossbar with gold finials, little gold caps
  buildFrame(
    scene: THREE.Object3D,
    phys: Pick<Physics, "staticCol">,
    along: THREE.Vector3,
    yaw: number
  ) {
    const { pos, top, w: width } = this;
    const wood = mat({ color: "#4a3424", amb: 0.45 }),
      gold = mat({ color: "#e0b040", amb: 0.6 });
    const half = width / 2 + 0.28;
    for (const side of [-1, 1]) {
      const px = pos.x + along.x * side * half,
        pz = pos.z + along.z * side * half;
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.07, 0.09, top + 0.25, 6),
        wood
      );
      post.position.set(px, pos.y + (top + 0.25) / 2, pz);
      scene.add(post);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.32, 6), gold);
      cap.position.set(px, pos.y + top + 0.42, pz);
      scene.add(cap);
      phys.staticCol(
        RAPIER.ColliderDesc.cylinder((top + 0.25) / 2, 0.11).setTranslation(
          px,
          pos.y + (top + 0.25) / 2,
          pz
        )
      );
    }
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(half * 2 + 0.2, 0.08, 0.08),
      wood
    );
    bar.position.set(pos.x, pos.y + top + 0.04, pos.z);
    bar.rotation.y = yaw;
    scene.add(bar);
  }

  // body: { pos (feet), vel, r, h }; blade: [base, tip] this frame while the sword is swinging, or null
  update(
    dt: number,
    time: number,
    body: BannerBody,
    blade: [THREE.Vector3, THREE.Vector3] | null,
    wind: THREE.Vector3
  ) {
    const far = Math.hypot(body.pos.x - this.pos.x, body.pos.z - this.pos.z);
    if (far > 70) {
      return;
    }
    const step = dt / SUB;
    // the blade's sweep since last frame, as a velocity at its base and its tip
    let sweep: BladeSweep | null = null;
    if (blade && this.blade) {
      sweep = {
        B0: blade[0],
        B1: blade[1],
        V0: blade[0].clone().sub(this.blade[0]).divideScalar(dt),
        V1: blade[1].clone().sub(this.blade[1]).divideScalar(dt),
      };
    }
    this.blade = blade ? [blade[0].clone(), blade[1].clone()] : null;
    const nrm = this.normals();
    let struck = 0,
      brushed = 0;
    for (let s = 0; s < SUB; s += 1) {
      this.moveFree(step, time, nrm, wind);
      this.solveLinks();
      if (far < 3) {
        brushed += this.collideBody(body, step);
      }
      if (sweep) {
        struck += this.collideBlade(sweep, step);
      }
    }
    if (struck > 6 && time - this.swungAt > 0.3) {
      this.swungAt = time;
      this.sfx?.cloth(1);
    }
    this.brushT -= dt;
    if (brushed > 20 && this.brushT < 0) {
      this.brushT = 0.7;
      this.sfx?.cloth(0.4);
    }
    this.normals();
    this.frontGeo.attributes.position.needsUpdate = true;
  }

  // gravity, the wind's push on the cloth (by how squarely it meets it), damping
  moveFree(
    step: number,
    time: number,
    nrm: ArrayLike<number>,
    wind: { x: number; z: number }
  ) {
    const cur = this.x,
      prev = this.points;
    for (let n = 0; n < COLS * ROWS; n += 1) {
      if (this.pin[n]) {
        continue;
      }
      const offset = n * 3,
        vx = (cur[offset] - prev[offset]) * 0.988,
        vy = (cur[offset + 1] - prev[offset + 1]) * 0.988,
        vz = (cur[offset + 2] - prev[offset + 2]) * 0.988;
      const relX = wind.x - vx / step,
        relY = -vy / step,
        relZ = wind.z - vz / step,
        nx = nrm[offset],
        ny = nrm[offset + 1],
        nz = nrm[offset + 2];
      // the wind's push, plus a ripple that travels down the cloth (the eddies off its own edges)
      const col = n % COLS,
        row = Math.trunc(n / COLS),
        rip =
          Math.sin(time * 5.3 - row * 0.55 + col * 0.35) * 0.9 +
          Math.sin(time * 8.7 - row * 0.9 - col * 0.6) * 0.45;
      const press =
        (nx * relX + ny * relY + nz * relZ) * 1.05 +
        rip * (0.4 + 0.12 * Math.hypot(wind.x, wind.z)) * (row / ROWS);
      const ax = nx * press + relX * 0.05,
        ay = -9.8 + ny * press,
        az = nz * press + relZ * 0.05;
      prev[offset] = cur[offset];
      prev[offset + 1] = cur[offset + 1];
      prev[offset + 2] = cur[offset + 2];
      cur[offset] += vx + ax * step * step;
      cur[offset + 1] += vy + ay * step * step;
      cur[offset + 2] += vz + az * step * step;
    }
  }

  // the links
  solveLinks() {
    const { restLengths: links } = this;
    for (let pass = 0; pass < ITER; pass += 1) {
      for (let at = 0; at < links.length; at += 4) {
        this.solveLink(links[at], links[at + 1], links[at + 2], links[at + 3]);
      }
    }
  }

  solveLink(ia: number, ib: number, rest: number, stiffness: number) {
    const cur = this.x;
    const offA = ia * 3,
      offB = ib * 3;
    const dx = cur[offB] - cur[offA],
      dy = cur[offB + 1] - cur[offA + 1],
      dz = cur[offB + 2] - cur[offA + 2],
      dist = Math.hypot(dx, dy, dz) || 1e-6;
    const pull = ((dist - rest) / dist) * stiffness,
      pinA = this.pin[ia],
      pinB = this.pin[ib];
    if (pinA && pinB) {
      return;
    }
    let weightA = 0.5,
      weightB = 0.5;
    if (pinA) {
      weightA = 0;
      weightB = 1;
    } else if (pinB) {
      weightA = 1;
      weightB = 0;
    }
    cur[offA] += dx * pull * weightA;
    cur[offA + 1] += dy * pull * weightA;
    cur[offA + 2] += dz * pull * weightA;
    cur[offB] -= dx * pull * weightB;
    cur[offB + 1] -= dy * pull * weightB;
    cur[offB + 2] -= dz * pull * weightB;
  }

  // the knight's body: a capsule the cloth slides round, dragged along a little by his speed
  collideBody(body: BannerBody, step: number) {
    const cur = this.x,
      prev = this.points;
    const cx = body.pos.x,
      cz = body.pos.z,
      yLow = body.pos.y + 0.25,
      yHigh = body.pos.y + body.h,
      radius = body.r;
    let brushed = 0;
    for (let n = 0; n < COLS * ROWS; n += 1) {
      if (this.pin[n]) {
        continue;
      }
      const offset = n * 3,
        axisY = Math.max(yLow, Math.min(yHigh, cur[offset + 1])),
        dx = cur[offset] - cx,
        dy = cur[offset + 1] - axisY,
        dz = cur[offset + 2] - cz,
        dist = Math.hypot(dx, dy, dz);
      if (dist < radius && dist > 1e-5) {
        const push = (radius - dist) / dist;
        cur[offset] += dx * push;
        cur[offset + 1] += dy * push * 0.3;
        cur[offset + 2] += dz * push;
        prev[offset] -= body.vel.x * step * 0.35;
        prev[offset + 2] -= body.vel.z * step * 0.35;
        brushed += 1;
      }
    }
    return brushed;
  }

  // the blade: points near it are swept along at its speed
  collideBlade(
    { B0: base, B1: tip, V0: baseVel, V1: tipVel }: BladeSweep,
    step: number
  ) {
    const cur = this.x,
      prev = this.points;
    let struck = 0;
    for (let n = 0; n < COLS * ROWS; n += 1) {
      if (this.pin[n]) {
        continue;
      }
      const offset = n * 3,
        ex = tip.x - base.x,
        ey = tip.y - base.y,
        ez = tip.z - base.z,
        lenSq = ex * ex + ey * ey + ez * ez;
      const along = Math.max(
        0,
        Math.min(
          1,
          ((cur[offset] - base.x) * ex +
            (cur[offset + 1] - base.y) * ey +
            (cur[offset + 2] - base.z) * ez) /
            lenSq
        )
      );
      const qx = base.x + ex * along,
        qy = base.y + ey * along,
        qz = base.z + ez * along,
        dist = Math.hypot(
          cur[offset] - qx,
          cur[offset + 1] - qy,
          cur[offset + 2] - qz
        );
      if (dist < 0.26) {
        const vx = baseVel.x + (tipVel.x - baseVel.x) * along,
          vy = baseVel.y + (tipVel.y - baseVel.y) * along,
          vz = baseVel.z + (tipVel.z - baseVel.z) * along,
          speedScale = Math.min(1, 9 / (Math.hypot(vx, vy, vz) || 1));
        prev[offset] = cur[offset] - vx * speedScale * step * 0.75;
        prev[offset + 1] = cur[offset + 1] - vy * speedScale * step * 0.75;
        prev[offset + 2] = cur[offset + 2] - vz * speedScale * step * 0.75;
        struck += 1;
      }
    }
    return struck;
  }
  normals() {
    const cur = this.x,
      frontNormals = this.frontGeo.attributes.normal.array,
      backNormals = this.backGeo.attributes.normal.array,
      id = (i: number, j: number) => j * COLS + i;
    for (let j = 0; j < ROWS; j += 1) {
      for (let i = 0; i < COLS; i += 1) {
        const left = id(Math.max(0, i - 1), j) * 3,
          right = id(Math.min(COLS - 1, i + 1), j) * 3,
          above = id(i, Math.max(0, j - 1)) * 3,
          below = id(i, Math.min(ROWS - 1, j + 1)) * 3;
        const ux = cur[right] - cur[left],
          uy = cur[right + 1] - cur[left + 1],
          uz = cur[right + 2] - cur[left + 2],
          vx = cur[below] - cur[above],
          vy = cur[below + 1] - cur[above + 1],
          vz = cur[below + 2] - cur[above + 2];
        let nx = uy * vz - uz * vy,
          ny = uz * vx - ux * vz,
          nz = ux * vy - uy * vx;
        const len = Math.hypot(nx, ny, nz) || 1;
        nx /= len;
        ny /= len;
        nz /= len;
        const offset = id(i, j) * 3;
        frontNormals[offset] = -nx;
        frontNormals[offset + 1] = -ny;
        frontNormals[offset + 2] = -nz;
        backNormals[offset] = nx;
        backNormals[offset + 1] = ny;
        backNormals[offset + 2] = nz;
      }
    }
    this.frontGeo.attributes.normal.needsUpdate = true;
    this.backGeo.attributes.normal.needsUpdate = true;
    return frontNormals;
  }
}
