// The shared game-state types: the villagers, the dialog boxes, and the one
// GameState object the game step reads and writes. Type-only module — no
// runtime code, so it can be imported from anywhere without cycles.
import type { PartToggle } from "../presentation/hud-screens.ts";
import type { HudAreaCard, HudBark } from "@df/runtime/ui/hud.ts";
import type * as THREE from "three";
import type { Waypath } from "@df/core/motion/paths.ts";
import type { Person } from "../actors/people/people.ts";

export interface Npc {
  p: Person;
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
    p: Person;
  };
  hidden?: boolean;
  walk?: Waypath;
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
  toggles: PartToggle[];
  page: number;
  playT: number;
  hp: number;
  maxHp: number;
  downFade: number;
  dying: number | null;
  boss: { name: string; hp: number; max: number } | null;
  area?: HudAreaCard | null;
  bark?: HudBark | null;
  caption?: string | null;
  tipHurt?: unknown;
  touch?: unknown;
}
