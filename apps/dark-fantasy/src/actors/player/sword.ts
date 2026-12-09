// The sword: its trail (the last few positions of the blade, base and tip,
// drawn as a ribbon added on that fades behind it), what a hit looks and sounds
// like, and the villagers' opinions of it.

import type { HudBark } from "@df/runtime/ui/hud-types.ts";
import type { Spray } from "@df/core/fx/particles.ts";
import { mat } from "@df/render/material/material.ts";
import * as THREE from "three";
// what the sword needs of sound, typed structurally (presentation/sfx.ts satisfies it)
import type { Feedback } from "@df/core/fx/feedback.ts";
import type { Hero } from "@df/runtime/hero/rig.ts";

/** the swordsman, structurally: where he is, his rig, the swing in progress */
interface SwordBearer {
  pos: THREE.Vector3;
  hero: Hero;
  attack: { step: number; t: number } | null;
}

interface SwordSfx {
  slashHit: (kind: string, broke: boolean) => void;
  blip: () => void;
}

/** The slice of game state the sword reads and writes. */
/** the hero's sword geometry is CONTENT: the shape's hit envelope, injected */
export interface SwordShapeSpec {
  base: number[];
  tip: number[];
}
export interface SwordGameStatus {
  bark?: HudBark | null;
}

export interface NpcLike {
  p: { root: THREE.Object3D };
  name: string;
  hidden?: boolean;
  flinch?: number;
}

/** Everything in main.ts the sword needs, passed in explicitly. */
/** a swing as the sword needs it: its length, its hit window over f, its reach */
export interface SwingSpec {
  dur: number;
  win: [number, number];
  reach: number;
}
export interface SwordDeps {
  sword: SwordShapeSpec;
  /** the title's swings, indexed by the bearer's attack.step */
  attacks: SwingSpec[];
  scene: THREE.Scene;
  state: SwordGameStatus;
  feedback: Feedback;
  sfx: SwordSfx;
  player: SwordBearer;
  npcs: NpcLike[];
  fx: (
    pos: THREE.Vector3,
    color: THREE.ColorRepresentation,
    count: number,
    opts?: Spray
  ) => void;
  /** seconds since the finale started (the villagers' lines change after dawn) */
  finaleStarted: () => boolean;
  /** what the villagers cry when a swing comes too close, by name; the dawn
   * table (optional) takes over once the bells have rung */
  ouch: Record<string, string>;
  ouchDawn?: Record<string, string>;
}

/** a blow that landed, as the bearer reports it */
export interface SwordHitEvent {
  kind: string;
  hit: THREE.Vector3;
  broke: boolean;
  foe?: boolean;
  power: number;
}

export const HIT_COL: Record<string, string> = {
  tree: "#c89a60",
  thrall: "#f6eed8",
  bat: "#b070d0",
  brute: "#a8b898",
  pot: "#e0905a",
  urn: "#7a96ff",
  pumpkin: "#ff9a3a",
  crate: "#d8b080",
  barrel: "#c8905a",
  stool: "#c8905a",
  sack: "#f4f0e4",
  door: "#c8905a",
  sign: "#c8905a",
};

export function createSword(deps: SwordDeps) {
  const { ouch: OUCH, ouchDawn: OUCH_DAWN } = deps;
  const { scene, state, sfx, player } = deps;

  const TRAIL_N = 14,
    trailPts: [THREE.Vector3, THREE.Vector3][] = [];
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(new Float32Array((TRAIL_N - 1) * 6 * 3), 3)
  );
  trailGeo.setAttribute(
    "color",
    new THREE.Float32BufferAttribute(new Float32Array((TRAIL_N - 1) * 6 * 3), 3)
  );
  trailGeo.setAttribute(
    "normal",
    new THREE.Float32BufferAttribute(new Float32Array((TRAIL_N - 1) * 6 * 3), 3)
  );
  trailGeo.setAttribute(
    "uv",
    new THREE.Float32BufferAttribute(new Float32Array((TRAIL_N - 1) * 6 * 2), 2)
  );
  const trail = new THREE.Mesh(
    trailGeo,
    mat({
      color: "#ffffff",
      mode: "prelit",
      blend: "add",
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: true,
    })
  );
  trail.frustumCulled = false;
  trail.renderOrder = 4;
  scene.add(trail);
  const SWB = new THREE.Vector3(...deps.sword.base),
    SWT = new THREE.Vector3(...deps.sword.tip);

  function updateTrail() {
    const blade = player.hero.sword;
    if (player.hero.anim.trail && blade.visible) {
      blade.updateMatrixWorld(true);
      trailPts.unshift([
        blade.localToWorld(SWB.clone()),
        blade.localToWorld(SWT.clone()),
      ]);
      if (trailPts.length > TRAIL_N) {
        trailPts.pop();
      }
    } else if (trailPts.length) {
      trailPts.pop();
    }
    const positions = trailGeo.attributes.position.array,
      colors = trailGeo.attributes.color.array;
    positions.fill(0);
    colors.fill(0);
    for (let i = 0; i < trailPts.length - 1; i += 1) {
      const [base0, tip0] = trailPts[i],
        [base1, tip1] = trailPts[i + 1],
        fade0 = 1 - i / TRAIL_N,
        fade1 = 1 - (i + 1) / TRAIL_N;
      const verts = [base0, tip0, tip1, base0, tip1, base1],
        shade = [fade0 * 0.25, fade0, fade1, fade0 * 0.25, fade1, fade1 * 0.25];
      for (let j = 0; j < 6; j += 1) {
        positions.set([verts[j].x, verts[j].y, verts[j].z], (i * 6 + j) * 3);
        colors.set(
          [0.5 * shade[j], 0.72 * shade[j], 0.85 * shade[j]],
          (i * 6 + j) * 3
        );
      }
    }
    trailGeo.attributes.position.needsUpdate = true;
    trailGeo.attributes.color.needsUpdate = true;
  }

  function swordHit(hitEvent: SwordHitEvent) {
    const col = HIT_COL[hitEvent.kind] ?? "#fff4c0";
    deps.fx(hitEvent.hit, "#fff8d8", 6, {
      speed: 3.0,
      up: 1.6,
      size: 0.09,
      life: 0.25,
      grav: 6,
    });
    deps.fx(hitEvent.hit, col, hitEvent.broke ? 10 : 5, {
      speed: hitEvent.broke ? 3.2 : 2.0,
      up: 2.0,
      size: 0.13,
      life: 0.45,
      add: false,
      grav: 10,
    });
    if (hitEvent.foe) {
      deps.feedback.hitstop = hitEvent.broke ? 0.11 : 0.075;
    } else {
      deps.feedback.hitstop = hitEvent.broke ? 0.07 : 0.05;
    }
    let shakeAmt = 0.08;
    if (hitEvent.power > 1.5) {
      shakeAmt = 0.18;
    } else if (hitEvent.foe) {
      shakeAmt = 0.12;
    }
    deps.feedback.shakeBy(shakeAmt);
    sfx.slashHit(hitEvent.kind, hitEvent.broke);
  }

  function swingAtVillagers() {
    const swing = player.attack as
      | (NonNullable<typeof player.attack> & { warned?: boolean })
      | null;
    if (!swing || swing.warned) {
      return;
    }
    const spec = deps.attacks[swing.step],
      frac = swing.t / spec.dur;
    if (frac < spec.win[0] || frac > spec.win[1]) {
      return;
    }
    for (const npc of deps.npcs) {
      if (npc.hidden) {
        continue;
      }
      const npcPos = npc.p.root.position,
        dx = npcPos.x - player.pos.x,
        dz = npcPos.z - player.pos.z,
        dist = Math.hypot(dx, dz);
      if (dist > spec.reach + 0.3 || Math.abs(npcPos.y - player.pos.y) > 2) {
        continue;
      }
      swing.warned = true;
      state.bark = {
        name: npc.name,
        text: (deps.finaleStarted() && OUCH_DAWN?.[npc.name]) || OUCH[npc.name],
        t: 3.0,
      };
      npc.p.root.rotation.y = Math.atan2(-dx, -dz);
      npc.flinch = 0.4;
      sfx.blip();
      break;
    }
  }

  return {
    updateTrail,
    swordHit,
    swingAtVillagers,
    bladeBase: SWB,
    bladeTip: SWT,
  };
}
