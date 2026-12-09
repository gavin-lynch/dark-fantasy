# Refactor plan, round 3 — emergent constructs

Rounds 1–2 (`refactor-plan.md`, `engine-split-plan.md`) split the files and
drew the package line. What is left is not copy-paste (jscpd: 0.4% of lines,
17 small clones) but the same idea built three to five times under different
names, and package machinery the game builds its own copy of beside.

## Rules

1. **Byte-identical.** Every refactor commit leaves the baked atlas, sprites,
   glTF pair and compiled level byte-for-byte unchanged, the golden suite
   green and both titles booting. Seeded rng call order is preserved. A
   visual or behavioural change is its own commit, named as such.
2. **The stop rule stands.** A shared construct needs two real consumers:
   another actor family, another structure, or `examples/blank`. Items that
   fail it are listed as deferred, not built.
3. **Keep the lab content** in `people/` (street outfits, umbrella, phone,
   smoke). It is unused by Hollowmere, but stays.
4. One mechanical change per commit; prose comments are kept and moved with
   their code; `impact` before editing a symbol, `detect_changes` before
   committing.

The gate, run before every commit:

```
bun run verify                                     # types, deps, glb, unit, biome
bun run bake && bun run bake:gltf && bun run bake:level
git diff --exit-code -- apps/*/assets packages/render/test/golden/assets
bun run render:golden && bun run smoke
```

## Phase 1 — Hygiene

- Leftover untracked `packages/engine/`, `packages/kit/` removed from disk.
- Types declared twice: enemy `Pose` = core `PoseMap`; `FireSpot` ×3;
  `Vec3` ×3 in the game; `world/shared/types.ts` re-declaring builder's
  `PatchOpts`/`BoxOpts`/`PrismOpts`/`Hint`; runtime `rooms.ts` re-declaring
  core's `Room`/`RoomDoor`; `DoorSpec` ⊂ `RoomDoor`; runtime rig's tuple
  `Vec3` colliding with core's name.
- `rng` (and its bit helpers) move from `render/psx/authoring` to
  `core/math`, render re-exports.
- Collision flags (`solid`/`cast`/`house`) leave render's `BoxOpts`.
- Stale names: render README ("lopoly"), comments naming `@df/kit`/engine.
- Content imports pointing the wrong way: `content/` importing `KEEP_Y`
  from `world/`, `FoeEntry` from `shell/`.

## Phase 2 — Small constructs, and adopting the ones that exist

- `Timer` and `decay` (core) at the ~20 hand-written countdown/decay sites.
- Steering in `core/motion`: capped turn, arrive, wander-near-home, leash
  (enemies, fish, villagers, `Waypath`).
- A timed state machine (foes, the shark, trees).
- Local frames in `core/math`: origin + yaw → world, face tables s/n/e/w
  (builder, structures, houses, tower, castle, furniture).
- Placement iterators `ring` / `along` (castle, hall, tower, far, bridge).
- HUD notices: toast/area/bark/caption/banner as one channel with its own
  ttl (eight writer modules; blank's place card).
- Story progress instead of the `-1` / `1e9` sentinel of `finale.t()`.

## Phase 3 — The world vocabulary

- `Solid`: one call emits geometry and its collider (≈100 pairs, five local
  `cast` helpers). Lives in runtime (render and sim never meet below it).
- One build context for every structure (three shapes today).
- Then the families, each 3–5 copies today: pointed/round arch, wall with
  openings + fade ids + room records, crenellation runs, stair flights and
  sloped parapets, lathe stacks (turrets, basins), gable roofs with a
  detail level, fixtures (wall torch, candle, lantern).
- Split `level.ts` and `tower.ts` along their concern seams; placements
  (village houses, props, lamps, rocks, spots) become content tables.

## Phase 4 — The character pipeline

Enemies, people and the knight each build: atlas page → painter → loft/box
geometry → joint tree → pose map → per-frame animation.

- One page/region type and one UV function (five copies today).
- A joint rig + pose applier with a per-rig channel spec (hero vs enemy
  conventions differ: `body.x` position vs lean, mirrored signs).
- A shared sine walk (enemies, people).
- A mesh part kit: ring, loft, box, tri, into plain or skinned sinks.
- A painter pen in `render/texture` and the idioms the painters share
  (mottle, bevel block, courses, crack walk, torn hem, strands).
- `HeroShape` carries the knight's cloth, springs and idles as data, sword
  optional — `examples/blank` stops stubbing a plume and a sword.

## Phase 5 — The shell

- One `System` update signature over core's `Scheduler` (≈20 update
  methods, five names for it), mode gates through `when`.
- A transient scene-object pool (seven age/remove/splice loops).
- Camera shots (title orbit, finale dolly, pause orbit, debug).
- One settings table for keys, the pause page and tap hit-tests.
- HUD and touch share their pixel art (glyphs, panels, keycaps, text).
- Input legends and prompts derived from the binding map.
- A game context replacing the ~15 overlapping deps bags — decided at the
  start of the phase against the stop rule (one game consumes it).

## Phase 6 — Packages and tooling

- Harness: `runBake`, page template, reporter script, `chromeNoise` options
  (four tools and golden copy them).
- One water wave definition for sim and shader.
- Grid cloth (links, normals) shared by hero cloth and banners.
- Seams in the large package files: touch.ts, hero/anim.ts, props.ts,
  passes/graph.ts (last — golden-sensitive).
- Unit tests for the pure modules (sim collision, verlet, framing, feedback,
  mode stack, touch routing, harness helpers).

## Found along the way — behaviour changes, not in refactor commits

Each fixed in its own commit, labelled as a behaviour change.

- `98e7856` Hit-stop counted down in float seconds, so a stop of exactly n
  frames (the sword's 0.05 s at 60 Hz) froze n + 1: 0.05 − 3/60 leaves 7e-18.
  Residue under 1e-6 now ends the stop.
- `84f718a` Buoyancy ignored `World.waterY` (invisible while it is 0, as in
  both titles); `buoy` and the float cut-offs now read it.
- `ac752bf` Particle and ember materials were created per spawn and never
  disposed. A spray's material goes with its last bit; embers share two.
- `4e42613` `TILE_CACHE` went stale if the atlas was laid out twice; the
  cache lives beside the layout (`cachedTileUV`) and `layoutAtlas` clears it.
- `0be8ff3` Render example pages' import maps lacked `three/webgpu` and
  `three/tsl`, so all four pages failed to load; `bun run deps` now holds
  their three entries to `importmap.json`.
- `7f32f2a` The 15-bit setting's toast ("15-BIT DITHER") had drifted from its
  System page row ("15-BIT + DITHER"); it now reads the row.
- Region cards: already fixed on 2026-12-03 (roadmap: `y0` is an optional
  floor line); the note was carried over stale. `contracts.test.ts` pins it.

## Progress

| Phase | Commit    | Change                                                                                                                 |
| ----- | --------- | ---------------------------------------------------------------------------------------------------------------------- |
| 1     | `33dff0d` | Enemy `Pose` is core's `PoseMap`                                                                                       |
| 1     | `8b75f2a` | Level `BoxOpts` = mesh + collider options; `FireSpot`/`Vec3` declared once; collision flags out of render's `BoxOpts`  |
| 1     | `44b7110` | Runtime `Room`/`RoomDoor` are core's; `DoorSpec` picks from `RoomDoor`                                                 |
| 1     | `60b1233` | The rig's bone tuple is `Tuple3`                                                                                       |
| 1     | `26755c4` | Seeded `rng` in `core/math` (psx keeps a standalone copy, a test holds the two streams equal)                          |
| 1     | `7ca3918` | `KEEP_Y` in `content/heights.ts`; `FoeEntry` beside the enemies                                                        |
| 1     | `56147df` | Stale package names in the README and comments                                                                         |
| 2     | `c9af773` | `decay` at 17 hand-written sites                                                                                       |
| 2     | `82ad992` | `turnAt`: the capped turn (foes ×2, the shark)                                                                         |
| 3     | `6cf6bd9` | `solidBox` in runtime (25 adjacent identical mesh + collider pairs)                                                    |
| 3     | `bfd9388` | `level.ts`'s code build split into `hollowmere/` passes over a `Site`; `WATER_Y` in `content/heights.ts`               |
| 3     | `8353a7a` | `tower.ts` split into its frame and approach / shell / interior passes                                                 |
| 2     | `d23017a` | `rectFaces`: a rectangle's s/n/e/w wall frames (houses, structures)                                                    |
| 4     | `cf4aa3a` | `BIPED_BONES` / `BIPED_INDEX` in the runtime rig; render `pageUV(size)` (the knight and blank's walker)                |
| 6     | `245d773` | Harness `modulePage`; `chromeNoise` takes a line count and an ignore list (three bakes)                                |
| 6     | `244eaf9` | `toAuthoredSlots` beside its inverse `renameAuthoredSlots` (two export pages)                                          |
| 2     | `0273504` | Castle, hall, bridge, grand stair and graveyard take the `Site`                                                        |
| 2     | `4b9347b` | `TowerDeps`: the tower stages read builders, decals, world and fires off one frame                                     |
| 2     | `1576e58` | `signBoard(pen)` under the fish, bread and tankard signs                                                               |
| 2     | `d7b39d9` | `archSpandrels` (the keep gate, the hall door, the grand stair)                                                        |
| 4     | `9a1d3d4` | `Builder.lathe` (the runtime pot, the pumpkin, the urn)                                                                |
| 1     | `d69c525` | `far/bearer` on core `lerp3`                                                                                           |
| 4     | `8938b9d` | `makeVillager` (four villager sites and the keep ghost)                                                                |
| 2     | `18215a7` | `pathDist` through `segDist`                                                                                           |
| 6     | `b43e648` | `clothMesh`: the ribbon and the grid share their mesh setup                                                            |
| 6     | `4c6519e` | The cloak grid's UVs through `pageUV`                                                                                  |
| 4     | `d392a67` | `turnedCorners` (`rbox`, the knight kit's `box`)                                                                       |
| 2     | `23162f0` | Drop the dead `_tree` / `_deadTree`                                                                                    |
| 2     | `c8ad7cb` | Drop the dead `_pine`                                                                                                  |
| 5     | `cfc7b40` | `ui/pixel.ts`: the face glyph, its colours and the framed panel, shared by `Hud` and `Touch`                           |
| 5     | `4157cb8` | `Hud.sprite` (heart, skull) and `Hud.ironFrame` (life embers, soul meter)                                              |
| 4     | `5fddc87` | `limbs(LimbSpec)` for the thrall and brute arm and leg chains                                                          |
| 2     | `4355095` | `lanternGlass` (lamp post, door lamp, bakery, stall, graveyard)                                                        |
| 2     | `e83fb2b` | `snapPainter` (the banner, the enemy page)                                                                             |
| 2     | `9d47585` | The house door step is a `solidBox`                                                                                    |
| 5     | `419b13f` | `Game` (`shell/game.ts`): render, frame systems, step and `window.game` take `Pick<Game, ...>`; main builds one object |
| 5     | `3cf043c` | One `Setting[]` for the number keys, the System page rows and the tap hit-test                                         |
| 4     | `2d13503` | `legGait` in core pose maths: the foes' and the people's sine-walk legs                                                |
| 4     | `4b3b8f0` | The people's loft and small parts through `pageUV` (the last copies)                                                   |
| 4     | `ec25ee1` | `HeroShape.cloth` (`HeroCloth`): scarf, plume and cloak as the shape's data; `ra` / `rb` gone                          |
| 4     | `63d7b43` | **Behaviour:** blank's captain hangs no plume (three invisible ribbons fewer)                                          |
| 6     | `21b12c8` | Unit tests: collision, verlet, framing, `legGait`, mode stack, feedback, harness helpers, `pageUV` (98 tests)          |
| 6     | `7b7f869` | `ui/touch-art.ts`: the touch controls' pixel art out of `touch.ts` (880 → 572 lines)                                   |
| 6     | `7070b2b` | `hero/channels.ts` (the pose contract) and `hero/poses.ts` (the free pose builders) out of `anim.ts`                   |
| 6     | `158bfef` | `props/rigging.ts`: rope bridge, hanging sign, moored boat, rope lines; `Props` methods delegate                       |
| 6     | `495f196` | `passes/layout.ts`: `fitView` (tested) and `glowTarget`; one quantise-uniform write in `PSXFrame`                      |
| 6     | `fe97c7f` | Harness `bakePage`: the glTF and level bakes' server, page run and failure report                                      |

### Deferred (fail byte-identity or the stop rule as they stand)

- **`Timer` adoption.** `Timer` fires at `t <= 0`; the hand-written sites
  fire at `t < 0`, the banner resets only conditionally, the blink reads `.t`
  after firing. Adopting it changes behaviour — a separate commit if wanted.
- **Arrive / wander / leash.** The copies differ in their edge cases
  (`gap > 0.05` vs `gap || 1`) and constants; one helper changes some of them.
- **One arch.** The spandrels of the three openings centred on x = 0 (the
  keep's gate, the hall door, the pilgrim gate) are one `archSpandrels`. The
  other arches stay: the rise is computed in one copy and written as 2.1 in
  another (they differ in the last bit), a centre offset turns `-0` into
  `+0`, and the UV divisors differ.
- **The local `cast` helpers** (castle, hall, bridge). Their tile sets, scale
  defaults and collider flags differ, and the castle's passes `house: null`
  where the others leave it out (`level.json` can tell them apart).
- **`solidBox` beyond adjacent pairs.** The other mesh/collider pairs differ
  in extent or are split by other code; folding them moves geometry.
- **`ring` / `along`.** The copies write the angle three ways — `(k·π)/4`,
  `(i/n)·2π`, `((i+0.5)/n)·2π` — which differ in the last bit; one iterator
  moves vertices, and the sites that already agree would save a line each.
- **One water wave.** psx is walled (imports nothing) and sim never meets
  render, so no module can hold the wave for both; a guard test needs the
  vertex shader composed, which the public `mat()` only does with a WebGL
  context. The copies are `sim/water.ts` `waveY` and the psx `wave` chunk.
- **A transients pool.** The loops remove mid-step with follow-on logic: the
  finale bursts when the last spark is spliced, embers remove from two
  branches and use the index as a bob phase. A shared sweep either reorders
  those or needs a callback per branch; the plain loop reads better.
- **A `mottle` painter** (fill, then N random discs from a palette). Tried
  and reverted: eight positional arguments, which the formatter spreads one
  per line, so no site got shorter.
- **A geometry-from-arrays helper.** The level dome, fish, gem and crystal
  each set a different attribute set in a different order (the GLB bake
  reads that order); a helper would need the order as an argument.
- **`bush` / `reeds`, `fbm` / `ridge`, the rock rings.** Pairs that differ in
  most of their constants or in the loop body; a shared function would take
  as many parameters as it has lines.
- **The deps-bag destructures** (`main.ts` with `debug.ts` and `systems.ts`).
  They wait on the Phase 5 `GameContext` decision.
- **Phase 5, decided.** The game context is `Game`, a type and not a
  container: the shell's four builders take `Pick<Game, ...>`; constructors
  in `actors/` and `world/` keep their own narrow deps so they never import
  the shell. `System` and `Scheduler` already exist in core and carry the
  frame's work list; the sim step stays a hand-written sequence (its event
  drains and blade sampling sit between the updates, which a scheduler would
  hide).
- **Camera shots.** The title orbit, pause orbit, finale dolly and debug view
  are four different two-line placements, one consumer each.
- **Legends from the binding map.** The pause page's wording ("JUMP / CLIMB",
  "ROLL (DODGES) / DIVE", "SWORD (CLICK x3)") is copy, not derivable from the
  map; only the glyph letters are, which saves nothing.
- **One pose applier.** The knight's applier mirrors the side channels' signs,
  scales the body from `sq` and reads `body.x` as a position; the foes' blends
  inside its loop and reads `body.x` as a lean. They share no lines; a
  channel spec covering both is longer than the two.
- **One mesh part kit.** The people's loft is indexed rings with an angle
  window; the knight's is skinned triangles round a band centroid. A kit
  over both would be a switch between them.
- **Phase 3's remaining families.** Surveyed after `solidBox`, the `Site`,
  `archSpandrels`, `Builder.lathe` and `lanternGlass`:
  - _Crenellations_ (the castle's edge, the gatehouse, the bridge): step,
    extent, axis and run limits all differ; a helper is a `for` loop around
    a site-specific `cast`, like `ring` / `along`.
  - _Stair flights_ (the grand stair, the castle stair, the mill): different
    axes, and height accumulates as `y += rise` in one and `y0 + (k+1)·rise`
    in another, which differ in the last bit.
  - _Gable roofs with a detail level_: `gable` and `farGable` build different
    geometry. `farGable`'s z branch mirrors its x branch with the vertex
    order reversed (the axis swap flips the winding); one function of ~50
    lines, no second consumer.
  - _Wall torches_ (the castle gate, the west gate, the hall door, the grand
    stair): only the light's colour is shared; the bracket, flame and light
    offsets are per site.
  - _One build context_: `Site` (level builders, world, rng), `TowerDeps`
    (inside/outside builders, fires) and `House` (a per-house wall record)
    are different shapes; merging them renames fields for no consumer.
  - _Placements as content tables_: done where a second reader exists
    (`REGIONS` with the level bake, `TREE_SPOTS` with the live trees); the
    rest have one reader each.
- **Grid cloth shared by the cloak and the banners.** The banner solves a
  precomputed flat link list (stretch, shear, bend, with stiffness) through
  `solveLinks`; the cloak relaxes `Vector3` points in place in a fixed
  Gauss-Seidel order with pin weights and no bend links. One solver changes
  the order, so the pixels move. The mesh setup is already shared (`clothMesh`).
- **`PSXFrame` beyond `layout.ts`.** The constructor and `buildTslPasses`
  write the same fields (some through readonly casts) per backend; splitting
  them moves state ownership on the golden path for no second consumer.
- **The texture bake on `bakePage`.** It shoots several pages through one
  server with its own retry loop; only the glTF and level bakes run one page.
- **An optional sword.** It would put null checks on the knight's path (the
  trail, the hilt, the step's blade) to save blank a three-line stub.
