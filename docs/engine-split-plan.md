# Engine / game split plan

How to separate the reusable machinery from the Hollowmere-specific content,
based on how shipped engines draw this line (Quake/Source, Unreal, Overwatch's
ECS, Minecraft/Factorio registries — see the survey in the plan discussion).
Not started; this document is the direction and the commit sequence.

## The shape of it

Real engines converge on the same architecture: **systems below, data above,
a scripting/logic layer in between**. The engine never names a game concept;
content is _data_ (a map format, registries, pose tables) interpreted by
generic systems. Three lessons we take directly:

1. **The boundary is enforced by dependency direction**, not by intention.
   Folders + tsc are the enforcer: `engine/` may never import `game/`, and
   every violation found after the move is a design decision to resolve
   (one per commit, parameterize it away).
2. **The load-bearing artifact is the world format.** Quake's map file is what
   makes its engine reusable, not the renderer. Ours is a `WorldSpec`.
3. **Registries, not hard-coding.** Content kinds (structures, actors, props)
   register themselves at boot; engine files never import a content module.

We deliberately **skip** two things real engines have:

- **Simulation/presentation split** — for replays/netcode/determinism; zero
  payoff for a single-player game, maximal invasiveness. Noted for "someday".
- **An asset pipeline** — the painters and pose tables are hand-written TS,
  type-checked, authored by a programmer. That _is_ the asset format. The
  runtime already interprets data-shaped modules (`hero-poses.ts` proved the
  pattern); authoring stays code.

## Three tiers

```
engine/   pure machinery, game-agnostic, would survive any game
std/      genre scaffolding — Hollowmere-shaped but content-free
          (the Unreal ACharacter tier; reusable in any third-person melee game)
game/     Hollowmere: content, data, choreography, wiring
```

`std` exists because engines that pretend everything above math is
"game-specific" force every game to re-build characters and cameras;
engines that bake one game in aren't engines. The middle tier is where
reuse actually lives.

### Tier placement — all modules

**engine/ (core machinery):**

| module             | verdict                                                                                                                                                                                                                                                                                                          |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ps1.ts`           | engine. Material system, vertex snap, CLUT cut, `Frame`. No game concepts.                                                                                                                                                                                                                                       |
| `physics.ts`       | engine. Rapier wrapper, prop registry, `waveY`. Take care: it may name gameplay helpers — invert if so.                                                                                                                                                                                                          |
| `input.ts`         | engine. Synthesizes keyboard/mouse/touch/gamepad → one input struct.                                                                                                                                                                                                                                             |
| `audio.ts`         | engine.                                                                                                                                                                                                                                                                                                          |
| `touch.ts`         | engine. The START/SELECT semantics are generic console idioms.                                                                                                                                                                                                                                                   |
| `v3.ts`, `bits.ts` | engine. Dep-free utilities.                                                                                                                                                                                                                                                                                      |
| `builder.ts`       | engine. Tiled-mesh geometry builder. Its `tileUV` import from textures.ts is the engine side of the atlas machinery — keep the _machinery_ half of textures.ts with it.                                                                                                                                          |
| `cloth.ts`         | engine. Cloth sim over segments.                                                                                                                                                                                                                                                                                 |
| `bake.ts`          | engine _machinery_ (lightmap baking), content comes in as parameters (lights, surfaces). Verdict: engine, after inverting whatever it names from lights/level.                                                                                                                                                   |
| `types.ts`         | splits: `GameMode`/loop/state-shell types → engine; `GameState` fields with gameplay meaning → game.                                                                                                                                                                                                             |
| `textures.ts`      | **hybrid, the messiest one.** Verdict: split along the seam the code already has — atlas machinery + `Frame` + `canvasTex` + `tileUV` → engine/`textures.ts`; every painter (`paintSlate`, dusk sky, verdigris, `FOG_COLOR`) → game/`texture-painters.ts`. The game tier supplies painted atlases to the engine. |

**std/ (genre scaffolding — third-person action game, zero Hollowmere):**

| module               | verdict                                                                                                                                                                                                                       |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `hero.ts` machinery  | std. Skeleton, segmented pages, skinning, pose mixing (`cyc`/`zero`/`mix`), `HeroAnim`, cloth-on-actor. The `hero-poses.ts` split already drew this line; hero.ts stays, poses go to game.                                    |
| `player.ts`          | std. Character controller, blob shadow, sword-swing _runtime_ (hit tests, step/f timing), follow-cam integration. The ATTACKS table it reads is game data.                                                                    |
| `follow-cam.ts`      | std. The outdoor-trail/swim/indoor-blend framings are genre, not story. (It imports `World` from level.ts — after the WorldSpec move, it imports the engine World type.)                                                      |
| `rooms.ts`           | std. Room records, wall/roof fade, name card.                                                                                                                                                                                 |
| `hud.ts`             | std. Panel/bevel/soul-meter drawing machinery; the _labels and art_ it draws are game (pass strings/images in).                                                                                                               |
| `sword.ts`           | split: the swing choreography _runtime_ → std (it's a timed step/f system + trail + hit query); the ATTACKS keyframes → game (they live in hero-poses.ts already — good).                                                     |
| `skulls.ts`, `fx.ts` | std. Particle bits, pickup presentation. The 15 skull _placements_ are game data.                                                                                                                                             |
| `fish.ts`            | **hybrid, borderline.** Verdict: mostly game (the mere's carp/shark behavior is content), but its "boids + one stalker AI" machinery is std-shaped. Pragmatic call: game/ for now; if a second game wants fish, promote then. |

**game/ (Hollowmere):**

`main.ts` (wiring + game step), `level.ts` (becomes a compiler:
`buildLevel()` → `WorldSpec`), `terrain.ts`, `structures.ts` (registered
vocabulary), `castle.ts`, `hall.ts`, `bridge.ts`, `houses.ts`, `graveyard.ts`,
`stair.ts`, `keep.ts`, `tower.ts`, `far.ts`, `trees.ts`, `lights.ts` (the
dusk's numbers), `people.ts`, `enemies.ts`, `hero-poses.ts`, `crystal.ts`,
`finale.ts`, `ambient.ts`, `fish.ts`, `textures.ts` painters,
`main.ts`'s `window.game` API.

## The two big extractions

### 1. `WorldSpec` (the map format)

`buildLevel` today is a program. The engine needs it to be a _document_:

```ts
// engine/world-spec.ts
export interface WorldSpec {
  terrain: TerrainSpec; // heightfield fn or data, water level, texture picks
  structures: Placement[]; // { kind: string, pos, rotY, params }
  lights: LightSpec; // sun dir/colour, sky, fog, ambient pools
  spawns: Record<string, Vec3>; // named points: player start, doors, etc.
  colliders: ColliderSpec[]; // boxes/cylinders/spheres (or derived from placements)
  water?: WaterSpec;
}
```

- `engine/loadWorld(spec)` runs the generic machinery: terrain patching via
  `builder.ts`, structure _interpretation_ via the registry, collider
  hand-off to the physics world, light hand-off to `bake.ts`.
- `game/level.ts` becomes the compiler: its existing functions produce
  `Placement`s and specs. The geometry code doesn't move conceptually — it
  just stops being called directly by the engine.
- `structures.ts` registers its vocabulary:
  `engine.registerStructure("halfTimberHouse", buildHouse)` etc. This is the
  Minecraft/Factorio registry pattern; `enemies.ts` and `people.ts` get the
  same treatment (`registerActor` with poses + stats + behavior hooks).

### 2. `std`'s character contract

`player.ts` + `hero.ts` + `hero-poses.ts` decompose into: std owns "a
third-person melee character" (controller, anim runtime, swing runtime,
shadow, camera); game owns "the knight of Hollowmere" (pose tables, attack
keyframes, stats, dialog, the sword's lore). The contract between them is
the existing `PoseMap`/`AttackDef` types — they move to std and become the
registry's schema.

## Commit sequence

Same discipline as before: one mechanical change per commit; both tsconfigs +
biome green; browser boot + walk + swing green at each phase boundary.

1. **Sort-and-move (pure renames).** DONE (411c7bd). `src/engine/` (13
   files), `src/std/` (8), `src/game/` (22), `globals.d.ts` at `src/`. All
   151 relative imports rewritten mechanically by tier; `index.html` loads
   `src/game/main.ts`; serve.ts needed no change (the new paths resolve
   directly). `world.ts` was missing from the tables above — it's engine.
   Verified: typecheck, biome, boot, walk, swing, screenshot.
2. **Enforce the direction.** DONE (`scripts/check-deps.ts`, wired into
   `bun run verify` = typecheck + deps + biome). Starting violations: 14, all
   resolved, one commit each:
   - `4dcef99` input.ts types cam/player/hud structurally
     (InputCam/InputHud).
   - `fcb08c1` types.ts is game state (only game imported it) →
     game/types.ts. (The plan's "shell types stay in engine" was wrong in
     practice: GameMode has no engine consumer. If the engine ever gets a
     mode shell, it moves back.)
   - `199c5d5` World carries its sun direction (`new World(SUN)`,
     `sunlit(p, dir = this.sunDir)`) instead of importing game/lights.
   - `4fd14fa` bake(B, W, light, sun) — the light spec is a parameter; game
     callers pass LIGHT and SUN.
   - `7d8a44f` physics: Builder from engine/builder.ts; `waveY(x, z, t,
     level)` with the level read off the World (`W.waterY`, set by
     buildLevel). WATER_Y is 0, so std callers just pass `w.waterY`.
   - `91245a6` rooms.ts types its level slice structurally (RoomsLevel:
     regions + World rooms) instead of ReturnType\<typeof buildLevel\>.
   - `e288bb8` follow-cam/skulls take World from engine/world.ts (level.ts
     only re-exported it).
   - `c4290ee` fx takes `waterY` as a dep.
   - `b068f2c` hero-poses.ts moved to std/ — **decision**: the tables are
     genre-generic biped content (walk/run cycles, joint channels,
     hurt/down/guard), not Hollowmere data. Precedent: engines ship default
     animation content (Unreal's mannequin). When the registry pattern lands,
     the game supplies its own tables; until then this kills the std→game
     import with no invasive parameter threading (the tables are used bare in
     ~30 sites).
3. **Split the hybrids.** DONE.
   - `7e555fa` textures.ts: the engine keeps the atlas machinery (63 lines:
     the tile rect registry, `tileUV`, and `makeAtlas(spec)` — it only knows
     how to lay out, paint and quantize a grid of tiles); every painter, the
     tile list with its rect splits, and the dusk sky moved to
     `game/texture-painters.ts` (`atlasSpec()` + `makeSky`). level.ts calls
     `makeAtlas(atlasSpec())`.
   - `017111e` sword.ts: the runtime was already content-free; the hidden
     content was the villagers' ouch dialogue hard-coded in std. It's now
     `ouch`/`ouchDawn` deps, supplied by main.ts (SWORD_OUCH tables).
   - (types.ts and the bake inversion resolved themselves in phase 2.)
4. **`WorldSpec` extraction.** DONE, first increment (`5b2e45c`).
   `engine/world-spec.ts` (the data: sun, waterY, spawn, spawnYaw, atlas) +
   `engine/load-world.ts` (`loadWorld(spec)` boots the collision world and
   atlas); `game/level-spec.ts` exports `HOLLOWMERE`; `buildLevel(scene,
   spec)` now compiles content _on top of_ the booted world. Terrain
   parameters and structure placements stay inside buildLevel — data-ifying
   them is what the registry phase would do next, and it waits for a real
   consumer (see 5).
5. **Registries.** NOT DONE — deliberately. The diorama (6) proved the
   boundary without them: registries only pay off when placements become
   data (mod support, or game #2). Building `registerStructure` now would be
   speculative machinery with no consumer. When one appears: the vocabulary
   in structures.ts is already parametric, so registration is a thin map
   over it.
6. **The proof.** DONE (`e9f2213`). `examples/blank/` — a flat field, one
   hut, the std biped walking its default cycle, one light, an orbiting
   camera — imports ONLY engine/ and std/ (plus its own 20-line painter),
   typechecks under the main tsconfig, boots clean in the browser and
   renders. The boundary is real.

## Round 2 + emergent constructs (in progress)

After phases 1–6, a second pass looked for game-specific ASSETS still inside
std/engine, then (on the user's nudge) scanned systematically for emergent
engine constructs — code that already implements a standard subsystem without
naming it. Done, in order:

- skulls.ts → game/ (the fifteen collectables are content); gemGeometry →
  game/gem.ts (fx takes the shape as a dep); the gonfalon's picture →
  game/banner-art.ts (cloth takes a texture dep).
- **The score as data** (`1acb6c0`): engine/song.ts — Song {notes, melody,
  rhythm, voice, echo}, SongPlayer, BellPartial (a "cracked bell" is just
  inharmonic ratios), startDrone. game/sfx.ts holds DUSK_SONG/DAWN_SONG (the
  same melody transposed), KEEP_BELL partials, FANFARE notes. engine/audio.ts
  is pure plumbing now. Found and fixed: the music bus creation was orphaned
  in the beds block.
- **A+F — engine/motion.ts** (`ccf166b`, `e760215`, `deb2681`): damp/wrapA/
  lerpV/sm/clamp once instead of ~20 local copies; Timer for the countdown
  idiom (sfx bell/crow timers became `new Timer([24, 34], 6)`).
- **E — std/feedback.ts** (`ec4e44d`): hit-stop, shake, pickup/hurt/heal
  flashes — five loose GameState fields — as one system with hit()/shakeBy()/
  flash()/freezeTick()/jitter()/tickMeters(); decay contexts preserved.
- **B — engine/scheduler.ts** (`cb15eb6`): the frame's per-system work list
  (far, skulls, bits, rings, bloom, villagers, world, embers, dying, boss)
  is a declared, ordered Scheduler with gates, not a hand-written sequence.
- **C — engine/volumes.ts** (`b91531f`): trigger volumes with enter/exit
  edges (VolumeTracker); the region name cards ride it. NOTE: the original
  `"y0" in g` guard meant 7 of the 8 region cards never fired (only THE
  GORGE BRIDGE did) — the conversion preserves that behavior; fixing it is a
  separate, deliberate behavior change.
- **D — engine/events.ts** (`848e236`): the three event if-chains (player/
  enemy/tree) became typed dispatch tables. Producers already pushed typed
  records (PlayerEvent, EnemyEvent, TreeEvent — the last already existed),
  so the construct is the router itself: `on(name, fn)` + `drain(queue)`
  preserving the chains' per-record, registration-order semantics. The
  player's two `hurt` blocks (the dodge tip, then the feedback) merged into
  one handler. Verified live: damage routed, all queues drain.
- **Bindings as data** (`9224313`): engine/bindings.ts — one `KeyActions`
  table (axis / hold / press / stop / menu-by-mode) replaces the key codes
  scattered over input.ts's menuKey, actionKey and readKeys (KeyE appeared in
  three of them). DEFAULT_KEYS keeps the third-person map; createInput takes
  an optional table. Found mid-test: presses must NOT be registered for keys
  the menu swallows (Space on the title would have leaked a jump into frame
  one) — `down()` records the key, the caller taps the press after the gate.
  Verified live: start/walk/jump/attack/pause/page/resume.
- **Bindings as data** (`9224313`) + **H — game/dialogue.ts** (`e4669cd`): the
  village's whole script (lines/happy/cheer) is its own content file; main
  just stages the people. (~360 lines left main.ts.)
- **The character contract — decided, largely already there** (`83da0cc` was
  its one real change): the plan's contract was player+hero decomposing so
  std owns "a third-person melee character" and the game owns "the knight",
  with PoseMap/AttackDef as the seam. That seam already exists — hero-poses.ts
  is the pose tables std ships as default content, hero.ts's HeroAnim is the
  runtime reading them. What did NOT pass the stop rule: hoisting the skinned
  mesh (makeSkinned) or the Verlet ribbons/cloth to engine — both are tuned to
  the knight's exact skeleton (body spheres from named bones, atlas UV
  regions) with a single consumer; a generic cloth-solver API for a second
  character that doesn't exist is the speculative machinery this plan forbids
  (same reasoning as the registries and enemy-FSM skips). The one leftover
  found: hero.ts redefined six v3 vector helpers (the construct-A pass missed
  std) — now imported.
- **G — engine/paths.ts** (`a0519d7`): the villagers' stroll is a `Waypath`
  circuit walker — named waypoints replace the magic `[x, z, face, wait]`
  tuple indices; the game keeps only the gates (stop for the player, dialog,
  mode) and the pose (turning, the kinematic body). NpcWalk in game/types.ts
  was already the half-named construct; now it names the class.

The scan is complete: A–H plus bindings, the score, the painters and the
character contract all landed or were explicitly decided against.
Deferred honestly: enemy FSM (big-but-stable), object pooling (no evidence),
asset cache (fine as-is), registries (still waiting for a consumer), and
SkySpec — the dusk/dawn palette is `dawn: boolean` branches inside ~8 painter
functions in game/texture-painters.ts, which is stable game CONTENT; the
engine already takes its sky data (sun on WorldSpec, fog args from main), so
a SkySpec would have no consumer.

## Cost / honesty

This is ~25–35 commits, and phase 4 is genuinely design work, not moves.
It pays off when game #2 exists — until then it buys the mental model, the
forced parameterization, and reuse-readiness at moderate cost. The
big-but-stable stop condition still applies inside tiers: `enemies.ts` and
`people.ts` get registry treatment only when phase 5 reaches them, not before.
