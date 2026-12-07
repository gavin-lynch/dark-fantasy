// What the sword finds: the dead of the valley (grave thralls, gloom bats and
// barrow brutes across the land, none in the village), raised where the
// roster (content/foes.ts) puts them, and the valley's trees, each one
// fellable. The knight's swing asks both lists for targets and hands a hit
// to whichever it struck.
import type { Physics } from "@df/sim/physics.ts";
import type { World } from "@df/sim/world.ts";
import type * as THREE from "three";
import { FOES } from "../content/foes.ts";
import type { Sfx } from "../presentation/sfx.ts";
import type { Level } from "../world/level.ts";
import type { HollowmereProps } from "../world/shared/props.ts";
import type { Foe } from "./enemies/enemies.ts";
import { Enemies } from "./enemies/enemies.ts";
import type { TreeItem } from "./fauna/trees.ts";
import { Trees } from "./fauna/trees.ts";
import type { Player } from "./player/player.ts";

export interface FoesDeps {
  scene: THREE.Scene;
  world: World;
  phys: Physics;
  player: Player;
  sfx: Sfx;
  level: Level;
  props: HollowmereProps;
}

export function createFoes({
  scene,
  world,
  phys,
  player,
  sfx,
  level,
  props,
}: FoesDeps) {
  const enemies = new Enemies(scene, {
    world,
    phys,
    player,
    sfx,
    atlas: level.atlas,
  });
  const trees = new Trees(scene, level, props, sfx);
  player.enemies = (() => [
    ...enemies.targets(),
    ...trees.targets(),
  ]) as typeof player.enemies;
  // the sword's targets all come from those two lists: a tree, or one of the dead
  player.foeHit = (foe, dir, power, dmg, hitStep) =>
    foe.tree
      ? trees.hit(foe as TreeItem, dir, power, dmg)
      : enemies.hurt(foe as Foe, dir, power, dmg, hitStep);
  for (const [kind, x, z, spawnOpts = {}] of FOES) {
    enemies.spawn(
      kind,
      x,
      world.ground(x, z, spawnOpts.feet ?? 99).y +
        (kind === "bat" ? (spawnOpts.alt ?? 3) : 0),
      z,
      spawnOpts
    );
  }
  return { enemies, trees };
}
