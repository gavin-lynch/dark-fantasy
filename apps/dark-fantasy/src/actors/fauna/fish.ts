// Life in the mere. Schools of little silver fish with an orange stripe turn through the shallows round the jetty
// (they scatter when you swim at them, and now and then one leaps clear of the water with a splash); a few big
// golden carp cruise slowly along the bed; and further out a shark circles, its dorsal fin cutting the surface and
// leaving a wake. Swim out near it and it stalks you, then charges and bites, and backs off before it tries again.
// All low-poly and flat shaded, painted in code, seen through the half-clear water.

import { turnAt } from "@df/core/motion/locomotion.ts";
import { damp } from "@df/core/math/scalar.ts";
import { mat } from "@df/render/material/material.ts";
import { ps1Texture } from "@df/render/material/psx.ts";
import { defineSprite, spriteTex } from "@df/render/texture/textures.ts";
import * as THREE from "three";
import type { World } from "@df/sim/world.ts";
import type { Player } from "../player/player.ts";
import type { Sfx } from "../../presentation/sfx.ts";
import { arriveVel, turnEase } from "@df/core/motion/steer.ts";
import { Timer } from "@df/core/time/timer.ts";
import type { Timed } from "@df/core/time/timed.ts";
import { enter } from "@df/core/time/timed.ts";

type SkinPainter = (
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
) => void;

function paintMinnowSkin(paint: SkinPainter) {
  paint(0, 0, 32, 5, "#2a6a7a");
  paint(0, 5, 32, 5, "#c8dce8");
  paint(0, 10, 32, 6, "#f4f6f8");
  paint(0, 6, 28, 2, "#ff8a3a");
  for (let x = 2; x < 28; x += 3) {
    paint(x, 1, 1, 3, "#3e8a98");
  }
}

function paintCarpSkin(paint: SkinPainter) {
  paint(0, 0, 32, 16, "#ffa82a");
  paint(0, 0, 32, 4, "#e0701a");
  paint(0, 12, 32, 4, "#ffe0a0");
  for (const [x, y] of [
    [6, 3],
    [12, 6],
    [18, 2],
    [22, 8],
    [9, 9],
  ]) {
    paint(x, y, 3, 2, "#b83a1a");
  }
  for (let x = 1; x < 30; x += 2) {
    paint(x, 7, 1, 1, "#ffd070");
  }
}

function paintSharkSkin(paint: SkinPainter) {
  paint(0, 0, 32, 8, "#4a5a72");
  paint(0, 8, 32, 2, "#6a7a92");
  paint(0, 10, 32, 6, "#e8eef4");
  for (const x of [20, 22, 24]) {
    paint(x, 7, 1, 4, "#2a3444");
  }
  for (let i = 0; i < 10; i += 1) {
    paint((i * 7) % 30, (i * 3) % 7, 2, 1, "#3a4860");
  }
}

const SKIN_PAINTERS = {
  minnow: paintMinnowSkin,
  carp: paintCarpSkin,
  shark: paintSharkSkin,
};
type SkinKind = keyof typeof SKIN_PAINTERS;

// a fish's skin: back, flank, belly, a stripe or spots, an eye near the nose (u: tail 0 .. nose 1, v: belly 0 .. back 1)
function skinDraw(kind: SkinKind): (g: CanvasRenderingContext2D) => void {
  return (ctx) => {
    const paint = (
      x: number,
      y: number,
      w: number,
      h: number,
      color: string | CanvasGradient | CanvasPattern
    ) => {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    };
    SKIN_PAINTERS[kind](paint);
    paint(27, kind === "shark" ? 7 : 8, 2, 2, "#0a0a10");
    paint(27, kind === "shark" ? 7 : 8, 1, 1, "#ffffff");
    ps1Texture(ctx, 32, 16, { colors: 12, mottle: 0.04, seed: 3, dither: 6 });
  };
}
// one per kind, registered for the bake (tools/bake-textures.ts): boot
// hands out the baked PNGs and every fish of a kind shares its skin
for (const kind of Object.keys(SKIN_PAINTERS) as SkinKind[]) {
  defineSprite(`fish-${kind}`, 32, 16, skinDraw(kind), false);
}
function skin(kind: string) {
  return spriteTex(`fish-${kind}`);
}
// a fish's body: a nose, a ring round its thickest part, a tail joint; the tail and fins are separate thin plates
function bodyGeo(bodyLen: number, width: number, height: number) {
  const nose = [0, -height * 0.1, bodyLen * 0.5],
    ring = [
      [0, height, bodyLen * 0.1],
      [width, 0, bodyLen * 0.08],
      [0, -height * 0.85, bodyLen * 0.1],
      [-width, 0, bodyLen * 0.08],
    ],
    tail = [0, 0, -bodyLen * 0.42];
  const positions: number[] = [],
    uv: number[] = [],
    uvOf = (point: number[]) => [
      0.5 + point[2] / bodyLen,
      0.5 + point[1] / (2 * height),
    ];
  for (let i = 0; i < 4; i += 1) {
    const a = ring[i],
      b = ring[(i + 1) % 4];
    positions.push(...nose, ...b, ...a);
    uv.push(...uvOf(nose), ...uvOf(b), ...uvOf(a));
    positions.push(...a, ...b, ...tail);
    uv.push(...uvOf(a), ...uvOf(b), ...uvOf(tail));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3)
  );
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  return geometry;
}
function plate(pts: number[][], uvs: number[][]) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(pts.flat(), 3)
  );
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs.flat(), 2));
  geometry.computeVertexNormals();
  return geometry;
}

function makeFish(kind: SkinKind, bodyLen: number) {
  const width = bodyLen * (kind === "shark" ? 0.13 : 0.11);
  let height = bodyLen * 0.14;
  if (kind === "carp") {
    height = bodyLen * 0.17;
  } else if (kind === "shark") {
    height = bodyLen * 0.15;
  }
  const tex = skin(kind),
    bodyMat = mat({
      map: tex,
      amb: 0.55,
      intensity: kind === "minnow" ? 1.15 : 1,
    }),
    finMat = mat({ map: tex, amb: 0.55, side: THREE.DoubleSide });
  const root = new THREE.Group(),
    body = new THREE.Mesh(bodyGeo(bodyLen, width, height), bodyMat);
  root.add(body);
  const tailPivot = new THREE.Group();
  tailPivot.position.z = -bodyLen * 0.4;
  root.add(tailPivot);
  const tailLen = kind === "shark" ? 0.34 : 0.26;
  tailPivot.add(
    new THREE.Mesh(
      plate(
        [
          [0, 0, 0],
          [0, height * (kind === "shark" ? 1.9 : 1.2), -bodyLen * tailLen],
          [
            0,
            -height * (kind === "shark" ? 1.0 : 1.1),
            -bodyLen * tailLen * 0.9,
          ],
        ],
        [
          [0.1, 0.5],
          [0, 1],
          [0, 0],
        ]
      ),
      finMat
    )
  );
  if (kind === "shark") {
    root.add(
      new THREE.Mesh(
        plate(
          [
            [0, height * 0.9, bodyLen * 0.08],
            [0, height * 0.9 + bodyLen * 0.19, -bodyLen * 0.06],
            [0, height * 0.85, -bodyLen * 0.14],
          ],
          [
            [0.5, 0.9],
            [0.45, 1],
            [0.4, 0.9],
          ]
        ),
        finMat
      )
    ); // the dorsal fin
    for (const side of [-1, 1]) {
      root.add(
        new THREE.Mesh(
          plate(
            [
              [side * width * 0.8, -height * 0.4, bodyLen * 0.12],
              [side * (width + bodyLen * 0.16), -height * 0.9, -bodyLen * 0.04],
              [side * width * 0.8, -height * 0.5, -bodyLen * 0.04],
            ],
            [
              [0.6, 0.3],
              [0.5, 0.1],
              [0.55, 0.3],
            ]
          ),
          finMat
        )
      );
    }
    const jaw = new THREE.Group();
    jaw.position.set(0, -height * 0.55, bodyLen * 0.2);
    root.add(jaw);
    root.userData.jaw = jaw; // hinged at the back of the mouth
    jaw.add(
      new THREE.Mesh(
        plate(
          [
            [-width * 0.6, 0, bodyLen * 0.24],
            [width * 0.6, 0, bodyLen * 0.24],
            [0, -height * 0.22, 0],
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
    for (const toothX of [-0.4, 0, 0.4]) {
      jaw.add(
        new THREE.Mesh(
          plate(
            [
              [toothX * width - 0.03, 0, bodyLen * 0.2],
              [toothX * width + 0.03, 0, bodyLen * 0.2],
              [toothX * width, 0.07, bodyLen * 0.21],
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
            [0, height * 0.9, bodyLen * 0.06],
            [0, height * 1.5, -bodyLen * 0.08],
            [0, height * 0.85, -bodyLen * 0.18],
          ],
          [
            [0.5, 0.9],
            [0.45, 1],
            [0.4, 0.9],
          ]
        ),
        finMat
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
}

interface Leap {
  v: THREE.Vector3;
  out: boolean;
}

interface Minnow extends FishActor {
  off: THREE.Vector3;
  leap: Leap | null;
}

interface Carp extends FishActor {
  home: THREE.Vector3;
  tgt: THREE.Vector3;
  /** the next new spot */
  timer: Timer;
}

type SplashFn = (pos: THREE.Vector3, big: boolean) => void;
type RippleFn = (pos: THREE.Vector3, size?: number, delay?: number) => void;

interface FishDeps {
  world: World;
  player: Player;
  sfx: Sfx;
  splash: SplashFn;
  ripple: RippleFn;
}

// face the way it swims, pitch a little, the tail beating faster the faster it goes
function poseFish(fish: FishActor, dt: number, _t: number, turnRate: number) {
  const speed = fish.v.length();
  if (speed > 0.05) {
    const yaw = Math.atan2(fish.v.x, fish.v.z);
    fish.m.rotation.y = turnEase(fish.m.rotation.y, yaw, 6 * turnRate, dt);
    fish.m.rotation.x =
      -Math.atan2(fish.v.y, Math.hypot(fish.v.x, fish.v.z)) * 0.6;
  }
  fish.ph += dt * (4 + speed * 9);
  fish.m.userData.tail.rotation.y =
    Math.sin(fish.ph) * (0.35 + Math.min(0.4, speed * 0.15));
  fish.m.position.copy(fish.p);
}

interface School {
  cx: number;
  cz: number;
  th: number;
  rx: number;
  rz: number;
  sp: number;
  fish: Minnow[];
}

interface Shark extends Timed<"patrol" | "stalk" | "charge" | "retreat"> {
  m: THREE.Group;
  p: THREE.Vector3;
  yaw: number;
  th: number;
  wake: Timer;
  ph: number;
  jaw: number;
  away?: THREE.Vector3;
}

export class Fish {
  world: World;
  carp: Carp[];
  leapTimer: Timer;
  player: Player;
  ripple: RippleFn | null;
  scene: THREE.Scene;
  schools: School[];
  sfx: Sfx | null;
  shark: Shark;
  splash: SplashFn | null;

  // events: splash(p, big), ripple(p, size); world for the bed's height
  constructor(
    scene: THREE.Scene,
    { world, player, sfx, splash, ripple }: FishDeps
  ) {
    this.scene = scene;
    this.world = world;
    this.player = player;
    this.sfx = sfx;
    this.splash = splash;
    this.ripple = ripple;
    this.schools = [];
    this.carp = [];
    this.leapTimer = new Timer(() => 3.5 + Math.random() * 6, 3, {
      strict: true,
    });
    const homes = [
      [-8, 22],
      [5, 30],
      [14, 24],
      [-17, 30],
      [0, 44],
      [19, 40],
      [-28, 26],
    ];
    for (const [homeX, homeZ] of homes) {
      const school: School = {
        cx: homeX,
        cz: homeZ,
        th: Math.random() * 6.28,
        rx: 3 + Math.random() * 3,
        rz: 2.5 + Math.random() * 2.5,
        sp: (0.18 + Math.random() * 0.12) * (Math.random() < 0.5 ? -1 : 1),
        fish: [],
      };
      for (let i = 0; i < 7; i += 1) {
        const mesh = makeFish("minnow", 0.42 + Math.random() * 0.14);
        scene.add(mesh);
        school.fish.push({
          m: mesh,
          p: new THREE.Vector3(
            homeX + Math.random() * 2,
            -0.9,
            homeZ + Math.random() * 2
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
      this.schools.push(school);
    }
    for (const [x, z] of [
      [-3, 19],
      [9, 21],
      [-12, 24],
    ]) {
      const mesh = makeFish("carp", 0.75);
      scene.add(mesh);
      this.carp.push({
        m: mesh,
        p: new THREE.Vector3(x, -1.4, z),
        v: new THREE.Vector3(),
        home: new THREE.Vector3(x, -1.4, z),
        tgt: new THREE.Vector3(x, -1.4, z),
        timer: new Timer(() => 4 + Math.random() * 5, 0, { strict: true }),
        ph: Math.random() * 6,
      });
    }
    const sharkMesh = makeFish("shark", 3.1);
    scene.add(sharkMesh);
    this.shark = {
      m: sharkMesh,
      p: new THREE.Vector3(0, -0.62, 52),
      yaw: 0,
      th: 0,
      state: "patrol",
      st: 0,
      wake: new Timer(0.55, 0, { strict: true }),
      ph: 0,
      jaw: 0,
    };
  }
  // keep a point in water deep enough for it
  wet(pos: THREE.Vector3, depth: number) {
    return this.world.H(pos.x, pos.z) < -depth;
  }

  update(dt: number, t: number) {
    const { player } = this,
      playerPos = player.pos,
      inWater =
        player.swim ||
        (playerPos.y < 0.3 && this.world.H(playerPos.x, playerPos.z) < -0.4);
    // --- the schools: each follows a leader round a slow loop; scatter from a swimmer ---
    for (const school of this.schools) {
      this.schoolStep(school, dt, t, playerPos, inWater);
    }
    this.maybeLeap(dt, playerPos);
    // --- the carp: slow, near the bed, drifting from spot to spot ---
    for (const carp of this.carp) {
      this.carpStep(carp, dt, t);
    }
    this.sharkStep(dt, t, inWater);
  }

  schoolStep(
    school: School,
    dt: number,
    t: number,
    playerPos: THREE.Vector3,
    inWater: boolean
  ) {
    school.th += school.sp * dt;
    const lead = new THREE.Vector3(
      school.cx + Math.cos(school.th) * school.rx,
      -0.85 + Math.sin(t * 0.4 + school.cx) * 0.2,
      school.cz + Math.sin(school.th) * school.rz
    );
    for (const fish of school.fish) {
      if (fish.leap) {
        this.leapStep(fish, dt);
        continue;
      }
      this.minnowStep(fish, school, lead, dt, t, playerPos, inWater);
    }
  }

  minnowStep(
    fish: Minnow,
    school: School,
    lead: THREE.Vector3,
    dt: number,
    t: number,
    playerPos: THREE.Vector3,
    inWater: boolean
  ) {
    const tgt = lead
      .clone()
      .add(
        fish.off
          .clone()
          .applyAxisAngle(new THREE.Vector3(0, 1, 0), school.th * 0.5)
      )
      .add(
        new THREE.Vector3(
          Math.sin(t * 1.3 + fish.ph) * 0.4,
          0,
          Math.cos(t * 1.1 + fish.ph) * 0.4
        )
      );
    const away = new THREE.Vector3(
        fish.p.x - playerPos.x,
        0,
        fish.p.z - playerPos.z
      ),
      dist = away.length();
    if (inWater && dist < 3.6) {
      tgt.addScaledVector(away.normalize(), 4.5 - dist);
    }
    if (!this.wet(tgt, 1.1)) {
      tgt.set(school.cx, -0.9, school.cz);
    }
    tgt.y = Math.max(tgt.y, this.world.H(tgt.x, tgt.z) + 0.35);
    tgt.y = Math.min(tgt.y, -0.35);
    const want = tgt.sub(fish.p),
      gap = want.length(),
      speed = Math.min(inWater && dist < 3.6 ? 4.5 : 1.6, gap * 2.2);
    arriveVel(fish.v, want, speed / (gap || 1), 3, dt);
    fish.p.addScaledVector(fish.v, dt);
    poseFish(fish, dt, t, 1);
  }

  // now and then one leaps (only where someone might see it)
  maybeLeap(dt: number, playerPos: THREE.Vector3) {
    if (!this.leapTimer.tick(dt)) {
      return;
    }
    const school =
        this.schools[Math.trunc(Math.random() * this.schools.length)],
      fish = school.fish[Math.trunc(Math.random() * school.fish.length)];
    if (
      !fish.leap &&
      Math.hypot(fish.p.x - playerPos.x, fish.p.z - playerPos.z) < 45
    ) {
      const dir = fish.v.clone().setY(0).normalize();
      if (dir.lengthSq() < 0.1) {
        dir.set(1, 0, 0);
      }
      fish.leap = {
        v: new THREE.Vector3(dir.x * 2.6, 4.6, dir.z * 2.6),
        out: false,
      };
      fish.p.y = -0.2;
    }
  }

  carpStep(carp: Carp, dt: number, t: number) {
    if (carp.timer.tick(dt)) {
      this.carpPickSpot(carp);
    }
    const want = carp.tgt.clone().sub(carp.p),
      gap = want.length();
    arriveVel(carp.v, want, Math.min(0.55, gap) / (gap || 1), 1.2, dt);
    carp.p.addScaledVector(carp.v, dt);
    poseFish(carp, dt, t, 0.6);
  }

  carpPickSpot(carp: Carp) {
    for (let k = 0; k < 6; k += 1) {
      const spot = carp.home
        .clone()
        .add(
          new THREE.Vector3(
            (Math.random() - 0.5) * 9,
            0,
            (Math.random() - 0.5) * 9
          )
        );
      if (this.wet(spot, 1.6)) {
        spot.y = this.world.H(spot.x, spot.z) + 0.45;
        carp.tgt.copy(spot);
        break;
      }
    }
  }
  leapStep(fish: Minnow, dt: number) {
    const { leap } = fish;
    if (!leap) {
      throw new Error("leapStep: the fish is not leaping");
    }
    leap.v.y -= 14 * dt;
    fish.p.addScaledVector(leap.v, dt);
    if (!leap.out && fish.p.y > 0) {
      leap.out = true;
      this.splash?.(fish.p.clone().setY(0), false);
    }
    if (leap.out && fish.p.y < 0 && leap.v.y < 0) {
      this.splash?.(fish.p.clone().setY(0), false);
      this.ripple?.(fish.p.clone().setY(0), 1.1);
      fish.leap = null;
      fish.p.y = -0.6;
      this.sfx?.plop(0.35);
      return;
    }
    fish.m.position.copy(fish.p);
    fish.m.rotation.y = Math.atan2(leap.v.x, leap.v.z);
    fish.m.rotation.x = -Math.atan2(leap.v.y, Math.hypot(leap.v.x, leap.v.z));
    fish.ph += dt * 30;
    fish.m.userData.tail.rotation.y = Math.sin(fish.ph) * 0.6;
  }
  // the shark: circles its stretch of the mere; stalks a swimmer, charges, bites, backs off
  sharkStep(dt: number, t: number, inWater: boolean) {
    const { shark, player } = this,
      playerPos = player.pos;
    shark.st += dt;
    const toP = new THREE.Vector3(
        playerPos.x - shark.p.x,
        0,
        playerPos.z - shark.p.z
      ),
      dist = toP.length();
    const { tgt, sp: speed } = this.sharkAim(dt, inWater, toP, dist);
    // keep to water deep enough for it
    if (!this.wet(tgt, 2.2)) {
      tgt.set(tgt.x * 0.7, 0, Math.max(tgt.z, 40));
    }
    const want = Math.atan2(tgt.x - shark.p.x, tgt.z - shark.p.z);
    shark.yaw = turnAt(shark.yaw, want, 1.6, dt);
    shark.p.x += Math.sin(shark.yaw) * speed * dt;
    shark.p.z += Math.cos(shark.yaw) * speed * dt;
    if (!this.wet(shark.p, 1.8)) {
      shark.p.x -= Math.sin(shark.yaw) * speed * dt;
      shark.p.z -= Math.cos(shark.yaw) * speed * dt;
      shark.yaw += dt * 2;
    }
    shark.p.y = -0.62 + Math.sin(t * 0.8) * 0.04;
    shark.ph += dt * (2.5 + speed * 1.2);
    const { m: mesh } = shark;
    mesh.position.copy(shark.p);
    mesh.rotation.y = shark.yaw;
    mesh.rotation.z = Math.sin(shark.ph * 0.5) * 0.04;
    mesh.userData.tail.rotation.y = Math.sin(shark.ph) * 0.3;
    shark.jaw += ((shark.state === "charge" ? 1 : 0) - shark.jaw) * damp(6, dt);
    mesh.userData.jaw.rotation.x = shark.jaw * 0.5;
    // its fin's wake
    if (shark.wake.tick(dt * (speed / 2))) {
      this.ripple?.(
        new THREE.Vector3(
          shark.p.x + Math.sin(shark.yaw) * 0.6,
          0,
          shark.p.z + Math.cos(shark.yaw) * 0.6
        ),
        speed > 4 ? 1.6 : 1.0
      );
    }
  }

  // where the shark is heading and how fast, switching its state as needed
  sharkAim(
    dt: number,
    inWater: boolean,
    toP: THREE.Vector3,
    dist: number
  ): { tgt: THREE.Vector3; sp: number } {
    const { shark } = this;
    if (shark.state === "patrol") {
      return this.sharkPatrol(dt, inWater, dist);
    }
    if (shark.state === "stalk") {
      return this.sharkStalk(dt, inWater, dist);
    }
    if (shark.state === "charge") {
      return this.sharkCharge(inWater, toP, dist);
    }
    const { away } = shark;
    if (!away) {
      throw new Error("sharkAim: retreating without a heading");
    }
    const tgt = shark.p.clone().addScaledVector(away, 8);
    if (shark.st > 4.5) {
      shark.state = "patrol";
      shark.th = Math.atan2(shark.p.z - 54, shark.p.x);
    }
    return { tgt, sp: 4 };
  }

  sharkPatrol(dt: number, inWater: boolean, dist: number) {
    const { shark } = this;
    shark.th += dt * 0.085;
    const tgt = new THREE.Vector3(
      Math.cos(shark.th) * 24,
      0,
      54 + Math.sin(shark.th) * 11
    );
    if (inWater && dist < 14 && this.player.downedT <= 0) {
      enter(shark, "stalk");
      this.sfx?.sharkCue?.();
    }
    return { tgt, sp: 2.0 };
  }

  sharkStalk(dt: number, inWater: boolean, dist: number) {
    const { shark } = this,
      playerPos = this.player.pos;
    const angle =
      Math.atan2(shark.p.x - playerPos.x, shark.p.z - playerPos.z) + dt * 0.9;
    const tgt = new THREE.Vector3(
      playerPos.x + Math.sin(angle) * 5.5,
      0,
      playerPos.z + Math.cos(angle) * 5.5
    );
    if (!inWater || dist > 22) {
      enter(shark, "patrol");
    } else if (shark.st > 2.6) {
      enter(shark, "charge");
    }
    return { tgt, sp: 3.2 };
  }

  sharkCharge(inWater: boolean, toP: THREE.Vector3, dist: number) {
    const { shark } = this,
      playerPos = this.player.pos;
    const tgt = new THREE.Vector3(playerPos.x, 0, playerPos.z);
    if (dist < 1.7) {
      if (this.player.hurt(1, shark.p, 6, 1.5)) {
        this.splash?.(shark.p.clone().setY(0), true);
        this.sfx?.chomp?.();
      }
      this.sharkRetreat(toP);
    } else if (shark.st > 2.5 || !inWater) {
      this.sharkRetreat(toP);
    }
    return { tgt, sp: 6.5 };
  }

  sharkRetreat(toP: THREE.Vector3) {
    const { shark } = this;
    enter(shark, "retreat");
    shark.away = toP.clone().normalize().multiplyScalar(-1);
  }
}
