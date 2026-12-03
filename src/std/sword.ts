// The sword: its trail (the last few positions of the blade, base and tip,
// drawn as a ribbon added on that fades behind it), what a hit looks and sounds
// like, and the villagers' opinions of it.
import * as THREE from "three";
import { mat } from "../engine/ps1.ts";
import { SWORD, ATTACKS } from "./hero.ts";
import type { Player } from "./player.ts";
import type { Sfx } from "../engine/audio.ts";

/** The slice of game state the sword reads and writes. */
export interface SwordGameStatus {
  hitstop: number;
  shake: number;
  bark?: { name: string; text: string; t: number } | null;
}

export interface NpcLike {
  p: { root: THREE.Object3D };
  name: string;
  hidden?: boolean;
  flinch?: number;
}

/** Everything in main.ts the sword needs, passed in explicitly. */
export interface SwordDeps {
  scene: THREE.Scene;
  state: SwordGameStatus;
  sfx: Sfx;
  player: Player;
  npcs: NpcLike[];
  fx: (
    pos,
    color,
    n,
    opts?: {
      speed?: number;
      up?: number;
      size?: number;
      life?: number;
      add?: boolean;
      grav?: number;
    }
  ) => void;
  /** seconds since the finale started (the villagers' lines change after dawn) */
  finaleT: () => number;
}

export const HIT_COL = {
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
  const SWB = new THREE.Vector3(...SWORD.base),
    SWT = new THREE.Vector3(...SWORD.tip);

  function updateTrail() {
    const sw = player.hero.sword;
    if (player.hero.anim.trail && sw.visible) {
      sw.updateMatrixWorld(true);
      trailPts.unshift([
        sw.localToWorld(SWB.clone()),
        sw.localToWorld(SWT.clone()),
      ]);
      if (trailPts.length > TRAIL_N) {
        trailPts.pop();
      }
    } else if (trailPts.length) {
      trailPts.pop();
    }
    const P = trailGeo.attributes.position.array,
      Cc = trailGeo.attributes.color.array;
    P.fill(0);
    Cc.fill(0);
    for (let i = 0; i < trailPts.length - 1; i += 1) {
      const [a0, a1] = trailPts[i],
        [b0, b1] = trailPts[i + 1],
        ka = 1 - i / TRAIL_N,
        kb = 1 - (i + 1) / TRAIL_N;
      const v = [a0, a1, b1, a0, b1, b0],
        k = [ka * 0.25, ka, kb, ka * 0.25, kb, kb * 0.25];
      for (let j = 0; j < 6; j += 1) {
        P.set([v[j].x, v[j].y, v[j].z], (i * 6 + j) * 3);
        Cc.set([0.5 * k[j], 0.72 * k[j], 0.85 * k[j]], (i * 6 + j) * 3);
      }
    }
    trailGeo.attributes.position.needsUpdate = true;
    trailGeo.attributes.color.needsUpdate = true;
  }

  function swordHit(e) {
    const col = HIT_COL[e.kind] ?? "#fff4c0";
    deps.fx(e.hit, "#fff8d8", 6, {
      speed: 3.0,
      up: 1.6,
      size: 0.09,
      life: 0.25,
      grav: 6,
    });
    deps.fx(e.hit, col, e.broke ? 10 : 5, {
      speed: e.broke ? 3.2 : 2.0,
      up: 2.0,
      size: 0.13,
      life: 0.45,
      add: false,
      grav: 10,
    });
    if (e.foe) {
      state.hitstop = e.broke ? 0.11 : 0.075;
    } else {
      state.hitstop = e.broke ? 0.07 : 0.05;
    }
    let shakeAmt = 0.08;
    if (e.power > 1.5) {
      shakeAmt = 0.18;
    } else if (e.foe) {
      shakeAmt = 0.12;
    }
    state.shake = Math.max(state.shake, shakeAmt);
    sfx.slashHit(e.kind, e.broke);
  }

  const OUCH = {
    "MIRA THE BAKER": "Mind that blade, sir knight! I've only the one apron.",
    "OLD TAM": "Steady on! You'll scare the fish. Not that there are any.",
    "BRAM THE DIGGER": "Oi! I dig the graves. I don't fill them!",
    "THE LAST WARDEN": "Ha! A good arm. Save it for the dark.",
    "LORD CORVANE": "Your blade passes through me. Habit, I suppose.",
  };
  const OUCH_DAWN = {
    // after the bells ring
    "MIRA THE BAKER": "Mind that blade, sir knight! Today of all days!",
    "OLD TAM": "Steady on! The fish are back. Don't scare them off.",
    "BRAM THE DIGGER":
      "Oi! No more graves, remember? We're done with all that.",
    "THE LAST WARDEN": "Ha! Still a good arm. Rest it now, the dark is gone.",
  };

  function swingAtVillagers() {
    const a = player.attack as
      | (NonNullable<typeof player.attack> & { warned?: boolean })
      | null;
    if (!a || a.warned) {
      return;
    }
    const A = ATTACKS[a.step],
      f = a.t / A.dur;
    if (f < A.win[0] || f > A.win[1]) {
      return;
    }
    for (const n of deps.npcs) {
      if (n.hidden) {
        continue;
      }
      const p = n.p.root.position,
        dx = p.x - player.pos.x,
        dz = p.z - player.pos.z,
        d = Math.hypot(dx, dz);
      if (d > A.reach + 0.3 || Math.abs(p.y - player.pos.y) > 2) {
        continue;
      }
      a.warned = true;
      state.bark = {
        name: n.name,
        text: (deps.finaleT() >= 0 && OUCH_DAWN[n.name]) || OUCH[n.name],
        t: 3.0,
      };
      n.p.root.rotation.y = Math.atan2(-dx, -dz);
      n.flinch = 0.4;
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
