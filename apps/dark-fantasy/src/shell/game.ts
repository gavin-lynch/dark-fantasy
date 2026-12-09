// The running game as main.ts puts it together: every service, actor and system by the name main gives it. The
// shell's builders (the picture, the frame's work list, the step, window.game) each take the slice they use, as
// Pick<Game, ...>, so a service's type is written once here rather than once per builder.
import type { Feedback } from "@df/core/fx/feedback.ts";
import type { createFx } from "@df/runtime/fx/particles.ts";
import type { createRooms } from "@df/runtime/rooms/rooms.ts";
import type { boot } from "@df/runtime/shell/boot.ts";
import type { ModeStack } from "@df/core/shell/modes.ts";
import type { Physics } from "@df/sim/physics.ts";
import type { World } from "@df/sim/world.ts";
import type * as THREE from "three";
import type { Enemies } from "../actors/enemies/enemies.ts";
import type { Fish } from "../actors/fauna/fish.ts";
import type { createSkulls } from "../actors/fauna/skulls.ts";
import type { Trees } from "../actors/fauna/trees.ts";
import type { Player } from "../actors/player/player.ts";
import type { createSword } from "../actors/player/sword.ts";
import type { createVillagerAI } from "../actors/villagers.ts";
import type { createEmbers } from "../presentation/embers.ts";
import type { createEventFx } from "../presentation/event-fx.ts";
import type { HollowmereHud } from "../presentation/hud-screens.ts";
import type { FollowCam } from "../presentation/policies/camera.ts";
import type { createRipples } from "../presentation/ripples.ts";
import type { Sfx } from "../presentation/sfx.ts";
import type { buildFar } from "../world/far/far.ts";
import type { createAmbient } from "../world/hollowmere/ambient.ts";
import type { createBanners } from "../world/hollowmere/banners.ts";
import type { createBloom } from "../world/hollowmere/crystal.ts";
import type { createKeep } from "../world/keep/keep.ts";
import type { Level } from "../world/level.ts";
import type { populate } from "../world/populate.ts";
import type { createMagic, Wizard } from "../world/tower/magic.ts";
import type { createFinale } from "./finale.ts";
import type { createInput } from "./menus.ts";
import type { FogArgs } from "./render.ts";
import type { GameMode, GameState, Npc } from "./types.ts";

type Booted = Awaited<ReturnType<typeof boot>>;
type Skulls = ReturnType<typeof createSkulls>;
type Input = ReturnType<typeof createInput>;

export interface Game {
  // the page and the picture
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  frame: Booted["frame"];
  ready: () => void;
  fog: FogArgs;
  hud: HollowmereHud;
  // the valley
  level: Level;
  world: World;
  far: ReturnType<typeof buildFar>;
  tower: Level["tower"];
  phys: Physics;
  // the game's state and its feel
  state: GameState;
  modes: ModeStack<GameMode>;
  sfx: Sfx;
  feedback: Feedback;
  toast: (msg: string | null, ttl?: number) => void;
  // the input and the title/pause flow
  input: Input;
  toggle: Input["toggle"];
  startGame: Input["startGame"];
  // the knight and the camera
  player: Player;
  cam: FollowCam;
  sword: ReturnType<typeof createSword>;
  // the skulls and the particle bits
  gems: Skulls["gems"];
  updateSkulls: Skulls["update"];
  returnSkulls: Skulls["returnSkulls"];
  updateBits: ReturnType<typeof createFx>["updateBits"];
  // who lives here
  npcs: Npc[];
  villagerAI: ReturnType<typeof createVillagerAI>;
  enemies: Enemies;
  trees: Trees;
  fish: Fish;
  wizard: Wizard;
  magic: ReturnType<typeof createMagic>;
  boat: ReturnType<typeof populate>;
  // the world's clockwork
  banners: ReturnType<typeof createBanners>;
  embers: ReturnType<typeof createEmbers>;
  ripples: ReturnType<typeof createRipples>;
  ambient: ReturnType<typeof createAmbient>;
  keep: ReturnType<typeof createKeep>;
  bloom: ReturnType<typeof createBloom>;
  finale: ReturnType<typeof createFinale>;
  events: ReturnType<typeof createEventFx>;
  updateRooms: ReturnType<typeof createRooms>["updateRooms"];
}
