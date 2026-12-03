# Refactor plan

Where we are: ~31.7k lines of TypeScript in a flat directory, `typecheck` and
`biome check` clean, no cycles in the import graph (main.ts sits at the top,
everything else is a tree under it). The rename pass removed the biggest
obstacle — names are descriptive and types are real. The remaining problem is
file granularity, not naming or typing.

## Where the weight is

| File        | Lines | What it is                                                                       |
| ----------- | ----- | -------------------------------------------------------------------------------- |
| level.ts    | 6088  | Procedural world: terrain, houses, keep, water                                   |
| main.ts     | 4363  | Everything else: skulls, villagers, props, state, input, finale, game step, loop |
| hero.ts     | 3442  | Knight mesh + animation pose data                                                |
| enemies.ts  | 2413  | Three enemy kinds                                                                |
| textures.ts | 2381  | Canvas texture factories                                                         |
| people.ts   | 2066  | Villager models + walk animation                                                 |

## Phase 0 — Safety net

The game exposes `window.game.step(n)` and `render()`, and logic runs at a
fixed 60 Hz with `state` as a plain object. Use that instead of trying to
headless-test WebGL:

1. Extract pure decision logic (combat damage, dialog/prompt selection, spawn
   tables, finale thresholds) as we go — those become unit-testable.
2. Add a `bun test` harness for modules without DOM side effects.
3. Codify the loop: **one mechanical change per commit, `typecheck` +
   `biome check` green at every step.**

## Phase 1 — Shrink main.ts — DONE (mostly)

Progress, one commit per extraction (all typecheck + biome clean):

| Module               | Commit  | Contents                                                   |
| -------------------- | ------- | ---------------------------------------------------------- |
| finale.ts            | d1b7e56 | FinaleState, dawn ramp, shard spirits, finale camera/doors |
| input.ts             | 96b4143 | keyboard/mouse/pad/touch, title+pause flow, PS1 toggles    |
| rooms.ts             | 449c22b | room weights, fading walls/roofs, name cards               |
| fx.ts + skulls.ts    | 2888af8 | particle bursts, gem geometry; the fifteen skulls          |
| sword.ts             | 6a5ecd1 | trail ribbon, hit feedback, villager barks, HIT_COL        |
| crystal.ts           | b60f0f2 | dawn fountain set piece                                    |
| ambient.ts + keep.ts | bffe5b5 | crows/smoke/wisps; bell, great doors, beam, ghost          |
| types.ts             | 339aac5 | GameState/Npc/GameDialog/Foe types (type-only, cycle-free) |

main.ts: 4363 → ~2450 lines. What remains is the wiring, the villagers,
the game step (still ~1100 lines — a candidate for its own pass, e.g.
playerStep/villagerStep/enemyStep/combat) and the loop, which is the wiring
itself and stays.

Patterns established:

- Factories `createX(deps)` return an API object; deps passed explicitly.
- Values created later (finale) reach earlier modules through accessor
  closures (`finaleT: () => finale.t()`).
- `state`/`player` are passed per-call where creation order requires it.
- Biome's complexity cap (20) is met by splitting, not suppressing.

Smoke test (done, after Phase 1): boots and plays in a real browser — title →
start, skull pickup, enemy/player damage paths, all 15 skulls → finale → dawn →
Corvane's ghost, pause/unpause, `game.go/step/view/toggle/start`, `?play` and
`?t` params, screenshots clean (in `work/`). It surfaced two pre-existing bugs
from earlier sessions, both fixed:

- `textures.ts`: placeholder tile rects were removed with `= undefined`, but the
  key stays in `TILES`, so `Object.entries` crashed `makeAtlas` ("tile is not
  iterable"). Fixed by skipping falsy rects in the atlas loop.
- `far.ts`: the field-rename commit renamed two `b.n` references to `b.normals`
  in `groundQuad` (the vertex factory still returns `n`), which dropped the far
  lands with a TypeError. The loose tsconfig hid both.
  The `state` singleton still lives in main; move it if a future module needs it.

## Phase 2 — Split level.ts by concern — DONE

level.ts: 6088 → 1481 lines (the remainder is `buildLevel`, the assembly that
places the village, the jetty, the mere, the trees and the shard spots, bakes,
and makes the meshes — like main.ts's loop, it is the wiring).

Extraction order, one commit each (all typecheck + biome clean):

| Module               | Commit  | Contents                                                                                                                                                                                                          |
| -------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| world.ts + lights.ts | 01530f1 | the collision world (boxes/cylinders/height field, ground/push/ceiling/sunlit/clearance) and STEP; the sun/sky/dawn light constants                                                                               |
| terrain.ts + v3.ts   | 1dcdda6 | the land: hill/stair/road/valley shaping into W.heights, ground tiles; the [x,y,z] vector helpers                                                                                                                 |
| structures.ts        | 89909b6 | the building vocabulary: walls with window/door cells, gables, enterable-house shells, props (crates/barrels/lamps/braziers via resetProps/addProp/allProps), trees, rocks, decals, rbox, cart/statue/wheel, deco |
| graveyard.ts         | eace70d | railings, headstones, the crypt (returns its door), the gibbet                                                                                                                                                    |
| stair.ts             | 9fc91b3 | the Grand Stair and the pilgrims' gate                                                                                                                                                                            |
| castle.ts            | 543008d | Blackspire Keep: curtain walls, towers, gatehouse, west gate, belfry shell, courtyard                                                                                                                             |
| hall.ts              | 08d9887 | the great hall room (HALL, keepHall)                                                                                                                                                                              |
| bridge.ts            | 7689aeb | the gorge bridge                                                                                                                                                                                                  |
| houses.ts            | 0401048 | the enterable cottages and their furnishing                                                                                                                                                                       |
| bake.ts              | 243cd33 | per-vertex light baking                                                                                                                                                                                           |

level.ts re-exports the moved public names (World, STEP, SUN/LIGHT/DAWN,
CY/STAIR/FLIGHTS/STAIR_TOP/bedK/buildTerrain, bake, Builder, the structures
vocabulary) so existing importers didn't change. Shared mutable state moved
into accessors: `PROPS` → resetProps/addProp/allProps in structures.ts.

Smoke-tested in a browser after the extractions: boots, plays, skull pickup,
bridge and courtyard walkable, renders identical to the pre-refactor
screenshots. (One header fix-up commit: 3d46466, biome's import organize.)

Note: a separate water.ts didn't happen — the mere's surface and bed are woven
through buildLevel's assembly, not a separable concern.

## Phase 3 — Data-heavy files (partial)

- hero.ts → hero-poses.ts: DONE (bccd617). The pose data now lives in a
  423-line import-free file: the joint channels (CH), the walk/run cycles, the
  sword's ATTACKS choreography, and the hurt/down/guard poses, with the
  PoseMap/AttackDef types. hero.ts keeps the animation logic (cyc/zero/mix,
  locoPose/idlePose, HeroAnim) and re-exports ATTACKS for player.ts/sword.ts.
  Verified in the browser: the walk cycle advances and the sword swing runs
  identically (a phase-stuck scare turned out to be the test harness's
  synthetic input, not the game — the pre-change build behaves the same).
- textures.ts / people.ts / enemies.ts: split by theme only if we keep
  editing them. Big-but-stable files are cheap; left alone for now.

## Phase 4 — Architecture polish — DONE (light version)

- `src/` layout: DONE (a2aee82). Every game module moved to `src/` (pure
  renames — all imports are relative within one directory, so nothing else
  changed); `serve.ts` stays at the root and falls back to `src/` when a
  `.ts` URL isn't found at the root (relative module imports resolve there);
  `index.html` loads `src/main.ts`; tsconfig includes `src/**/*.ts`.
  Booted and played from the new layout, console clean.
- `state.mode`: now a `GameMode` union ("title" | "play" | "paused" |
  "finale" | "shot") in types.ts; all 7 write sites typecheck against it.
  The transitions stay at their (few) call sites — input.ts, finale.ts,
  main.ts — which reads clearly enough that a setMode() gate would only add
  indirection.
- The game step: already decomposed into ~25 named functions (talkStep,
  simStep, enemyEvent, worldStep, dyingStep, ...) with a 52-line step()
  orchestrator; moving them out of main.ts would need a 15-field deps
  interface for no gain, so per the stop condition they stay.

The refactor is done. Both tsconfigs, biome, and a live boot check are the
definition of green at every step.

## Rules

1. No behavior changes mixed with moves; fixes come after, in their own commit.
2. Keep the prose comments — they are the project's style and the extraction
   map.
3. Preserve the `window.game` console API documented in the README
   (`game.step`, `game.view`, `game.enemies`, …).
4. Stop condition: only refactor files we will touch again.
