# Refactor plan, round 4 — the engine layer

Round 3 (`refactor-plan-3.md`) built the constructs that had two consumers
and deferred the rest. Round 4 takes a fresh survey of all four packages, the
game, blank and the tools, re-checks every round-3 deferral, and moves what is
engine (not Hollowmere) down into the packages, with `examples/blank` as the
second consumer wherever it can be.

## Rules

1. **Byte-identical, strict.** Every refactor commit leaves the atlas,
   sprites, glTF pair, `level.json` / `level.glb` / `heights.bin`, the golden
   images and the scene fingerprint unchanged. A helper reproduces each
   site's float operation order; where sites differ, the differing operation
   is a parameter, or the site keeps its own maths. Seeded rng order is kept.
2. **The stop rule, engine-minded.** Code that is engine (no Hollowmere
   content in it) moves to a package even with one consumer today; blank
   adopts it in the same phase where it can.
3. Prose comments move with their code; `impact` before editing a symbol,
   `detect_changes` before committing; one mechanical change per commit.
4. Behaviour changes are their own commits, labelled **Behaviour**.

The gate, run before every commit:

```
bun run verify                                     # types, deps, glb, unit, biome
bun run bake && bun run bake:gltf && bun run bake:level
git diff --exit-code -- apps/*/assets packages/render/test/golden/assets
bun run render:golden && bun run smoke
bun run fingerprint                                # the actors, the AI, the HUD
```

### The scene fingerprint (new)

The bakes and the golden suite see the static world and the renderer; they
never saw the foes, the people, the knight's poses or the HUD. `bun run
fingerprint` boots each title with `Math.random` seeded (three's uuids draw
from their own stream, so a helper object does not shift the game's draws),
the clock faked and the animation frames driven by hand under a scripted
input (walks, swings, rolls, teleports to the graveyard, the courtyard, the
Grand Stair and the ridge), and every 30 frames hashes every scene drawn —
world matrices, geometry, materials and uniforms — with the game state and
the 2D canvases. `--save` records the baseline under `tools/.bake/`; a
plain run names the first print that differs. A 0.0001 change to one bat's
altitude fails it at the first print.

## Phase 0 — Behaviour fixes (each its own commit)

- Blank's captain passes `dash: 0`; `HeroAnim` reads `dash >= 0` as a roll,
  so the captain never marches.
- The bat's kind sets `r: 0.6`; the sword reads `K.rad ?? 0.5`.
- `Enemies.dawn` clears `foe.col` but leaves `foe.body`, unlike `kill`.
- `waveY` without `waterY` in `shell/render.ts` and `presentation/ripples.ts`
  (the class of `84f718a`; invisible while the level is 0).

## Phase 1 — Hygiene, types, package configuration

Core types declared once (`PointLight`, `RoomWindow`, `RoomDoor`, `Room`,
`HitDir`, `Prop`, `Person`, `Hero`, the area/bark shapes); loose `string`
states tightened; name clashes (`hangSign`/`hangingSign`, two `bridge`s, two
`GLOW`s, the world→shell `ease`); package.json peers and workspace specs,
render's export map and the psx door, `check-deps` over the tools.

## Phase 2 — Core primitives

`ring`/`turn`/`steps`; steering (`arriveVel`, `turnEase`, `yawRate`);
`Timed`, a strict `Timer`, `Timeline.ended`; `sweep` for transients;
`mixPose` over missing keys; the water wave as core data; frames, noise and
the stray generators; runtime's already-pure modules into core.

## Phase 3 — render and sim

Mesh shapes, decals, the dome, `bakedMesh`, a plain-triangle sink; the
texture split and the painter pen; psx's private constants
(`pointSample`, `psxTarget`, the Bayer table) and the frame graph's
`steps()`; sim's `body.ts` and `KinematicBody`.

## Phase 4 — runtime, the engine layer

`Site` with its props and chimneys, `solids`, the static layer; the rooms
kit (`fadeIds`, `roomRecord`, `pushLight`, `wallTorch`); combat
(`HitTarget`, `inArc`, `isKnockable`); `jointRig`, `restAnimState`, the
biped cloth and hero mesh helpers; flames and halos; notices, dialog,
`fitView`, `MenuFlow`, `Prefs`, `exposeGame`; audio.

## Phase 5 — Local refactors in the game

The big files along their seams (castle, houses, structures, furniture,
enemies, the people's painter, fish, player, the knight's model); the
arches, treads and slopes; `CASTLE_STONE`; `System` objects for the frame's
work list; the deps bags.

## Phase 6 — Tooling and tests

Harness `shootPage` and a `PORTS` table; the golden page kit; unit tests for
the pure modules.

## Progress

| Phase | Commit    | Change                                                                           |
| ----- | --------- | -------------------------------------------------------------------------------- |
| 6     | `11b182d` | `tools/fingerprint`: the seeded, scripted scene hash (the actors' identity)      |
| 0     | `80cab17` | blank's captain marches: `restAnimState` (behaviour change, blank only)          |
| 0     | `ee73615` | the bat's hit ring is `rad: 0.5`, the radius the sword always used               |
| 0     | `171733d` | foes `dropBody`: dawn's buried foes leave the physics world                      |
| 0     | `95efecc` | the under-water test and ripples read `World.waterY`                             |
| 1     | `0b681e3` | room records use core's `PointLight` / `RoomWindow` / `Room`                     |
| 1     | `54a5ca3` | the builders' `[x, y, z]` is `Point3`                                            |
| 1     | `c746125` | `HitDir` once (runtime), `Prop` is sim's, `Person` / `Hero` by name              |
| 1     | `0982de4` | HUD bark / area card by name; tree, shark, mode states typed                     |
| 1     | `fd3c61f` | name clashes: `gorgeBridge` / `towerBridge`, `signDecal`, `easeClamped`          |
| 1     | `bfaa1a5` | the build passes return their long names                                         |
| 1     | `79d4ac7` | package hygiene: peers, workspace specs, psx door, sim no-DOM, tools rule        |
| 2     | `3c6fe5e` | runtime's pure modules (feedback, modes, channels, poses, theme) move to core    |
| 2     | `1885de2` | `math/ring.ts`: `ringAngle`, `turn`, `steps`                                     |
| 2     | `6622a24` | `motion/steer.ts`: `arriveVel`, `turnEase`, `yawRate`                            |
| 2     | `3af58c5` | `Timer` drawn periods and strict mode, at 7 countdowns; `fingerprint --no-state` |
| 2     | `a8c426d` | `Timeline.started` / `.ended` replace the finale's -1 / 1e9 reads                |
| 2     | `107ffca` | `time/timed.ts`: `Timed<S>`, `enter`                                             |
| 2     | `c466e24` | `fx/sweep.ts` over 7 transient loops                                             |
| 2     | `7773301` | `easePose` under `mixPose`; the foe, wing, guard and attack blends               |
| 2     | `80b9ba9` | `env/wave.ts`: `WATER_WAVE`, `waveSum`, the shader guard test                    |
| 2     | `d4d2fba` | `frames.ts`, `noise.ts`, `parkMiller`, `sinStream` into core                     |
| 3     | `f1b5d73` | `sim/body.ts`: `rot`, `asRotation`, `followAt`; `breakPot` dropped               |
| 3     | `6d40465` | `mesh/shapes.ts`, `mesh/decal.ts`, `mesh/dome.ts` into render                    |
| 3     | `e4efdc8` | `mesh/tris.ts`: `trisGeometry` (foes, fish, knight, people)                      |
| 3     | `ec02fbc` | `bakedMesh`, `openSky` (far lands, tower layers, blank's field)                  |
| 3     | `a35b593` | texture `atlas.ts` / `sprites.ts`; `pen.ts` (fish skins, blank's grass)          |
| 3     | `5bdbf01` | psx `core/dither.ts`, `core/texels.ts` (`pointSample`, `psxTarget`)              |
| 3     | `4213b48` | `PSXFrame.steps()`, `buildGlPasses`, the tsl extras record                       |
| 4     | `502166c` | `world/site.ts`: `Site` moves down with its props and chimneys                   |
| 4     | `af423e9` | `solids(mesh, world, defaults)` for castle, bridge and hall                      |
| 4     | `5b76cf7` | `world/static-layer.ts`: `fileLayer`, `bakeLayer` (both level paths, blank)      |
| 4     | `ceba62f` | `TowerDeps` / `FarCtx` as `Pick<Site, ...>`                                      |
| 4     | `8704c5d` | `rooms/kit.ts`: `fadeIds`, `fadeAll`, `pushLight`, `wallTorch`                   |
| 4     | `09cada6` | `combat/hit.ts`: `HitTarget`, `HitSource`, `inArc`, `isKnockable`                |
| 4     | `7619dd5` | `rig/joints.ts`: `jointRig` (enemies, people, skulls)                            |
| 4     | `94eb7e5` | `bipedScarf` / `bipedCloak`; `hero/mesh.ts` (knight kit, blank's captain)        |
| 4     | `5f443ae` | `fx/glow.ts`: `flameCards`, `halo`                                               |
| 4     | `5a601e6` | `ui/notices.ts`: `showToast`, `showIfIdle`, `tickNotice` (app, blank's places)   |
| 4     | `00e11d1` | `ui/dialog.ts`: `pages`, `openDialog`, `advanceDialog`                           |
| 4     | `c69054d` | `shell/page.ts`, `menu-flow.ts`, `settings.ts` (blank fits and exposes)          |
| 4     | `85bc83d` | audio `startNoiseBed`, `strikeBell(..., when)`                                   |
| 5     | `0c2630f` | `fish.ts` splits: `fish-skin`, `fish-model`, `fish-shark`                        |
| 5     | `08b99d5` | `player.ts` splits: `player-types`, `player-swing`, `player-picture`             |
| 5     | `f7f7264` | `enemies.ts` splits: `build`, `walker-brain`, `bat-brain`, `posing`              |
| 5     | `3630408` | people `paint.ts`: `PersonPen`, `paint-face` / `-torso` / `-lower`, `umbrella`   |
| 5     | `5e173cf` | `knight-model.ts`: `knight-body`, `knight-helm` (one helm frame, eyes too)       |
| 5     | `dfa46b5` | castle: `castleBase` context; curtain, towers, gates, court, stair modules       |
| 5     | `fcb9b4c` | `house-enterable.ts`, `house-furnish.ts` out of `houses.ts`                      |
| 5     | `433d9a3` | `structures.ts` becomes `walls`, `roofs`, `arches`, `house`                      |
| 5     | `5d05457` | `hollowmere/boat.ts`; `millSails` in `mill.ts`                                   |
| 5     | `a33f74a` | `lamps`, `nature`, `masonry`; `CASTLE_STONE` (20 sites); `deco` via `deco2`      |
| 5     | `8c82f11` | `archSpandrels` axis / centre (the west gate); `archFan` (approach, door)        |
| 5     | `1dd473a` | `treads(flight)`, `slopeAt(flight, z)`                                           |
| 5     | `240b9b0` | `FOUNTAIN` (the square, the dawn crystal); the rim reuses `rimPoint`             |
| 5     | `b4e8f3f` | `NPC_YAW` content for both build paths                                           |
| 5     | `60c7342` | villagers `standAt` / `enlist`                                                   |
| 5     | `df5a65a` | `foeCenter`, `placeFoe` replace the `void this.list` methods                     |
| 5     | `a773ea8` | the shell builders take `Game`; the deps bags go; systems over `game`            |
| 5     | `a534d16` | `ui/hud-types.ts`; `presentation/score.ts`                                       |
| 5     | `566f950` | stale `.js` / `engine/` / `game/` references in comments                         |
| 6     | `23b1f76` | harness `shootPage`, `PORTS` (all six tools)                                     |
| 6     | `bcdbbd0` | golden page kit: `T`, `checker`, `reporter`                                      |
| 6     | `5b11af9` | unit tests: core, mesh builder, psx round trip, sim, harness, hero mesh          |

### Deferred

- `psx/adapters/png.ts` stays a published render entry: it is the Node-side
  PNG encoder (zlib) the texture bake runs outside the browser, so it can't
  sit behind the browser door. check-deps leaves the adapters open.
- The hero's `idleT` stays a plain idle clock: it isn't a state machine,
  so `Timed` doesn't fit it.
- The shark's retreat-to-patrol switch keeps its state clock running
  (patrol never reads it), so it doesn't `enter()`.
- The props' fell-out-of-the-world loop isn't a `sweep`: `remove()`
  splices by `indexOf` itself.
- `mixPose` keeps its `weight <= 0` early out and clamp; the enemy blend
  can run at u = 0, so the shared piece is `easePose` beneath it.
- `BuiltFire` stays: it narrows `dir`, so it isn't a duplicate of
  runtime's fire type.
- `KinematicBody` became the smaller `followAt(body, pos, lift)`: the mover
  and the villagers share it, but the thrall adds its lift in a different
  float order, so it keeps its own line.
- The enemy page's `disc` stays local: it tests `r * r` with no `+ 0.3` and
  doesn't wrap, so the pen's disc would paint different pixels.
- Blank's grass takes the snapped painter, not the wrapping pen: wrapping
  would add pixels at the tile edge.
- The fingerprint baseline was re-saved at `7911b9f`: frame 180's scene
  hash drifted on the old commit too (the environment, not the code), and
  HEAD was identical against the new baseline.
- `roomRecord` stays per site: the room records go out as JSON that the
  level bake checks byte for byte, and each site writes its keys in its own
  order.
- Blank has no lights, rooms, combat, fires, dialogue or sound, so the rooms
  kit, `HitSource`, `flameCards`, `ui/dialog.ts`, `MenuFlow`, `Prefs` and the
  audio beds have the game as their only consumer for now; its reply line
  is a timed notice, not a paged talk.
- `fitView` takes the title's own `layout` function: the touch controls can
  call it from their constructor, before any value returned by `fitView`
  would exist.
- Blank has no dialogue, menus, audio or combat, so `MenuFlow`, the audio
  beds and `HitSource` stay game-only; its reply line stays a timed notice.
- The knight's eyes share the helm frame's `quad`: one frame for the helm,
  the crest and the eyes.
- `archSpandrels`' `centre` defaults to `-0`, not `0`: `-0 + x` is `x` for
  every float, so a crown at `-0` keeps its sign bit and the level bake
  stays byte-identical.
- `archFan` takes the half-round fan only; the approach's and the door's
  soffits differ (stone patches against a timber one, different UVs) and
  stay with their sites.
- The frame's systems carry no `when` gate: each also runs under the title
  card and the finale, and the jobs that care (the skulls) read `playing`
  themselves. The builders read the `Game` object main.ts builds once; none
  of its fields is reassigned, so reading late equals destructuring early.
- `Hud` and `Sfx` stay whole classes: the game's screens subclass `Hud`, and
  every effect is called as `sfx.x()`. Their seams are the state shapes and
  the score data, which moved.
- The tests check pure modules against oracles (native operators,
  mulberry32, the triangle pair) and against real Rapier worlds; `shootPage`
  needs Chrome, so the golden and bake runs remain its test.
- `heroQuad` is two `heroTri` calls by construction; the test pins that
  contract so blank's quads and the knight's pairs can't drift apart.
