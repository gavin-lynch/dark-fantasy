// The finale: every shard found. The spirits of the skulls rise from the knight in a spiral and fly up to the keep's spire; the camera cuts to the keep as the
// cracked bell swings and rings, a beam of light climbs from the spire, the crows scatter; a flash, and the sky
// turns to dawn; then the camera cuts into the courtyard as the great doors of the keep swing open; then back
// to the knight. Afterwards it stays dawn, the beam stands over the keep, and Lord Corvane's ghost waits on his
// throne in the great hall.

import type { Level } from "../world/level.ts";
import type { MatMesh } from "@df/render/material/material.ts";
import { mat } from "@df/render/material/material.ts";
import { setFog } from "@df/render/material/context.ts";
import { easeClamped } from "@df/core/math/scalar.ts";
import { Timeline } from "@df/core/time/timeline.ts";
import { applyEnv, fogHex } from "@df/runtime/env/env.ts";
import * as THREE from "three";
import type { Enemies } from "../actors/enemies/enemies.ts";
import { KEEP_Y } from "../content/heights.ts";
import type { Player } from "../actors/player/player.ts";
import type { ChaseInput, FollowCam } from "../presentation/policies/camera.ts";
import { HOLLOWMERE_CLIMATE } from "../presentation/policies/climate.ts";
import type { Sfx } from "../presentation/sfx.ts";
import type { GameMode, GameState } from "./types.ts";
import type { ModeStack } from "@df/core/shell/modes.ts";
import { sweep } from "@df/core/fx/sweep.ts";

/** The slice of game state the finale reads and writes. */
export type FinaleGameStatus = Pick<
  GameState,
  "mode" | "flash" | "allDone" | "dialog" | "prompt" | "caption" | "area"
>;

export interface FinaleSpark {
  m: THREE.Mesh;
  i: number;
  p0: THREE.Vector3;
  from?: THREE.Vector3;
}

interface Shot {
  a: THREE.Vector3;
  b: THREE.Vector3;
  look: THREE.Vector3;
}
/** the keep from the terrace as the bell rings */
const TERRACE: Shot = {
  a: new THREE.Vector3(22, KEEP_Y + 8, -18),
  b: new THREE.Vector3(12, KEEP_Y + 12, -28),
  look: new THREE.Vector3(0, KEEP_Y + 30, -94),
};
/** into the courtyard as the great doors swing */
const COURTYARD: Shot = {
  a: new THREE.Vector3(3.5, KEEP_Y + 3.0, -72),
  b: new THREE.Vector3(0.6, KEEP_Y + 3.3, -76.5),
  look: new THREE.Vector3(0, KEEP_Y + 3.2, -85),
};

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
  modes: Pick<ModeStack<GameMode>, "reset">;
  gemCount: number;
  gemGeo: THREE.BufferGeometry;
  gemCols: string[];
  fog: Parameters<typeof setFog>;
  under: () => boolean;
  burst: (pos: THREE.Vector3, color: string) => void;
  beam: MatMesh;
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
  const sparkMats = gemCols.map((color) =>
    mat({
      color,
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
        run: (_progress, t, dt) => {
          const had = sparks.length;
          sweep(sparks, (spark) => finaleSpark(spark, t, dt));
          if (had && !sparks.length) {
            deps.burst(level.beamAt, "#fff0b0");
          }
        },
      },
      // the camera: hold on the knight, then the keep from the terrace, then the courtyard
      {
        from: 0,
        to: 2.0,
        run: (_progress, _time, dt) => cam.update(dt, player, deps.camNone),
      },
      { from: 2.0, to: 6.5, run: (progress) => shot(TERRACE, progress) },
      {
        from: 6.5,
        to: 9.6,
        dur: 3.1,
        run: (progress) => shot(COURTYARD, progress),
      },
      { at: 2.2, fire: () => deps.ringBell() },
      { from: 2.6, dur: 1.6, run: climbBeam },
      { at: 2.2, fire: scatterCrows },
      { at: 4.0, fire: breakDawn },
      {
        from: 6.8,
        dur: 2.0,
        run: (progress) => deps.openDoors(easeClamped(progress)),
      },
      { from: 0, run: (_progress, t) => finaleCaptions(t) },
    ],
    { end: 9.6, onEnd: endFinale }
  );

  function startFinale() {
    if (!timeline.start()) {
      return;
    }
    deps.modes.reset("finale");
    state.dialog = null;
    state.prompt = null;
    state.flash = 1.0;
    sfx.fanfare();
    player.hero.anim.cheer();
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    const center = player.pos.clone().add(new THREE.Vector3(0, 1.0, 0));
    for (let i = 0; i < deps.gemCount; i += 1) {
      const mesh = new THREE.Mesh(gemGeo, sparkMats[i % sparkMats.length]);
      mesh.scale.setScalar(0.22);
      mesh.renderOrder = 4;
      scene.add(mesh);
      sparks.push({ m: mesh, i, p0: center });
    }
  }

  function applyDawn(amount: number) {
    const env = HOLLOWMERE_CLIMATE({ dawnK: amount });
    fog[0] = fogHex(env);
    fog[2] = env.fogFar;
    if (!deps.under()) {
      setFog(...fog);
    }
    applyEnv(env);
    for (const name of ["level", "foliage", "decals"]) {
      level.meshes[name].material.uniforms.uColor.value.set(
        1 + 0.12 * amount,
        1 + 0.05 * amount,
        1 - 0.06 * amount
      );
    }
    level.meshes.water.material.uniforms.uColor.value.set(
      1 + 0.18 * amount,
      1 + 0.14 * amount,
      1 + 0.06 * amount
    );
  }

  // dawn arrives over the three seconds after the flash; everything that reads
  // `dawnK` (the wisps' fade, the sky) follows the same ramp
  function stepDawn(dt: number) {
    if (dawnT >= 0 && dawnK < 1) {
      dawnT += dt;
      dawnK = Math.min(1, dawnT / 3);
      applyDawn(dawnK);
    }
  }

  function runFinale(dt: number) {
    timeline.update(dt);
  }

  // the crows burst off the keep when the bell rings
  function scatterCrows() {
    for (const crow of crows) {
      crow.flee = new THREE.Vector3(
        Math.cos(crow.ph) * 6,
        3 + Math.random() * 3,
        Math.sin(crow.ph) * 6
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
    const eased = easeClamped(u);
    beam.visible = true;
    beam.scale.set(1, Math.max(0.01, eased), 1);
    beam.position.set(
      level.beamAt.x,
      level.beamAt.y + 80 * eased,
      level.beamAt.z
    );
    beam.material.setColor(
      "#ffe8a8",
      0.35 + 0.45 * (1 - eased) + 0.1 * Math.sin(t * 6)
    );
  }

  // the captions across the top of the screen as the set pieces play out
  function finaleCaptions(t: number) {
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
    deps.modes.reset("play");
    state.caption = null;
    cam.snap(player);
    state.allDone = 7;
    deps.onFinaleEnd();
    state.area = { text: "THE GREAT HALL IS OPEN", t: 2.8 };
  }

  /** one spark's frame; false once it has reached the spire */
  function finaleSpark(spark: FinaleSpark, t: number, dt: number) {
    const elapsed = t - spark.i * 0.06;
    if (elapsed < 1.7) {
      const a = elapsed * 5 + spark.i * 0.42,
        r = 1.1 + elapsed * 0.4;
      spark.m.position.set(
        spark.p0.x + Math.cos(a) * r,
        spark.p0.y + elapsed * 1.8,
        spark.p0.z + Math.sin(a) * r
      );
    } else {
      if (!spark.from) {
        spark.from = spark.m.position.clone();
      }
      const eased = easeClamped((elapsed - 1.7) / 1.3);
      spark.m.position.lerpVectors(spark.from, level.beamAt, eased);
      spark.m.position.y += Math.sin(eased * Math.PI) * 12;
    }
    spark.m.rotation.y += dt * 8;
    if (elapsed > 3.0) {
      scene.remove(spark.m);
      return false;
    }
    return true;
  }

  // a dolly from a to b over the shot, looking at one spot
  function shot({ a, b, look }: Shot, progress: number) {
    camera.position.lerpVectors(a, b, easeClamped(progress));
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
    /** whether the finale has begun (the world is saved from here on) */
    started: () => timeline.started,
    /** whether it has played out (the bells have rung, the hall is open) */
    ended: () => timeline.ended,
  };
}
