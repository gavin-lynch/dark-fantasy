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
