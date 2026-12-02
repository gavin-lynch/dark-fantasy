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

## Phase 1 — Shrink main.ts

main.ts is self-documented into `// ----------` sections; the sections are the
plan. Move each into its own module, in dependency-light order:

1. `finale.ts`
2. `input.ts`
3. `rooms.ts`
4. `skulls.ts`, `sword.ts`, `crystal.ts`, `bell.ts`
5. `ambient.ts` (crows, chimney smoke)
6. `state.ts` (GameState + FinaleState types + instance)
7. last, `loop.ts` (60 Hz step + render loop)

Design decision: extracted modules get an explicit `GameCtx` object
(`{ state, world, phys, player, scene, sfx, … }`) rather than reaching back
into main.ts. Target: main.ts under ~800 lines, reduced to wiring + loop.

## Phase 2 — Split level.ts by concern

- `terrain.ts` — heightfield (`hAt`, `H`, `heights`, `originX/Z`), the part
  physics.ts consumes. Extract first; clearest interface.
- `structures/` — houses, keep, tower, bridge, via the existing Builder seam.
- `water.ts` — the mere, ripples, shore.

## Phase 3 — Data-heavy files (optional, only if they hurt)

- hero.ts: split mesh construction from HeroAnim pose tables
  (`hero-poses.ts` as a data file with no imports).
- textures.ts / people.ts / enemies.ts: split by theme only if we keep
  editing them. Big-but-stable files are cheap.

## Phase 4 — Architecture polish

- Move to `src/` with `src/world/`, `src/actors/`, `src/ui/`, `src/fx/`.
- Formalize `state.mode` as a discriminated union with transitions in one
  place.
- Revisit the two tsconfigs and serve.ts once main.ts is small.

## Rules

1. No behavior changes mixed with moves; fixes come after, in their own commit.
2. Keep the prose comments — they are the project's style and the extraction
   map.
3. Preserve the `window.game` console API documented in the README
   (`game.step`, `game.view`, `game.enemies`, …).
4. Stop condition: only refactor files we will touch again.
