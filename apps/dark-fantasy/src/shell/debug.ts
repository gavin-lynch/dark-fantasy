// window.game: the running game laid open for poking at from the console and
// for the harness's scripted checks — the state, the knight, the camera, the
// world and its systems, plus step(n), render(), view(...) for a fixed shot and
// go(x, z, yaw) to put the knight somewhere.
import { uniforms } from "@df/render/material/uniforms.ts";
import type { Clock } from "@df/core/time/clock.ts";
import type { boot } from "@df/runtime/shell/boot.ts";
import type { ModeStack } from "@df/runtime/shell/modes.ts";
import type { Physics } from "@df/sim/physics.ts";
import type { World } from "@df/sim/world.ts";
import * as THREE from "three";
import type { Enemies } from "../actors/enemies/enemies.ts";
import type { Fish } from "../actors/fauna/fish.ts";
import type { createSkulls } from "../actors/fauna/skulls.ts";
import type { Trees } from "../actors/fauna/trees.ts";
import type { Player } from "../actors/player/player.ts";
import type { createEmbers } from "../presentation/embers.ts";
import type { FollowCam } from "../presentation/policies/camera.ts";
import type { Sfx } from "../presentation/sfx.ts";
import type { buildFar } from "../world/far/far.ts";
import type { createBanners } from "../world/hollowmere/banners.ts";
import type { Level } from "../world/level.ts";
import type { populate } from "../world/populate.ts";
import type { createInput } from "./menus.ts";
import type { GameMode, GameState, Npc } from "./types.ts";

export interface DebugDeps {
  state: GameState;
  player: Player;
  cam: FollowCam;
  camera: THREE.PerspectiveCamera;
  frame: Awaited<ReturnType<typeof boot>>["frame"];
  level: Level;
  world: World;
  gems: ReturnType<typeof createSkulls>["gems"];
  npcs: Npc[];
  sfx: Sfx;
  toggle: ReturnType<typeof createInput>["toggle"];
  phys: Physics;
  boat: ReturnType<typeof populate>;
  enemies: Enemies;
  far: ReturnType<typeof buildFar>;
  banners: ReturnType<typeof createBanners>;
  embers: ReturnType<typeof createEmbers>;
  trees: Trees;
  fish: Fish;
  step: (dt: number) => void;
  render: () => void;
  clock: Clock;
  startGame: () => void;
  modes: Pick<ModeStack<GameMode>, "reset">;
}

export function exposeDebug({
  state,
  player,
  cam,
  camera,
  frame,
  level,
  world,
  gems,
  npcs,
  sfx,
  toggle,
  phys,
  boat,
  enemies,
  far,
  banners,
  embers,
  trees,
  fish,
  step,
  render,
  clock,
  startGame,
  modes,
}: DebugDeps) {
  (window as unknown as { game: Record<string, unknown> }).game = {
    state,
    player,
    cam,
    camera,
    frame,
    level,
    U: uniforms,
    world,
    gems,
    npcs,
    sfx,
    toggle,
    phys,
    boat,
    THREE,
    enemies,
    far,
    banners: banners.list,
    spawnEmber: embers.spawn,
    trees,
    fish,
    step(n = 1) {
      for (let i = 0; i < n; i += 1) {
        step(clock.step);
      }
      render();
    },
    render,
    start: startGame,
    view(x: number, y: number, z: number, tx: number, ty: number, tz: number) {
      modes.reset("shot");
      camera.position.set(x, y, z);
      camera.lookAt(tx, ty, tz);
      render();
    },
    go(x: number, z: number, yaw: number | null) {
      state.dying = null;
      player.respawn(
        new THREE.Vector3(x, world.ground(x, z, 99).y, z),
        yaw === null ? null : (yaw * Math.PI) / 180
      );
      cam.snap(player);
      modes.reset("play");
      render();
    },
  };
}
