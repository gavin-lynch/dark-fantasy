// What the game's events look, sound and feel like: the dead dying, slamming,
// rising from their graves and dropping embers; the trees' chips, leaves and
// fall; and the knight's own — the sword's hits, getting hurt, clangs off a
// shield, landings, splashes, dust and bubbles.
import { EventRouter } from "@df/core/time/events.ts";
import type { Feedback } from "@df/core/fx/feedback.ts";
import type { createFx } from "@df/runtime/fx/particles.ts";
import * as THREE from "three";
import type { EnemyEvent } from "../actors/enemies/types.ts";
import type { TreeEvent } from "../actors/fauna/trees.ts";
import type { PlayerEvent } from "../actors/player/player-types.ts";
import type { SwordHitEvent } from "../actors/player/sword.ts";
import { HIT_COL } from "../actors/player/sword.ts";
import type { GameState } from "../shell/types.ts";
import type { hollowmereFx } from "./policies/fx.ts";
import type { Sfx } from "./sfx.ts";

type Fx = ReturnType<typeof createFx>["fx"];
type Sprays = ReturnType<typeof hollowmereFx>;

export interface EventFxDeps {
  fx: Fx;
  dust: Sprays["dust"];
  splash: Sprays["splash"];
  ripple: (pos: THREE.Vector3Like, size?: number, delay?: number) => void;
  feedback: Feedback;
  sfx: Sfx;
  state: GameState;
  toast: (msg: string | null) => void;
  swordHit: (e: PlayerEvent & SwordHitEvent) => void;
  spawnEmber: (pos: THREE.Vector3Like) => void;
}

export function createEventFx({
  fx,
  dust,
  splash,
  ripple,
  feedback,
  sfx,
  state,
  toast,
  swordHit,
  spawnEmber,
}: EventFxDeps) {
  // The routers call a handler only when its record's named field is set: the
  // guard opening each handler never returns, it narrows the record's type.
  const isSwordHit = (e: PlayerEvent): e is PlayerEvent & SwordHitEvent =>
    e.hit !== undefined &&
    e.kind !== undefined &&
    e.broke !== undefined &&
    e.power !== undefined;
  const enemyEvents = new EventRouter<EnemyEvent>()
    .on("die", ({ die, kind }) => {
      if (!(die && kind)) {
        return;
      }
      fx(die, HIT_COL[kind], kind === "brute" ? 26 : 16, {
        speed: 3.4,
        up: 3.2,
        size: 0.14,
        life: 0.7,
        add: false,
        grav: 10,
      });
      fx(die, "#c8f8ff", 10, {
        speed: 2,
        up: 2.5,
        size: 0.12,
        life: 0.8,
        grav: -1,
      });
      dust(die.clone().setY(die.y - 0.6));
    })
    .on("slam", ({ slam }) => {
      if (!slam) {
        return;
      }
      dust(slam);
      dust(slam.clone().add(new THREE.Vector3(1, 0, 0)));
      dust(slam.clone().add(new THREE.Vector3(-1, 0, 0)));
      fx(slam.clone().add(new THREE.Vector3(0, 0.2, 0)), "#d8c8a8", 18, {
        speed: 4.5,
        up: 1.5,
        size: 0.18,
        life: 0.5,
        add: false,
        grav: 6,
      });
      ripple(slam, 2.8);
      feedback.shakeBy(0.32);
      sfx.slam();
    })
    .on("rise", ({ rise }) => {
      if (!rise) {
        return;
      }
      fx(rise.clone().add(new THREE.Vector3(0, 0.2, 0)), "#6a4a30", 16, {
        speed: 2,
        up: 3,
        size: 0.16,
        life: 0.7,
        add: false,
        grav: 9,
      });
      dust(rise);
      feedback.shakeBy(0.06);
    })
    .on("drop", ({ drop }) => {
      if (!drop) {
        return;
      }
      spawnEmber(drop);
    });
  const treeEvents = new EventRouter<TreeEvent>()
    .on("chips", ({ chips }) => {
      if (!chips) {
        return;
      }
      fx(chips, "#c89a60", 8, {
        speed: 2.6,
        up: 2.2,
        size: 0.09,
        life: 0.5,
        add: false,
        grav: 10,
      });
    })
    .on("leaves", ({ leaves, n, wide }) => {
      if (!(leaves && n !== undefined)) {
        return;
      }
      fx(leaves, "#5aa860", n, {
        speed: wide ? 3.2 : 1.6,
        up: wide ? 2.5 : 1,
        size: 0.14,
        life: wide ? 1.4 : 0.9,
        add: false,
        grav: 2,
      });
    })
    .on("fell", ({ fell, along, heavy }) => {
      if (!(fell && along)) {
        return;
      }
      dust(fell);
      dust(along);
      dust(along.clone().lerp(fell, 0.5));
      fx(along, "#8a7a5a", 14, {
        speed: 3,
        up: 1.4,
        size: 0.16,
        life: 0.6,
        add: false,
        grav: 6,
      });
      feedback.shakeBy(heavy ? 0.28 : 0.18);
      sfx.thud(1, "barrel");
    });
  const playerEvents = new EventRouter<PlayerEvent>()
    .on("hit", (e) => {
      if (!isSwordHit(e)) {
        return;
      }
      swordHit(e);
    })
    .on("hurt", ({ hurt, heavy }) => {
      if (!hurt) {
        return;
      }
      if (!state.tipHurt) {
        state.tipHurt = true;
        toast("ROLL TO DODGE!");
      }
      feedback.flash("hurt", heavy ? 0.7 : 0.5);
      feedback.shakeBy(heavy ? 0.3 : 0.15);
      feedback.hitstop = 0.06;
      sfx.hurt(heavy);
      fx(hurt.clone().add(new THREE.Vector3(0, 1.2, 0)), "#ff5060", 10, {
        speed: 2.6,
        up: 2,
        size: 0.1,
        life: 0.4,
        grav: 8,
      });
    })
    .on("clang", ({ clang }) => {
      if (!clang) {
        return;
      }
      fx(clang, "#fff4c0", 7, {
        speed: 2.5,
        up: 1.5,
        size: 0.08,
        life: 0.3,
        grav: 8,
      });
      sfx.clang();
      feedback.shakeBy(0.06);
    })
    .on("slam", ({ slam }) => {
      if (!slam) {
        return;
      }
      dust(slam);
      fx(slam.clone().add(new THREE.Vector3(0, 0.2, 0)), "#e8d8c0", 10, {
        speed: 3.2,
        up: 1.2,
        size: 0.16,
        life: 0.45,
        add: false,
        grav: 5,
      });
      feedback.shakeBy(0.16);
      sfx.thud(0.8, "hit");
    })
    .on("splash", ({ splash: pos, big }) => {
      if (!pos) {
        return;
      }
      splash(pos, big ? 18 : 10);
      ripple(pos, 1.6);
      if (big) {
        ripple(pos, 2.4, 0.15);
      }
    })
    .on("dust", ({ dust: pos }) => {
      if (!pos) {
        return;
      }
      dust(pos);
    })
    .on("bubble", ({ bubble }) => {
      if (!bubble) {
        return;
      }
      fx(bubble, "#d8f4ff", 1, {
        speed: 0.2,
        up: 1.2,
        size: 0.07,
        life: 1.4,
        add: false,
        grav: -1.5,
      });
    });
  return { enemyEvents, treeEvents, playerEvents };
}
