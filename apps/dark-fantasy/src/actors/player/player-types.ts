// The knight's shapes: what he reads of the world, the sounds he makes, a
// swing and a mantle in progress, a step's input and context, and the events
// he reports to the game.
import type { Prop } from "@df/sim/physics.ts";
import type * as THREE from "three";
import type { KnightInput } from "../../presentation/policies/input.ts";
import type { HitTarget } from "@df/runtime/combat/hit.ts";

/** What Player reads of the world, structurally — the water surface and the
 * sun probe are the player's whole world-knowledge */
export interface PlayerWorld {
  waterY: number;
  sunlit: (p: [number, number, number]) => boolean;
}

/** the sounds the knight makes (the game's Sfx fits) */
export interface KnightSfx {
  climb: () => void;
  dash: () => void;
  jump: () => void;
  land: (intensity: number) => void;
  sheathe: () => void;
  skid: () => void;
  splash: (intensity?: number) => void;
  step: (kind: string) => void;
  stroke: () => void;
  swing: (step: number) => void;
  thud: (intensity: number, kind: string) => void;
}

/** a swing in progress: which attack, how far in, and what it has done so far */
export interface Swing {
  step: number;
  t: number;
  hit: Set<Prop | HitTarget>;
  queued: boolean;
  lunged: boolean;
  swung: boolean;
  chain?: boolean;
  slam?: boolean;
  rang?: boolean;
}

/** a climb onto a ledge in progress: from where to where, how far along, how long it takes */
export interface Mantle {
  t: number;
  from: THREE.Vector3;
  to: THREE.Vector3;
  dur: number;
}

/** the nearest thing worth turning a swing toward: its heading, and how near it ranks */
export interface Aim {
  best: number | null;
  bd: number;
}

export type StepInput = Pick<
  KnightInput,
  "x" | "y" | "jump" | "jumpHeld" | "dash" | "attack" | "diveHeld"
>;

/** this frame's intent as the locomotion hooks read it */
export interface StepCtx {
  dt: number;
  ctrl: StepInput;
  wishX: number;
  wishZ: number;
  mag: number;
  horizSpeed0: number;
  surf: number;
  depth: number;
}

// what the knight reports to the game through its event queue: each record
// carries one of the event fields, plus the modifiers that describe it
// (kind/power for hits, heavy/big for feels). shell/main.ts dispatches these.
export interface PlayerEvent {
  hit?: THREE.Vector3;
  hurt?: THREE.Vector3;
  clang?: THREE.Vector3;
  slam?: THREE.Vector3;
  splash?: THREE.Vector3;
  dust?: THREE.Vector3;
  bubble?: THREE.Vector3;
  kind?: string;
  broke?: boolean;
  power?: number;
  foe?: boolean;
  heavy?: boolean;
  big?: boolean;
  dmg?: number;
}
