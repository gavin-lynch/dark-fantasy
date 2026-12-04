// Life in the mere. Schools of little silver fish with an orange stripe turn through the shallows round the jetty
// (they scatter when you swim at them, and now and then one leaps clear of the water with a splash); a few big
// golden carp cruise slowly along the bed; and further out a shark circles, its dorsal fin cutting the surface and
// leaving a wake. Swim out near it and it stalks you, then charges and bites, and backs off before it tries again.
// All low-poly and flat shaded, painted in code, seen through the half-clear water.
import * as THREE from "three";
import { mat, ps1Texture } from "@df/engine/ps1.ts";
import { defineSprite, spriteTex } from "@df/engine/textures.ts";
import { damp, wrapA } from "@df/engine/motion.ts";

type SkinPainter = (
  x: number,
  y: number,
  w: number,
  h: number,
  c: string
) => void;

function paintMinnowSkin(P: SkinPainter) {
  P(0, 0, 32, 5, "#2a6a7a");
  P(0, 5, 32, 5, "#c8dce8");
  P(0, 10, 32, 6, "#f4f6f8");
  P(0, 6, 28, 2, "#ff8a3a");
  for (let x = 2; x < 28; x += 3) {
    P(x, 1, 1, 3, "#3e8a98");
  }
}

function paintCarpSkin(P: SkinPainter) {
  P(0, 0, 32, 16, "#ffa82a");
  P(0, 0, 32, 4, "#e0701a");
  P(0, 12, 32, 4, "#ffe0a0");
  for (const [x, y] of [
    [6, 3],
    [12, 6],
    [18, 2],
    [22, 8],
    [9, 9],
  ]) {
    P(x, y, 3, 2, "#b83a1a");
  }
  for (let x = 1; x < 30; x += 2) {
    P(x, 7, 1, 1, "#ffd070");
  }
}

function paintSharkSkin(P: SkinPainter) {
  P(0, 0, 32, 8, "#4a5a72");
  P(0, 8, 32, 2, "#6a7a92");
  P(0, 10, 32, 6, "#e8eef4");
  for (const x of [20, 22, 24]) {
    P(x, 7, 1, 4, "#2a3444");
  }
  for (let i = 0; i < 10; i += 1) {
    P((i * 7) % 30, (i * 3) % 7, 2, 1, "#3a4860");
  }
}

const SKIN_PAINTERS = {
  minnow: paintMinnowSkin,
  carp: paintCarpSkin,
  shark: paintSharkSkin,
};

// a fish's skin: back, flank, belly, a stripe or spots, an eye near the nose (u: tail 0 .. nose 1, v: belly 0 .. back 1)
function skinDraw(kind): (g: CanvasRenderingContext2D) => void {
  return (g) => {
    const P = (x, y, w, h, c) => {
      g.fillStyle = c;
      g.fillRect(x, y, w, h);
    };
    SKIN_PAINTERS[kind](P);
    P(27, kind === "shark" ? 7 : 8, 2, 2, "#0a0a10");
    P(27, kind === "shark" ? 7 : 8, 1, 1, "#ffffff");
    ps1Texture(g, 32, 16, { colors: 12, mottle: 0.04, seed: 3, dither: 6 });
  };
}
// one per kind, registered for the bake (tools/bake-textures.ts): boot
// hands out the baked PNGs and every fish of a kind shares its skin
for (const kind of Object.keys(SKIN_PAINTERS)) {
  defineSprite(`fish-${kind}`, 32, 16, skinDraw(kind), false);
}
function skin(kind) {
  return spriteTex(`fish-${kind}`);
}
// a fish's body: a nose, a ring round its thickest part, a tail joint; the tail and fins are separate thin plates
function bodyGeo(L, w, h) {
  const nose = [0, -h * 0.1, L * 0.5],
    R = [
      [0, h, L * 0.1],
      [w, 0, L * 0.08],
      [0, -h * 0.85, L * 0.1],
      [-w, 0, L * 0.08],
    ],
    tail = [0, 0, -L * 0.42];
  const p: number[] = [],
    uv: number[] = [],
    U = (q) => [0.5 + q[2] / L, 0.5 + q[1] / (2 * h)];
  for (let i = 0; i < 4; i += 1) {
    const a = R[i],
      b = R[(i + 1) % 4];
    p.push(...nose, ...b, ...a);
    uv.push(...U(nose), ...U(b), ...U(a));
    p.push(...a, ...b, ...tail);
    uv.push(...U(a), ...U(b), ...U(tail));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}
function plate(pts, uvs) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pts.flat(), 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs.flat(), 2));
  g.computeVertexNormals();
  return g;
}

function makeFish(kind, L) {
  const w = L * (kind === "shark" ? 0.13 : 0.11);
  let h = L * 0.14;
  if (kind === "carp") {
    h = L * 0.17;
  } else if (kind === "shark") {
    h = L * 0.15;
  }
  const tex = skin(kind),
    M = mat({ map: tex, amb: 0.55, intensity: kind === "minnow" ? 1.15 : 1 }),
    F = mat({ map: tex, amb: 0.55, side: THREE.DoubleSide });
  const root = new THREE.Group(),
    body = new THREE.Mesh(bodyGeo(L, w, h), M);
  root.add(body);
  const tailPivot = new THREE.Group();
  tailPivot.position.z = -L * 0.4;
  root.add(tailPivot);
  const tl = kind === "shark" ? 0.34 : 0.26;
  tailPivot.add(
    new THREE.Mesh(
      plate(
        [
          [0, 0, 0],
          [0, h * (kind === "shark" ? 1.9 : 1.2), -L * tl],
          [0, -h * (kind === "shark" ? 1.0 : 1.1), -L * tl * 0.9],
        ],
        [
          [0.1, 0.5],
          [0, 1],
          [0, 0],
        ]
      ),
      F
    )
  );
  if (kind === "shark") {
    root.add(
      new THREE.Mesh(
        plate(
          [
            [0, h * 0.9, L * 0.08],
            [0, h * 0.9 + L * 0.19, -L * 0.06],
            [0, h * 0.85, -L * 0.14],
          ],
          [
            [0.5, 0.9],
            [0.45, 1],
            [0.4, 0.9],
          ]
        ),
        F
      )
    ); // the dorsal fin
    for (const s of [-1, 1]) {
      root.add(
        new THREE.Mesh(
          plate(
            [
              [s * w * 0.8, -h * 0.4, L * 0.12],
              [s * (w + L * 0.16), -h * 0.9, -L * 0.04],
              [s * w * 0.8, -h * 0.5, -L * 0.04],
            ],
            [
              [0.6, 0.3],
              [0.5, 0.1],
              [0.55, 0.3],
            ]
          ),
          F
        )
      );
    }
    const jaw = new THREE.Group();
    jaw.position.set(0, -h * 0.55, L * 0.2);
    root.add(jaw);
    root.userData.jaw = jaw; // hinged at the back of the mouth
    jaw.add(
      new THREE.Mesh(
        plate(
          [
            [-w * 0.6, 0, L * 0.24],
            [w * 0.6, 0, L * 0.24],
            [0, -h * 0.22, 0],
          ],
          [
            [0.9, 0.2],
            [0.9, 0.2],
            [0.7, 0.1],
          ]
        ),
        mat({ color: "#e8e0dc", amb: 0.6, side: THREE.DoubleSide })
      )
    );
    for (const sx of [-0.4, 0, 0.4]) {
      jaw.add(
        new THREE.Mesh(
          plate(
            [
              [sx * w - 0.03, 0, L * 0.2],
              [sx * w + 0.03, 0, L * 0.2],
              [sx * w, 0.07, L * 0.21],
            ],
            [
              [0.95, 0.5],
              [0.95, 0.5],
              [0.95, 0.6],
            ]
          ),
          mat({ color: "#ffffff", mode: "unlit", side: THREE.DoubleSide })
        )
      );
    }
  } else {
    root.add(
      new THREE.Mesh(
        plate(
          [
            [0, h * 0.9, L * 0.06],
            [0, h * 1.5, -L * 0.08],
            [0, h * 0.85, -L * 0.18],
          ],
          [
            [0.5, 0.9],
            [0.45, 1],
            [0.4, 0.9],
          ]
        ),
        F
      )
    );
  }
  root.userData.tail = tailPivot;
  return root;
}

interface FishActor {
  m: THREE.Group;
  p: THREE.Vector3;
  v: THREE.Vector3;
  ph: number;
  leap?: {
    v: THREE.Vector3;
    out?: boolean;
  } | null;
  off?: THREE.Vector3;
  home?: THREE.Vector3;
  tgt?: THREE.Vector3;
  t?: number;
}

// face the way it swims, pitch a little, the tail beating faster the faster it goes
function poseFish(f: FishActor, dt: number, _t: number, k: number) {
  const sp = f.v.length();
  if (sp > 0.05) {
    const yaw = Math.atan2(f.v.x, f.v.z);
    f.m.rotation.y += wrapA(yaw - f.m.rotation.y) * damp(6 * k, dt);
    f.m.rotation.x = -Math.atan2(f.v.y, Math.hypot(f.v.x, f.v.z)) * 0.6;
  }
  f.ph += dt * (4 + sp * 9);
  f.m.userData.tail.rotation.y =
    Math.sin(f.ph) * (0.35 + Math.min(0.4, sp * 0.15));
  f.m.position.copy(f.p);
}

interface School {
  cx: number;
  cz: number;
  th: number;
  rx: number;
  rz: number;
  sp: number;
  fish: FishActor[];
}

interface Shark {
  m: THREE.Group;
  p: THREE.Vector3;
  yaw: number;
  th: number;
  state: string;
  st: number;
  wakeT: number;
  ph: number;
  jaw: number;
  away?: THREE.Vector3;
}

export class Fish {
  world: { H: (x: number, z: number) => number };
  carp: FishActor[];
  leapT: number;
  player: {
    pos: THREE.Vector3;
    swim?: boolean;
    downedT?: number;
    hurt: (
      n: number,
      from: THREE.Vector3,
      knock: number,
      stun: number
    ) => boolean;
  };
  ripple: ((p: THREE.Vector3, size: number) => void) | null;
  scene: THREE.Scene;
  schools: School[];
  sfx: {
    sharkCue?: () => void;
    chomp?: () => void;
    plop?: (k?: number) => void;
  } | null;
  shark: Shark;
  splash: ((p: THREE.Vector3, big: boolean) => void) | null;

  // events: splash(p, big), ripple(p, size); world for the bed's height
  constructor(scene, { world, player, sfx, splash, ripple }) {
    this.scene = scene;
    this.world = world;
    this.player = player;
    this.sfx = sfx;
    this.splash = splash;
    this.ripple = ripple;
    this.schools = [];
    this.carp = [];
    this.leapT = 3;
    const homes = [
      [-8, 22],
      [5, 30],
      [14, 24],
      [-17, 30],
      [0, 44],
      [19, 40],
      [-28, 26],
    ];
    for (const [hx, hz] of homes) {
      const sc = {
        cx: hx,
        cz: hz,
        th: Math.random() * 6.28,
        rx: 3 + Math.random() * 3,
        rz: 2.5 + Math.random() * 2.5,
        sp: (0.18 + Math.random() * 0.12) * (Math.random() < 0.5 ? -1 : 1),
        fish: [],
      };
      for (let i = 0; i < 7; i += 1) {
        const m = makeFish("minnow", 0.42 + Math.random() * 0.14);
        scene.add(m);
        sc.fish.push({
          m,
          p: new THREE.Vector3(
            hx + Math.random() * 2,
            -0.9,
            hz + Math.random() * 2
          ),
          v: new THREE.Vector3(),
          off: new THREE.Vector3(
            (Math.random() - 0.5) * 2.2,
            (Math.random() - 0.5) * 0.5,
            (Math.random() - 0.5) * 2.2
          ),
          ph: Math.random() * 6,
          leap: null,
        });
      }
      this.schools.push(sc);
    }
    for (const [x, z] of [
      [-3, 19],
      [9, 21],
      [-12, 24],
    ]) {
      const m = makeFish("carp", 0.75);
      scene.add(m);
      this.carp.push({
        m,
        p: new THREE.Vector3(x, -1.4, z),
        v: new THREE.Vector3(),
        home: new THREE.Vector3(x, -1.4, z),
        tgt: new THREE.Vector3(x, -1.4, z),
        t: 0,
        ph: Math.random() * 6,
      });
    }
    const sm = makeFish("shark", 3.1);
    scene.add(sm);
    this.shark = {
      m: sm,
      p: new THREE.Vector3(0, -0.62, 52),
      yaw: 0,
      th: 0,
      state: "patrol",
      st: 0,
      wakeT: 0,
      ph: 0,
      jaw: 0,
    };
  }
  // keep a point in water deep enough for it
  wet(p, depth) {
    return this.world.H(p.x, p.z) < -depth;
  }

  update(dt, t) {
    const P = this.player,
      pp = P.pos,
      inWater = P.swim || (pp.y < 0.3 && this.world.H(pp.x, pp.z) < -0.4);
    // --- the schools: each follows a leader round a slow loop; scatter from a swimmer ---
    for (const sc of this.schools) {
      this.schoolStep(sc, dt, t, pp, inWater);
    }
    this.maybeLeap(dt, pp);
    // --- the carp: slow, near the bed, drifting from spot to spot ---
    for (const c of this.carp) {
      this.carpStep(c, dt, t);
    }
    this.sharkStep(dt, t, inWater);
  }

  schoolStep(sc, dt, t, pp, inWater) {
    sc.th += sc.sp * dt;
    const lead = new THREE.Vector3(
      sc.cx + Math.cos(sc.th) * sc.rx,
      -0.85 + Math.sin(t * 0.4 + sc.cx) * 0.2,
      sc.cz + Math.sin(sc.th) * sc.rz
    );
    for (const f of sc.fish) {
      if (f.leap) {
        this.leapStep(f, dt);
        continue;
      }
      this.minnowStep(f, sc, lead, dt, t, pp, inWater);
    }
  }

  minnowStep(f, sc, lead, dt, t, pp, inWater) {
    const tgt = lead
      .clone()
      .add(
        f.off.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), sc.th * 0.5)
      )
      .add(
        new THREE.Vector3(
          Math.sin(t * 1.3 + f.ph) * 0.4,
          0,
          Math.cos(t * 1.1 + f.ph) * 0.4
        )
      );
    const away = new THREE.Vector3(f.p.x - pp.x, 0, f.p.z - pp.z),
      d = away.length();
    if (inWater && d < 3.6) {
      tgt.addScaledVector(away.normalize(), 4.5 - d);
    }
    if (!this.wet(tgt, 1.1)) {
      tgt.set(sc.cx, -0.9, sc.cz);
    }
    tgt.y = Math.max(tgt.y, this.world.H(tgt.x, tgt.z) + 0.35);
    tgt.y = Math.min(tgt.y, -0.35);
    const want = tgt.sub(f.p),
      L = want.length(),
      sp = Math.min(inWater && d < 3.6 ? 4.5 : 1.6, L * 2.2);
    f.v.lerp(want.multiplyScalar(sp / (L || 1)), damp(3, dt));
    f.p.addScaledVector(f.v, dt);
    poseFish(f, dt, t, 1);
  }

  // now and then one leaps (only where someone might see it)
  maybeLeap(dt, pp) {
    this.leapT -= dt;
    if (this.leapT >= 0) {
      return;
    }
    this.leapT = 3.5 + Math.random() * 6;
    const sc = this.schools[Math.trunc(Math.random() * this.schools.length)],
      f = sc.fish[Math.trunc(Math.random() * sc.fish.length)];
    if (!f.leap && Math.hypot(f.p.x - pp.x, f.p.z - pp.z) < 45) {
      const dir = f.v.clone().setY(0).normalize();
      if (dir.lengthSq() < 0.1) {
        dir.set(1, 0, 0);
      }
      f.leap = {
        v: new THREE.Vector3(dir.x * 2.6, 4.6, dir.z * 2.6),
        out: false,
      };
      f.p.y = -0.2;
    }
  }

  carpStep(c, dt, t) {
    c.t -= dt;
    if (c.t < 0) {
      c.t = 4 + Math.random() * 5;
      this.carpPickSpot(c);
    }
    const want = c.tgt.clone().sub(c.p),
      L = want.length();
    c.v.lerp(want.multiplyScalar(Math.min(0.55, L) / (L || 1)), damp(1.2, dt));
    c.p.addScaledVector(c.v, dt);
    poseFish(c, dt, t, 0.6);
  }

  carpPickSpot(c) {
    for (let k = 0; k < 6; k += 1) {
      const q = c.home
        .clone()
        .add(
          new THREE.Vector3(
            (Math.random() - 0.5) * 9,
            0,
            (Math.random() - 0.5) * 9
          )
        );
      if (this.wet(q, 1.6)) {
        q.y = this.world.H(q.x, q.z) + 0.45;
        c.tgt.copy(q);
        break;
      }
    }
  }
  leapStep(f, dt) {
    const L = f.leap;
    L.v.y -= 14 * dt;
    f.p.addScaledVector(L.v, dt);
    if (!L.out && f.p.y > 0) {
      L.out = true;
      this.splash?.(f.p.clone().setY(0), false);
    }
    if (L.out && f.p.y < 0 && L.v.y < 0) {
      this.splash?.(f.p.clone().setY(0), false);
      this.ripple?.(f.p.clone().setY(0), 1.1);
      f.leap = null;
      f.p.y = -0.6;
      this.sfx?.plop(0.35);
      return;
    }
    f.m.position.copy(f.p);
    f.m.rotation.y = Math.atan2(L.v.x, L.v.z);
    f.m.rotation.x = -Math.atan2(L.v.y, Math.hypot(L.v.x, L.v.z));
    f.ph += dt * 30;
    f.m.userData.tail.rotation.y = Math.sin(f.ph) * 0.6;
  }
  // the shark: circles its stretch of the mere; stalks a swimmer, charges, bites, backs off
  sharkStep(dt, t, inWater) {
    const S = this.shark,
      P = this.player,
      pp = P.pos;
    S.st += dt;
    const toP = new THREE.Vector3(pp.x - S.p.x, 0, pp.z - S.p.z),
      d = toP.length();
    const { tgt, sp } = this.sharkAim(dt, inWater, toP, d);
    // keep to water deep enough for it
    if (!this.wet(tgt, 2.2)) {
      tgt.set(tgt.x * 0.7, 0, Math.max(tgt.z, 40));
    }
    const want = Math.atan2(tgt.x - S.p.x, tgt.z - S.p.z);
    S.yaw += Math.max(-1.6 * dt, Math.min(1.6 * dt, wrapA(want - S.yaw)));
    S.p.x += Math.sin(S.yaw) * sp * dt;
    S.p.z += Math.cos(S.yaw) * sp * dt;
    if (!this.wet(S.p, 1.8)) {
      S.p.x -= Math.sin(S.yaw) * sp * dt;
      S.p.z -= Math.cos(S.yaw) * sp * dt;
      S.yaw += dt * 2;
    }
    S.p.y = -0.62 + Math.sin(t * 0.8) * 0.04;
    S.ph += dt * (2.5 + sp * 1.2);
    const { m } = S;
    m.position.copy(S.p);
    m.rotation.y = S.yaw;
    m.rotation.z = Math.sin(S.ph * 0.5) * 0.04;
    m.userData.tail.rotation.y = Math.sin(S.ph) * 0.3;
    S.jaw += ((S.state === "charge" ? 1 : 0) - S.jaw) * damp(6, dt);
    m.userData.jaw.rotation.x = S.jaw * 0.5;
    // its fin's wake
    S.wakeT -= dt * (sp / 2);
    if (S.wakeT < 0) {
      S.wakeT = 0.55;
      this.ripple?.(
        new THREE.Vector3(
          S.p.x + Math.sin(S.yaw) * 0.6,
          0,
          S.p.z + Math.cos(S.yaw) * 0.6
        ),
        sp > 4 ? 1.6 : 1.0
      );
    }
  }

  // where the shark is heading and how fast, switching its state as needed
  sharkAim(dt, inWater, toP, d): { tgt: THREE.Vector3; sp: number } {
    const S = this.shark;
    if (S.state === "patrol") {
      return this.sharkPatrol(dt, inWater, d);
    }
    if (S.state === "stalk") {
      return this.sharkStalk(dt, inWater, d);
    }
    if (S.state === "charge") {
      return this.sharkCharge(inWater, toP, d);
    }
    const tgt = S.p.clone().addScaledVector(S.away, 8);
    if (S.st > 4.5) {
      S.state = "patrol";
      S.th = Math.atan2(S.p.z - 54, S.p.x);
    }
    return { tgt, sp: 4 };
  }

  sharkPatrol(dt, inWater, d) {
    const S = this.shark;
    S.th += dt * 0.085;
    const tgt = new THREE.Vector3(
      Math.cos(S.th) * 24,
      0,
      54 + Math.sin(S.th) * 11
    );
    if (inWater && d < 14 && this.player.downedT <= 0) {
      S.state = "stalk";
      S.st = 0;
      this.sfx?.sharkCue?.();
    }
    return { tgt, sp: 2.0 };
  }

  sharkStalk(dt, inWater, d) {
    const S = this.shark,
      pp = this.player.pos;
    const a = Math.atan2(S.p.x - pp.x, S.p.z - pp.z) + dt * 0.9;
    const tgt = new THREE.Vector3(
      pp.x + Math.sin(a) * 5.5,
      0,
      pp.z + Math.cos(a) * 5.5
    );
    if (!inWater || d > 22) {
      S.state = "patrol";
      S.st = 0;
    } else if (S.st > 2.6) {
      S.state = "charge";
      S.st = 0;
    }
    return { tgt, sp: 3.2 };
  }

  sharkCharge(inWater, toP, d) {
    const S = this.shark,
      pp = this.player.pos;
    const tgt = new THREE.Vector3(pp.x, 0, pp.z);
    if (d < 1.7) {
      if (this.player.hurt(1, S.p, 6, 1.5)) {
        this.splash?.(S.p.clone().setY(0), true);
        this.sfx?.chomp?.();
      }
      this.sharkRetreat(toP);
    } else if (S.st > 2.5 || !inWater) {
      this.sharkRetreat(toP);
    }
    return { tgt, sp: 6.5 };
  }

  sharkRetreat(toP) {
    const S = this.shark;
    S.state = "retreat";
    S.st = 0;
    S.away = toP.clone().normalize().multiplyScalar(-1);
  }
}
