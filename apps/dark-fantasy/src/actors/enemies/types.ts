// The shapes of the dead: what each kind is (its stats), what a foe carries while it is up (state,
// rig, wander, hit), what it means to do this step (its intent), and what it reports to the shell.
import type * as THREE from "three";
import type { PoseMap } from "@df/core/anim/pose.ts";
import type { Rng } from "@df/core/math/random.ts";
import type { Collider, RigidBody } from "@dimforge/rapier3d-compat";
import type { Mat } from "@df/render/material/material.ts";
import type { Timed } from "@df/core/time/timed.ts";

export type Vec2 = [number, number];
export type Axis = "x" | "y" | "z";

export type FoeKind = "thrall" | "brute" | "bat";
export type FoeState =
  | "buried"
  | "rise"
  | "idle"
  | "alert"
  | "chase"
  | "windup"
  | "strike"
  | "recover"
  | "stagger"
  | "return"
  | "hover"
  | "circle"
  | "swoop"
  | "climb";

/** what every kind carries beyond its numbers: whether it is heavy (knocked back little, staggered
 * only by a combo's last step or every third hit, a growl for its wind-up), its shadow's size, the cry
 * it gives when it spots you, and the chance it leaves loot */
export interface KindTraits {
  heavy: boolean;
  shadow: number;
  alert: "growl" | "screech" | "hiss";
  drop: number;
}
/** a thrall's or brute's numbers: capsule, gait, sight and the timing of its blow */
export interface WalkerStats extends KindTraits {
  hp: number;
  half: number;
  rad: number;
  h: number;
  walk: number;
  run: number;
  sight: number;
  reach: number;
  wind: number;
  strike: number;
  rec: number;
  stag: number;
  turn: number;
  dmg: number;
  knock: number;
  lunge: number;
  /** how fast it can still turn while winding up */
  windTurn: number;
  eye: string;
}
export interface BatStats extends KindTraits {
  hp: number;
  h: number;
  /** the sword's reach is measured to this ring round the bat */
  rad: number;
  sight: number;
  eye: string;
}

/** where and how a foe is planted: buried, its feet height, its kit, a bat's altitude, a facing */
export interface FoeOpts {
  buried?: boolean;
  feet?: number;
  helm?: boolean;
  shield?: boolean;
  alt?: number;
  yaw?: number;
}
/** one planted foe: its kind, x, z and options */
export type FoeEntry = [string, number, number, FoeOpts?];

/** spawn options: FoeOpts, plus whether a thrall wears its shroud */
export interface SpawnOpts extends FoeOpts {
  shroud?: boolean;
}

/** a bat's wing: which side (1 left, -1 right) and the geometry rebuilt each frame */
export interface BatWing {
  sd: number;
  g: THREE.BufferGeometry;
}
/** a bat wing's frame: arm beat, hand beat, fold and sweep (see wing()) */
export interface WingPose {
  a: number;
  ao: number;
  fold: number;
  sweep: number;
}
interface Wander {
  x: number;
  z: number;
  t: number;
}
export interface Rig {
  root: THREE.Group;
  J: Record<string, THREE.Object3D>;
  parts: THREE.Object3D[];
}

interface FoeBase extends Timed<FoeState> {
  kind: FoeKind;
  home: THREE.Vector3;
  o: SpawnOpts;
  seed: number;
  r: Rng;
  alive: boolean;
  hp: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  cd: number;
  flash: number;
  phase: number;
  speed: number;
  hits: number;
  cur: PoseMap;
  wander: Wander | null;
  deadT: number;
  grounded: boolean;
  orbit: number;
  struck?: boolean;
  mat: Mat;
  thin: Mat;
  eyeMat: Mat;
  eyeCol: THREE.Color;
  root: THREE.Object3D;
  J: Record<string, THREE.Object3D>;
  parts: THREE.Object3D[];
  shadow?: THREE.Object3D;
  // thralls' and brutes' kinematic capsule (null once destroyed)
  body?: RigidBody | null;
  col?: Collider | null;
}
export interface WalkerFoe<Kind extends "thrall" | "brute" = "thrall" | "brute">
  extends FoeBase {
  kind: Kind;
  K: WalkerStats;
}
export interface BatFoe extends FoeBase {
  kind: "bat";
  K: BatStats;
  wings: BatWing[];
  wp: WingPose;
  circT: number;
  prevYaw?: number;
}
/** one of the dead: built by Enemies.spawn, run by its state machine */
export type Foe = WalkerFoe<"thrall"> | WalkerFoe<"brute"> | BatFoe;

/** what a thrall or brute wants this frame: speed, facing, turn rate, and what it knows of the knight */
export interface WalkerIntent {
  want: number;
  face: number | null;
  turn: number;
  dy: number;
  dist: number;
  toP: number;
  homeD: number;
  sees: boolean;
  able: boolean;
}
/** what a bat wants this frame: a point to fly to, a speed and a facing */
export interface BatIntent {
  target: THREE.Vector3 | null;
  sp: number;
  face: number | null;
  chest: THREE.Vector3;
  d3: number;
  homeD: number;
  sees: boolean;
  able: boolean;
}

// what the foes report through the horde's event queue (shell/main.ts
// dispatches these): die carries the foe's kind, slam/rise/drop a point.
export interface EnemyEvent {
  die?: THREE.Vector3;
  slam?: THREE.Vector3;
  rise?: THREE.Vector3;
  drop?: THREE.Vector3;
  kind?: FoeKind;
}
