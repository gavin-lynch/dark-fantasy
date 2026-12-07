// The finale: every shard found. The spirits of the skulls rise from the knight in a spiral and fly up to the keep's spire; the camera cuts to the keep as the
// cracked bell swings and rings, a beam of light climbs from the spire, the crows scatter; a flash, and the sky
// turns to dawn; then the camera cuts into the courtyard as the great doors of the keep swing open; then back
// to the knight. Afterwards it stays dawn, the beam stands over the keep, and Lord Corvane's ghost waits on his
// throne in the great hall.
import * as THREE from "three";
import { mat, setFog, setLight, setAmbient } from "@df/engine/ps1.ts";
import type { buildLevel } from "./level.ts";
import { SUN, LIGHT, DAWN_SUN, DAWN, CY } from "./level.ts";
import { FOG_COLOR, DAWN_FOG } from "./texture-painters.ts";
import type { ChaseInput, FollowCam } from "./policies/camera.ts";
import type { Player } from "./player.ts";
import type { Sfx } from "./sfx.ts";
import type { Enemies } from "./enemies.ts";
import { Timeline } from "@df/engine/timeline.ts";

type Level = Awaited<ReturnType<typeof buildLevel>>;

/** The slice of game state the finale reads and writes. */
export interface FinaleGameStatus {
  mode: string;
  flash: number;
  allDone: number;
  dialog: unknown;
  prompt: unknown;
  caption?: string | null;
  area?: { text: string; t: number } | null;
}

export interface FinaleSpark {
  m: THREE.Mesh;
  i: number;
  p0: THREE.Vector3;
  from?: THREE.Vector3;
}

/** Smoothstep, the easing every camera and dawn move uses. */
export const ease = (x) => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};

interface Shot {
  a: THREE.Vector3;
  b: THREE.Vector3;
  look: THREE.Vector3;
}
/** the keep from the terrace as the bell rings */
const TERRACE: Shot = {
  a: new THREE.Vector3(22, CY + 8, -18),
  b: new THREE.Vector3(12, CY + 12, -28),
  look: new THREE.Vector3(0, CY + 30, -94),
};
/** into the courtyard as the great doors swing */
const COURTYARD: Shot = {
  a: new THREE.Vector3(3.5, CY + 3.0, -72),
  b: new THREE.Vector3(0.6, CY + 3.3, -76.5),
  look: new THREE.Vector3(0, CY + 3.2, -85),
};

const lerpC = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), k);

/** Everything in main.ts the finale needs, passed in explicitly. */
export interface FinaleDeps {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  cam: FollowCam;
  player: Player;
  sfx: Sfx;
  level: Level;
  enemies: Enemies;
  state: FinaleGameStatus;
  gemCount: number;
  gemGeo: THREE.BufferGeometry;
  gemCols: string[];
  fog: [string, number, number, unknown];
  under: () => boolean;
  burst: (pos: THREE.Vector3, color: string) => void;
  beam: THREE.Mesh;
  crows: { ph: number; flee?: THREE.Vector3 }[];
  /** the great doors swinging, 0 to 1 (their collider goes too) */
  openDoors: (k: number) => void;
  ringBell: () => void;
  onFinaleEnd: () => void;
  camNone: ChaseInput;
}

export function createFinale(deps: FinaleDeps) {
  const {
    scene,
    camera,
    cam,
    player,
    sfx,
    level,
    enemies,
    state,
    gemGeo,
    gemCols,
    fog,
    beam,
    crows,
  } = deps;

  const sparks: FinaleSpark[] = [];
  let dawnK = 0,
    dawnT = -1;
  const sparkMats = gemCols.map((c) =>
    mat({
      color: c,
      mode: "unlit",
      blend: "add",
      intensity: 1.2,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );

  // the set pieces, in the order they are evaluated each frame
  const timeline = new Timeline(
    [
      // the shards: a spiral round the knight, then up to the spire
      {
        from: 0,
        run: (_k, t, dt) => {
          for (let i = sparks.length - 1; i >= 0; i -= 1) {
            finaleSpark(sparks[i], i, t, dt);
          }
        },
      },
      // the camera: hold on the knight, then the keep from the terrace, then the courtyard
      {
        from: 0,
        to: 2.0,
        run: (_k, _t, dt) => cam.update(dt, player, deps.camNone),
      },
      { from: 2.0, to: 6.5, run: (k) => shot(TERRACE, k) },
      { from: 6.5, to: 9.6, dur: 3.1, run: (k) => shot(COURTYARD, k) },
      { at: 2.2, fire: () => deps.ringBell() },
      { from: 2.6, dur: 1.6, run: climbBeam },
      { at: 2.2, fire: scatterCrows },
      { at: 4.0, fire: breakDawn },
      { from: 6.8, dur: 2.0, run: (k) => deps.openDoors(ease(k)) },
      { from: 0, run: (_k, t) => finaleCaptions(t) },
    ],
    { end: 9.6, onEnd: endFinale }
  );

  function startFinale() {
    if (!timeline.start()) {
      return;
    }
    state.mode = "finale";
    state.dialog = null;
    state.prompt = null;
    state.flash = 1.0;
    sfx.fanfare();
    player.hero.anim.cheer();
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    const p0 = player.pos.clone().add(new THREE.Vector3(0, 1.0, 0));
    for (let i = 0; i < deps.gemCount; i += 1) {
      const m = new THREE.Mesh(gemGeo, sparkMats[i % sparkMats.length]);
      m.scale.setScalar(0.22);
      m.renderOrder = 4;
      scene.add(m);
      sparks.push({ m, i, p0 });
    }
  }

  function applyDawn(k) {
    fog[0] = `#${lerpC(FOG_COLOR, DAWN_FOG, k).getHexString()}`;
    fog[2] = 170 + 40 * k;
    if (!deps.under()) {
      setFog(...(fog as Parameters<typeof setFog>));
    }
    setLight(
      0,
      SUN.clone().lerp(DAWN_SUN, k).normalize(),
      lerpC(LIGHT.sun, DAWN.sun, k),
      LIGHT.sunK + (DAWN.sunK - LIGHT.sunK) * k
    );
    setLight(
      1,
      LIGHT.fillDir,
      lerpC(LIGHT.fill, DAWN.fill, k),
      LIGHT.fillK + 0.08 + (DAWN.fillK - LIGHT.fillK) * k
    );
    setAmbient(
      lerpC(LIGHT.sky, DAWN.sky, k),
      (LIGHT.skyK + (DAWN.skyK - LIGHT.skyK) * k) * 0.9
    );
    for (const name of ["level", "foliage", "decals"]) {
      level.meshes[name].material.uniforms.uColor.value.set(
        1 + 0.12 * k,
        1 + 0.05 * k,
        1 - 0.06 * k
      );
    }
    level.meshes.water.material.uniforms.uColor.value.set(
      1 + 0.18 * k,
      1 + 0.14 * k,
      1 + 0.06 * k
    );
  }

  // dawn arrives over the three seconds after the flash; everything that reads
  // `dawnK` (the wisps' fade, the sky) follows the same ramp
  function stepDawn(dt) {
    if (dawnT >= 0 && dawnK < 1) {
      dawnT += dt;
      dawnK = Math.min(1, dawnT / 3);
      applyDawn(dawnK);
    }
  }

  function runFinale(dt) {
    timeline.update(dt);
  }

  // the crows burst off the keep when the bell rings
  function scatterCrows() {
    for (const c of crows) {
      c.flee = new THREE.Vector3(
        Math.cos(c.ph) * 6,
        3 + Math.random() * 3,
        Math.sin(c.ph) * 6
      );
    }
  }

  // the flash, and the sky turns to dawn
  function breakDawn() {
    dawnT = 0;
    state.flash = 0.9;
    level.sky.material.uniforms.map.value = level.dawnSky;
    sfx.dawn = true;
    enemies.dawn();
  }

  // the beam of light climbing from the spire once the bell has rung
  function climbBeam(u: number, t: number) {
    const k = ease(u);
    beam.visible = true;
    beam.scale.set(1, Math.max(0.01, k), 1);
    beam.position.set(level.beamAt.x, level.beamAt.y + 80 * k, level.beamAt.z);
    beam.material.setColor(
      "#ffe8a8",
      0.35 + 0.45 * (1 - k) + 0.1 * Math.sin(t * 6)
    );
  }

  // the captions across the top of the screen as the set pieces play out
  function finaleCaptions(t) {
    if (t > 2.2 && t < 6.4) {
      state.caption = "THE BELLS OF BLACKSPIRE RING AGAIN";
    } else if (t > 6.6 && t < 9.5) {
      state.caption = "THE GREAT DOORS OPEN";
    } else {
      state.caption = null;
    }
  }

  // the great hall opening up once the doors have swung
  function endFinale() {
    state.mode = "play";
    state.caption = null;
    cam.snap(player);
    state.allDone = 7;
    deps.onFinaleEnd();
    state.area = { text: "THE GREAT HALL IS OPEN", t: 2.8 };
    timeline.t = 1e9;
  }

  function finaleSpark(s, i, t, dt) {
    const u = t - s.i * 0.06;
    if (u < 1.7) {
      const a = u * 5 + s.i * 0.42,
        r = 1.1 + u * 0.4;
      s.m.position.set(
        s.p0.x + Math.cos(a) * r,
        s.p0.y + u * 1.8,
        s.p0.z + Math.sin(a) * r
      );
    } else {
      if (!s.from) {
        s.from = s.m.position.clone();
      }
      const k = ease((u - 1.7) / 1.3);
      s.m.position.lerpVectors(s.from, level.beamAt, k);
      s.m.position.y += Math.sin(k * Math.PI) * 12;
    }
    s.m.rotation.y += dt * 8;
    if (u > 3.0) {
      scene.remove(s.m);
      sparks.splice(i, 1);
      if (!sparks.length) {
        deps.burst(level.beamAt, "#fff0b0");
      }
    }
  }

  // a dolly from a to b over the shot, looking at one spot
  function shot({ a, b, look }: Shot, k: number) {
    camera.position.lerpVectors(a, b, ease(k));
    camera.lookAt(look);
    camera.fov = 56;
    camera.updateProjectionMatrix();
  }

  return {
    startFinale,
    runFinale,
    stepDawn,
    /** how far the dawn has come, 0 to 1 (the wisps and other readers follow it) */
    dawnK: () => dawnK,
    /** seconds since the finale started; -1 before it, 1e9 after it ends */
    t: () => timeline.t,
  };
}
