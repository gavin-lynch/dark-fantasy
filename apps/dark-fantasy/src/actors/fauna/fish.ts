// Life in the mere. Schools of little silver fish with an orange stripe turn through the shallows round the jetty
// (they scatter when you swim at them, and now and then one leaps clear of the water with a splash); a few big
// golden carp cruise slowly along the bed; and further out a shark circles, its dorsal fin cutting the surface and
// leaving a wake. Swim out near it and it stalks you, then charges and bites, and backs off before it tries again.
// All low-poly and flat shaded, painted in code, seen through the half-clear water.

import * as THREE from "three";
import type { World } from "@df/sim/world.ts";
import type { Player } from "../player/player.ts";
import type { Sfx } from "../../presentation/sfx.ts";
import { arriveVel, turnEase } from "@df/core/motion/steer.ts";
import { Timer } from "@df/core/time/timer.ts";
import { makeFish } from "./fish-model.ts";
import type { Shark } from "./fish-shark.ts";
import { sharkStep } from "./fish-shark.ts";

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
    sharkStep(this, dt, t, inWater);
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
}
