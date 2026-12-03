// The shared game-state types: the villagers, the dialog boxes, and the one
// GameState object the game step reads and writes. Type-only module — no
// runtime code, so it can be imported from anywhere without cycles.
import type * as THREE from "three";
import type { makePerson } from "../game/people.ts";

export interface NpcWalk {
  pts: number[][];
  i: number;
  wait: number;
  face: number | null;
}

export interface Npc {
  p: ReturnType<typeof makePerson>;
  name: string;
  home: number;
  face: boolean;
  lines: string[];
  happy?: string[];
  cheer?: string;
  wizard?: boolean;
  staff?: THREE.Object3D;
  flare?: THREE.Object3D;
  healT?: number;
  onTalk?: () => void;
  rod?: {
    rod: THREE.Object3D;
    lg: THREE.BufferGeometry;
    p: ReturnType<typeof makePerson>;
  };
  hidden?: boolean;
  walk?: NpcWalk;
  body?: import("@dimforge/rapier3d-compat").RigidBody;
  flinch?: number;
  cheered?: boolean;
}

export interface GameDialog {
  npc: Npc;
  name: string;
  lines: string[];
  i: number;
  chars: number;
  done: boolean;
  shown: string;
}

/** the game's modes: the title card, playing, the pause view, the finale, and a fixed camera shot */
export type GameMode = "title" | "play" | "paused" | "finale" | "shot";

export interface GameState {
  mode: GameMode;
  t: number;
  gems: number;
  total: number;
  flash: number;
  allDone: number;
  prompt: string | null;
  promptKey: string;
  dialog: GameDialog | null;
  toast: string | null;
  toastT: number;
  music: boolean;
  toggles: unknown[];
  page: number;
  playT: number;
  gotFlash: number;
  hitstop: number;
  shake: number;
  hp: number;
  maxHp: number;
  hurtFlash: number;
  downFade: number;
  dying: number | null;
  boss: { name: string; hp: number; max: number } | null;
  area?: { text: string; t: number } | null;
  lifeFlash?: number;
  bark?: { name: string; text: string; t: number } | null;
  caption?: string | null;
  tipHurt?: unknown;
  touch?: unknown;
}

export interface FoeOpts {
  buried?: boolean;
  feet?: number;
  helm?: boolean;
  shield?: boolean;
  alt?: number;
  yaw?: number;
}

export type FoeEntry = [string, number, number, FoeOpts?];
