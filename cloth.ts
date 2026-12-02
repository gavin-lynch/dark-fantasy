// Cloth banners: Hollowmere's gonfalon (crimson and gold, a silver bell under a crescent moon, a swallowtail hem
// with gold tassels) hanging from a crossbar between two posts, so you can walk straight through it.
// It's a verlet cloth: ~200 points tied by stretch, shear and bend links, stepped twice a frame. Gusty wind
// presses on each bit of cloth by how squarely it faces the wind, so it billows and ripples. The knight's body
// shoves it aside as you walk or roll through, and the sword's blade sweeps it with its own speed, so a slash
// makes it whip and swing. Lit on both faces (two meshes sharing the points, normals turned), so its folds catch
// the moonlight.
import * as THREE from "three";
import { mat, canvasTex, ps1Texture, rng } from "./ps1.ts";
import { RAPIER } from "./physics.ts";

const NX = 11,
  NY = 18,
  SUB = 2,
  ITER = 6;
const _v3 = () => new THREE.Vector3();

type Painter = (x: number, y: number, w: number, h: number, c: string) => void;

function paintBannerCloth(P: Painter, r: () => number) {
  P(0, 0, 64, 128, "#a8202e");
  for (let x = 0; x < 64; x += 6) {
    P(x, 0, 2, 128, "#94182a"); // the weave's folds
  }
  for (let i = 0; i < 60; i += 1) {
    P(r() * 64, r() * 128, 1, 3 + r() * 6, "#b82a38");
  }
  P(0, 0, 64, 9, "#6a1220");
  P(0, 9, 64, 1, "#e0b040"); // the sleeve the crossbar runs through
  for (const x of [0, 60]) {
    P(x, 10, 4, 118, "#e0b040");
    P(x + (x ? 0 : 3), 10, 1, 118, "#8a6018");
  } // gold border down the sides
  P(4, 13, 56, 1, "#8a6018");
}

function paintBannerMoon(P: Painter) {
  for (let y = -9; y <= 9; y += 1) {
    for (let x = -9; x <= 9; x += 1) {
      const a = x * x + y * y <= 81,
        b = (x - 4) ** 2 + (y + 2) ** 2 <= 64;
      if (a && !b) {
        P(26 + x, 30 + y, 1, 1, y < -3 ? "#ffffff" : "#e8ecf8");
      }
    }
  }
}

function bellHalfWidth(y: number) {
  return Math.round(
    y < 6 ? 5 + y * 0.9 : 10 + (y - 6) * 0.55 + (y > 24 ? (y - 24) * 1.2 : 0)
  );
}

function bellColour(x: number, y: number, w: number) {
  if (y > 26) {
    return "#e0b040";
  }
  if (y < 3) {
    return "#ffffff";
  }
  if (x < -w * 0.4) {
    return "#f4f6ff";
  }
  if (x > w * 0.45) {
    return "#9aa0b8";
  }
  return "#d4d8e8";
}

function paintBannerBell(P: Painter) {
  // the bell: silver, a gold rim, a dark mouth, the clapper, a crack
  for (let y = 0; y < 30; y += 1) {
    const w = bellHalfWidth(y);
    for (let x = -w; x < w; x += 1) {
      P(32 + x, 46 + y, 1, 1, bellColour(x, y, w));
    }
  }
  P(27, 44, 10, 3, "#c8a040");
  P(30, 41, 4, 3, "#c8a040");
  P(24, 76, 16, 2, "#3a1018");
  P(30, 76, 4, 6, "#9aa0b8");
  P(29, 80, 6, 3, "#d4d8e8");
  for (let i = 0; i < 9; i += 1) {
    P(35 - i * 0.5, 52 + i * 2, 1, 2, "#5a5a70");
  }
}

function paintBannerTrim(g: CanvasRenderingContext2D, P: Painter) {
  // a gold band and stars under the bell
  P(6, 90, 52, 2, "#e0b040");
  for (const x of [14, 32, 50]) {
    P(x - 1, 96, 3, 3, "#e0b040");
    P(x, 95, 1, 5, "#ffe090");
    P(x - 2, 97, 5, 1, "#ffe090");
  }
  // the swallowtail: a V cut up from the hem, gold edging along it, tassels at the two tails
  for (let y = 104; y < 128; y += 1) {
    const half = ((y - 104) / 24) * 18;
    g.clearRect(32 - half, y, half * 2, 1);
    P(32 - half - 2, y, 2, 1, "#e0b040");
    P(32 + half, y, 2, 1, "#e0b040");
  }
  for (const x of [3, 58]) {
    P(x, 120, 3, 8, "#e0b040");
    P(x + 1, 120, 1, 8, "#ffe090");
  }
}

// the banner's picture: 64 x 128, colour 0 (see-through) cuts the swallowtail
function bannerTexture() {
  return canvasTex(
    64,
    128,
    (g) => {
      const r = rng(1212),
        P: Painter = (x, y, w, h, c) => {
          g.fillStyle = c;
          g.fillRect(
            Math.round(x),
            Math.round(y),
            Math.max(1, Math.round(w)),
            Math.max(1, Math.round(h))
          );
        };
      paintBannerCloth(P, r);
      paintBannerMoon(P);
      paintBannerBell(P);
      paintBannerTrim(g, P);
      ps1Texture(g, 64, 128, { colors: 16, mottle: 0.04, seed: 9, dither: 8 });
    },
    { repeat: false }
  );
}
const clothId = (i: number, j: number) => j * NX + i;

// the stretch, shear and bend links that start at point (i, j)
function addLinksAt(
  add: (a: number, b: number, k: number) => void,
  i: number,
  j: number
) {
  const id = clothId;
  if (i < NX - 1) {
    add(id(i, j), id(i + 1, j), 1);
  }
  if (j < NY - 1) {
    add(id(i, j), id(i, j + 1), 1);
  }
  if (i < NX - 1 && j < NY - 1) {
    add(id(i, j), id(i + 1, j + 1), 0.7);
    add(id(i + 1, j), id(i, j + 1), 0.7);
  }
  if (i < NX - 2) {
    add(id(i, j), id(i + 2, j), 0.28);
  }
  if (j < NY - 2) {
    add(id(i, j), id(i, j + 2), 0.28);
  }
}

interface BladeSweep {
  B0: THREE.Vector3;
  B1: THREE.Vector3;
  V0: THREE.Vector3;
  V1: THREE.Vector3;
}

let TEX: THREE.Texture | null = null;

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
  sfx: { cloth?: (k: number) => void } | null;
  swungAt: number;
  top: number;
  w: number;
  x: Float32Array;

  // pos: the ground in the middle under the crossbar; yaw: which way the cloth faces; sfx for the sounds
  constructor(
    scene,
    phys,
    { pos, yaw = 0, w = 1.7, h = 3.05, top = 3.85, sfx = null }
  ) {
    this.sfx = sfx;
    this.pos = pos.clone();
    this.top = top;
    this.w = w;
    this.h = h;
    const ax = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)); // along the crossbar
    this.normal = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)); // the way the cloth faces
    const N = NX * NY;
    this.x = new Float32Array(N * 3);
    this.points = new Float32Array(N * 3);
    this.pin = new Uint8Array(N);
    this.initPoints(ax);
    this.restLengths = new Float32Array(this.buildLinks());
    this.buildMesh(scene);
    this.buildFrame(scene, phys, ax, yaw);
    this.blade = null;
    this.swungAt = -9;
    this.brushT = 0;
  }

  initPoints(ax: THREE.Vector3) {
    const { pos, top, w, h } = this;
    for (let j = 0; j < NY; j += 1) {
      for (let i = 0; i < NX; i += 1) {
        const k = clothId(i, j) * 3,
          s = i / (NX - 1) - 0.5,
          d = j / (NY - 1);
        const X = pos.x + ax.x * s * w,
          Y = pos.y + top - d * h,
          Z = pos.z + ax.z * s * w;
        this.x.set([X, Y, Z], k);
        this.points.set([X, Y, Z], k);
        if (j === 0) {
          this.pin[clothId(i, j)] = 1;
        }
      }
    }
  }

  // links: [a, b, rest, stiffness]
  buildLinks() {
    const L: number[] = [];
    const add = (a, b, k) => {
      const A = a * 3,
        B = b * 3;
      L.push(
        a,
        b,
        Math.hypot(
          this.x[A] - this.x[B],
          this.x[A + 1] - this.x[B + 1],
          this.x[A + 2] - this.x[B + 2]
        ),
        k
      );
    };
    for (let j = 0; j < NY; j += 1) {
      for (let i = 0; i < NX; i += 1) {
        addLinksAt(add, i, j);
      }
    }
    return L;
  }

  // the mesh: front and back share the points; the back's triangles turn the other way with flipped normals
  buildMesh(scene) {
    const N = NX * NY;
    TEX ??= bannerTexture();
    const pos3 = new THREE.BufferAttribute(this.x, 3),
      uv: number[] = [],
      front: number[] = [],
      back: number[] = [];
    for (let j = 0; j < NY; j += 1) {
      for (let i = 0; i < NX; i += 1) {
        uv.push(i / (NX - 1), 1 - j / (NY - 1));
      }
    }
    for (let j = 0; j < NY - 1; j += 1) {
      for (let i = 0; i < NX - 1; i += 1) {
        const a = clothId(i, j),
          b = clothId(i + 1, j),
          c = clothId(i + 1, j + 1),
          d = clothId(i, j + 1);
        front.push(a, d, c, a, c, b);
        back.push(a, b, c, a, c, d);
      }
    }
    const mk = (idx) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", pos3);
      g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute(
        "normal",
        new THREE.Float32BufferAttribute(new Float32Array(N * 3), 3)
      );
      g.setIndex(idx);
      return g;
    };
    this.frontGeo = mk(front);
    this.backGeo = mk(back);
    const M = mat({ map: TEX, mode: "lit", amb: 0.5, alphaTest: 0.5 });
    for (const g of [this.frontGeo, this.backGeo]) {
      const m = new THREE.Mesh(g, M);
      m.frustumCulled = false;
      scene.add(m);
    }
  }

  // the frame: two dark posts, a crossbar with gold finials, little gold caps
  buildFrame(scene, phys, ax: THREE.Vector3, yaw: number) {
    const { pos, top, w } = this;
    const wood = mat({ color: "#4a3424", amb: 0.45 }),
      gold = mat({ color: "#e0b040", amb: 0.6 });
    const half = w / 2 + 0.28;
    for (const s of [-1, 1]) {
      const px = pos.x + ax.x * s * half,
        pz = pos.z + ax.z * s * half;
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
  update(dt, t, body, blade, wind) {
    const far = Math.hypot(body.pos.x - this.pos.x, body.pos.z - this.pos.z);
    if (far > 70) {
      return;
    }
    const h = dt / SUB;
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
      this.moveFree(h, t, nrm, wind);
      this.solveLinks();
      if (far < 3) {
        brushed += this.collideBody(body, h);
      }
      if (sweep) {
        struck += this.collideBlade(sweep, h);
      }
    }
    if (struck > 6 && t - this.swungAt > 0.3) {
      this.swungAt = t;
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
  moveFree(h: number, t: number, nrm: ArrayLike<number>, wind) {
    const X = this.x,
      Pv = this.points;
    for (let n = 0; n < NX * NY; n += 1) {
      if (this.pin[n]) {
        continue;
      }
      const k = n * 3,
        vx = (X[k] - Pv[k]) * 0.988,
        vy = (X[k + 1] - Pv[k + 1]) * 0.988,
        vz = (X[k + 2] - Pv[k + 2]) * 0.988;
      const rx = wind.x - vx / h,
        ry = -vy / h,
        rz = wind.z - vz / h,
        nx = nrm[k],
        ny = nrm[k + 1],
        nz = nrm[k + 2];
      // the wind's push, plus a ripple that travels down the cloth (the eddies off its own edges)
      const col = n % NX,
        row = Math.trunc(n / NX),
        rip =
          Math.sin(t * 5.3 - row * 0.55 + col * 0.35) * 0.9 +
          Math.sin(t * 8.7 - row * 0.9 - col * 0.6) * 0.45;
      const press =
        (nx * rx + ny * ry + nz * rz) * 1.05 +
        rip * (0.4 + 0.12 * Math.hypot(wind.x, wind.z)) * (row / NY);
      const ax = nx * press + rx * 0.05,
        ay = -9.8 + ny * press,
        az = nz * press + rz * 0.05;
      Pv[k] = X[k];
      Pv[k + 1] = X[k + 1];
      Pv[k + 2] = X[k + 2];
      X[k] += vx + ax * h * h;
      X[k + 1] += vy + ay * h * h;
      X[k + 2] += vz + az * h * h;
    }
  }

  // the links
  solveLinks() {
    const { restLengths: L } = this;
    for (let it = 0; it < ITER; it += 1) {
      for (let c = 0; c < L.length; c += 4) {
        this.solveLink(L[c], L[c + 1], L[c + 2], L[c + 3]);
      }
    }
  }

  solveLink(ia: number, ib: number, rest: number, kk: number) {
    const X = this.x;
    const a = ia * 3,
      b = ib * 3;
    const dx = X[b] - X[a],
      dy = X[b + 1] - X[a + 1],
      dz = X[b + 2] - X[a + 2],
      d = Math.hypot(dx, dy, dz) || 1e-6;
    const f = ((d - rest) / d) * kk,
      pa = this.pin[ia],
      pb = this.pin[ib];
    if (pa && pb) {
      return;
    }
    let wa = 0.5,
      wb = 0.5;
    if (pa) {
      wa = 0;
      wb = 1;
    } else if (pb) {
      wa = 1;
      wb = 0;
    }
    X[a] += dx * f * wa;
    X[a + 1] += dy * f * wa;
    X[a + 2] += dz * f * wa;
    X[b] -= dx * f * wb;
    X[b + 1] -= dy * f * wb;
    X[b + 2] -= dz * f * wb;
  }

  // the knight's body: a capsule the cloth slides round, dragged along a little by his speed
  collideBody(body, h: number) {
    const X = this.x,
      Pv = this.points;
    const cx = body.pos.x,
      cz = body.pos.z,
      y0 = body.pos.y + 0.25,
      y1 = body.pos.y + body.h,
      R = body.r;
    let brushed = 0;
    for (let n = 0; n < NX * NY; n += 1) {
      if (this.pin[n]) {
        continue;
      }
      const k = n * 3,
        py = Math.max(y0, Math.min(y1, X[k + 1])),
        dx = X[k] - cx,
        dy = X[k + 1] - py,
        dz = X[k + 2] - cz,
        d = Math.hypot(dx, dy, dz);
      if (d < R && d > 1e-5) {
        const push = (R - d) / d;
        X[k] += dx * push;
        X[k + 1] += dy * push * 0.3;
        X[k + 2] += dz * push;
        Pv[k] -= body.vel.x * h * 0.35;
        Pv[k + 2] -= body.vel.z * h * 0.35;
        brushed += 1;
      }
    }
    return brushed;
  }

  // the blade: points near it are swept along at its speed
  collideBlade({ B0, B1, V0, V1 }: BladeSweep, h: number) {
    const X = this.x,
      Pv = this.points;
    let struck = 0;
    for (let n = 0; n < NX * NY; n += 1) {
      if (this.pin[n]) {
        continue;
      }
      const k = n * 3,
        ex = B1.x - B0.x,
        ey = B1.y - B0.y,
        ez = B1.z - B0.z,
        L2 = ex * ex + ey * ey + ez * ez;
      const u = Math.max(
        0,
        Math.min(
          1,
          ((X[k] - B0.x) * ex +
            (X[k + 1] - B0.y) * ey +
            (X[k + 2] - B0.z) * ez) /
            L2
        )
      );
      const qx = B0.x + ex * u,
        qy = B0.y + ey * u,
        qz = B0.z + ez * u,
        d = Math.hypot(X[k] - qx, X[k + 1] - qy, X[k + 2] - qz);
      if (d < 0.26) {
        const vx = V0.x + (V1.x - V0.x) * u,
          vy = V0.y + (V1.y - V0.y) * u,
          vz = V0.z + (V1.z - V0.z) * u,
          sp = Math.min(1, 9 / (Math.hypot(vx, vy, vz) || 1));
        Pv[k] = X[k] - vx * sp * h * 0.75;
        Pv[k + 1] = X[k + 1] - vy * sp * h * 0.75;
        Pv[k + 2] = X[k + 2] - vz * sp * h * 0.75;
        struck += 1;
      }
    }
    return struck;
  }
  normals() {
    const X = this.x,
      nF = this.frontGeo.attributes.normal.array,
      nB = this.backGeo.attributes.normal.array,
      id = (i, j) => j * NX + i;
    for (let j = 0; j < NY; j += 1) {
      for (let i = 0; i < NX; i += 1) {
        const a = id(Math.max(0, i - 1), j) * 3,
          b = id(Math.min(NX - 1, i + 1), j) * 3,
          c = id(i, Math.max(0, j - 1)) * 3,
          d = id(i, Math.min(NY - 1, j + 1)) * 3;
        const ux = X[b] - X[a],
          uy = X[b + 1] - X[a + 1],
          uz = X[b + 2] - X[a + 2],
          vx = X[d] - X[c],
          vy = X[d + 1] - X[c + 1],
          vz = X[d + 2] - X[c + 2];
        let nx = uy * vz - uz * vy,
          ny = uz * vx - ux * vz,
          nz = ux * vy - uy * vx;
        const l = Math.hypot(nx, ny, nz) || 1;
        nx /= l;
        ny /= l;
        nz /= l;
        const k = id(i, j) * 3;
        nF[k] = -nx;
        nF[k + 1] = -ny;
        nF[k + 2] = -nz;
        nB[k] = nx;
        nB[k + 1] = ny;
        nB[k + 2] = nz;
      }
    }
    this.frontGeo.attributes.normal.needsUpdate = true;
    this.backGeo.attributes.normal.needsUpdate = true;
    return nF;
  }
}
