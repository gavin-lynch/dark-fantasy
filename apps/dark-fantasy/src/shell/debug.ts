// window.game: the running game laid open for poking at from the console and
// for the harness's scripted checks — the state, the knight, the camera, the
// world and its systems, plus (on the runtime's exposeGame) step(n) and
// render(), and view(...) for a fixed shot and go(x, z, yaw) to put the
// knight somewhere.
import { uniforms } from "@df/render/material/uniforms.ts";
import type { Clock } from "@df/core/time/clock.ts";
import * as THREE from "three";
import { exposeGame } from "@df/runtime/shell/page.ts";
import type { Game } from "./game.ts";

export function exposeDebug(
  game: Game,
  {
    step,
    render,
    clock,
  }: { step: (dt: number) => void; render: () => void; clock: Clock }
) {
  const {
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
    startGame,
    modes,
  } = game;
  exposeGame(
    {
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
      start: startGame,
      view(
        x: number,
        y: number,
        z: number,
        tx: number,
        ty: number,
        tz: number
      ) {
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
    },
    { step, render, clock }
  );
}
