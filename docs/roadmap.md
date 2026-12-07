# Roadmap

**Living queue — update it when items land, get added, or change order.**
The design rationale lives in [psx-engine-design.md](./psx-engine-design.md);
this file is only _what, in what order, and how we'll know it's done_.

## Done (milestones, not a diary)

- **Phase 1 — the migration (2026-12-03):** lopoly absorbed both codebases;
  `src/engine/ps1.ts` is a thin adapter; the game boots, plays, and renders
  through lopoly. Acceptance bar met with byte proofs, not eyeballs:
  golden pair one (cube, lopoly vs three-psx, 307200 px, 0 diff), pair two
  (frame graph, 215680 px, 0 diff), pair three (game adapter vs the
  pre-adapter engine vendored from git, 76800 px, 0 diff).
- **Region cards (2026-12-03):** all eight fire (`y0` is an optional floor
  line, not a membership test); browser-verified live.
- **Roadmap item 1 — texture bake (2026-12-03):** `bun run bake` paints the
  atlas through the game's own `makeAtlas` and files it as
  `assets/textures/atlas.png`; the decode matches the canvas byte for byte,
  golden pair four matches it through the GPU, and the game boots from the
  file (`loadWorld` prefers `spec.atlasFile`, falls back to painting). The
  atlas lands **truecolour** — every tile carries its own 16-colour CLUT, so
  the whole page exceeds a 256-entry palette; per-tile indexed PNGs would be
  the purist artefact, the pixels are exact either way.
- **Roadmap item 2 — applyToGLTF (2026-12-03):** the name-flag rebind grew
  the game model (`prelit`/`tile`/`fade`/`half`/`add`/`sub` as whole `_`
  tokens, three-psx's `unlit`/`nofog`/`cutout` kept); authored attributes
  ride documented glTF slots — **every TEXCOORD a VEC2** (tile offset +
  size in TEXCOORD_1/2, fade padded in TEXCOORD_3, the prelit bake in
  COLOR_0), because Blender's importer assumes vec2 and crashes on vec4;
  `tools/check-glb.ts` (in verify) enforces it and `applyToGLTF` stitches
  the window back.
  `tools/bake-gltf.ts` exports the authored scene (GLTFExporter, in-page,
  deterministic bytes); golden pair five proves the loaded + rebound file
  renders byte-identical to the code oracle (76,800 px).
  - **Roadmap item 3 — level export (2026-12-03):** `bun run bake:level`
    runs the real `buildLevel` (forced code path) and files the static
    layer: six meshes → `level.glb` (materials deduped by identity with
    their MatOpts in extras; attributes on the documented slots), the
    world's data half → `level.json`, the height grid → `heights.bin`.
    The game boots its static layer from those files (`loadCompiledMeshes`
    with fallback to the code build); golden pair six is byte-identical
    (76,800 px) and the census draws the whole valley. Artifacts are
    deterministic across runs (sha-verified). Honest boundary: the
    builders still RUN (collision, rooms, dynamic content come from them);
    what the files replace is the expensive half — the bake and the
    geometry upload.
  - **Textures embedded in the glbs (2026-12-03):** both authored files
    now carry their base-colour texture inside the GLB binary chunk (PNG,
    lossless) — `level.glb` the served atlas (Blender opens the valley
    textured), `glbpair.glb` its 64×64 checker page (the paint lifted to
    `glb-scene.ts` `pageTex()`, so oracle and bake share one source).
    `applyToGLTF` normalises every sampled map to the PSX contract
    (nearest, no mips, raw texels) since a loader's texture arrives
    tagged sRGB; the runtime level path keeps binding the served PNG and
    ignores the embedded copy. `tools/check-glb.ts` (verify) now demands
    every material be textured; pair five proves the embedded-map round
    trip byte-identical. (The harness note here — budgetless `lvlfile` —
    later became suite-wide; see round two below.)
- **Sprite bake round two (2026-12-03):** the named-sprite registry
  (`defineSprite`/`spriteTex` in engine/textures.ts) files the game's other
  deterministic paints: enemy page (indexed, 5.4 KB), three fish skins, the
  banner — each a real PNG under `assets/textures/sprites/`, each proven by
  the bake decoding back to its canvas byte for byte, and golden pair seven
  binding it at the GPU: five unlit quads sampling paint-vs-file,
  76,800 px identical, with a meta count (5 from files, 0 from paint) so a
  silent fallback cannot pass. The rune circle is deliberately **not
  baked**: its antialiased paint has 2,380 partial-alpha pixels, a canvas
  texture reaches the GPU premultiplied while a PNG is straight, so no
  file could render it identically — the bake refuses it every run and the
  site keeps painting. Boot loads the manifest (`spec.spritesFile`) with
  the usual silent fallback. Two harness races closed on the way:
  `--virtual-time-budget` races `createImageBitmap` completions (internal
  tasks, not pending network) and can end a page mid-decode — all bake and
  golden pages now run without it; and an unread stderr pipe (Chrome's
  display spam) can wedge a headless page at 64 KB — all tool Chrome
  launches now drain stderr and hold a profile per page.
  - **The honest tail:** people pages (seven 128×128 villager paints, keyed
    by hardcoded seed inside `makePerson`) and the umbrella set (eight
    16×8 module constants) are registrable sprites too, but their painters
    are entangled with look-derivation and module-init timing; they move
    when item 3b refactors the builders, not before.
- **Roadmap item 3b — idle builders (2026-12-03):** the compiled load now
  happens BEFORE the build sequence; when the files serve, the six static
  builders are constructed `idle` — `vert()` (the one write choke point of
  `Builder`) returns without pushing, so a thousand lines of build calls
  run purely for their side effects: collision, rooms, doors, lights,
  fires, props, anchors all register, no geometry accumulates. Read-backs
  (`wheel`'s vertex reorder, which reads `B.count`/`B.positions`) no-op
  naturally — nothing was emitted to reorder. Golden pair six stays
  byte-identical with the builders idle (76,800 px — the acceptance), and
  the boot-time number the item asked for, measured by the harness's own
  pages in the same run: **509 ms built in code → 163 ms from files**
  (3.1×, file fetch and 16.6 MB parse included). Live boot verified: the
  village, props and HUD all present. What 3b did NOT do: full file-sourced
  boot (`parseWorldState`) — still gated on moving doors/fires/props
  registration into data (new item 3c), and with it the people/umbrella
  sprite bakes; the analytic `W.ground` question stays open until then.
- **Roadmap item 3c — data boot (2026-12-03):** `buildLevel` forks: when
  the glb AND the content graph serve, `codeBuild` never runs — the world
  is `parseWorldState` (collision, rooms, doors, lights, heights from
  files), the static meshes are the glb's, and the content graph becomes
  the live registries (props, chimneys) and placement arrays (fires,
  trees, signs, gem spots, hub, bell, NPC anchors). The one thing that
  stays code's is the wizard tower's mechanism: `wizardTower` runs
  against a SCRATCH world seeded with the file's heights — it reads the
  same ground, its books land nowhere, its emission is idle — and its
  room record is grafted from the file so the fade ids main.js queries
  (16..20) are the ones the baked geometry carries. The harness now
  proves WHICH path drew: `lvlfile: level built via data`, `lvlcode:
  level built via code`, pair six byte-identical between them (76,800
  px). Boot: **531 ms → 85 ms (6.2×)**, fetch and parse included; live
  boot zero errors; the bake re-run is byte-identical (the tree-spot
  arrays lifted to module data as part of the same change).
- **Roadmap item 3d — people pages and umbrellas bake (2026-12-03):**
  the assets arc's last tail. The eight umbrella canopy paints (clear +
  seven colours, 16×8) left their module constants for registered
  sprites, asked lazily inside `umbUse` so the manifest load always wins
  the race. The six named people — baker, fisher, digger, warden,
  wizard, ghost (the roadmap said seven; six is what the game has) —
  moved their identity (seed + look options) into `VILLAGERS` module
  data, the look pipeline was split out as `deriveLook` so the bake runs
  it without a scene, and each page (128×128) is a registered sprite:
  `makePerson` paints always (so `r` advances identically) and swaps in
  the file's texture when `spriteIsBaked` says it served. All 14 decode
  byte-identical, zero partial-alpha px — no seeded villager rolled the
  glasses `strokeRect` (the one antialiased path in the painter). Pair
  seven grew to 19 sprites and the harness's row-of-quads layout was
  fixed to a 5-wide grid: at the old single row, sprites past ~3 sat
  outside the camera frustum — the umbrella pixels had been compared by
  nothing. The census (3580 colours) says the village still draws for
  real; live boot zero errors.
- **Roadmap item 4 — TSL spike / D2 gate (2026-12-03):** the three
  hardest game-model chunks — the affine `uv·w` varying (with the runtime
  `uAffine` switch and the perspective `vUvP` fallback), per-vertex GTE
  lighting (3 dir lights, the sun scaled by `uSunK`, the ambient floor,
  the degenerate-normal guard, lit+fog repacked with `w`), and FADE's
  `flat`-interpolated ordered-dither — plus the affineLight path's binary
  vertex snap, ported to three's TSL as a `MeshBasicNodeMaterial` driven
  entirely by node graphs (no shader string). The spike lives in
  `lopoly/spike/tsl/` (`tsl-material.ts` the port, `spike.ts` the
  three-way harness, `debug.ts` the four-variant triage page), gated by
  the same headless-Chrome pixel-parity discipline as the golden pairs.
  **Verdict: `@psx/tsl` is a backend.** On the same WebGL2 GPU the TSL
  port is **byte-identical** to the GLSL composer (0/307200 px); on
  native WebGPU it renders with a **55/307200 px (0.018%) max-delta-136**
  raster-backend delta (edge tiebreaks, orientation correct). Three API
  facts the real adapter must honour, each found the hard way: uniform
  arrays pack floats one-per-`vec4` slot, so the element read is the
  node's own `.element(i)` (padding-aware) not the generic `element()`
  proxy; the `.mix(other, ratio)` chain rotates its arguments — the free
  `mix(color, fog, t)` is the honest spelling; and TSL's `screenCoordinate`
  is the WebGPU y-down convention, so the dither table (indexed by the
  GLSL chunks' y-up `gl_FragCoord`) needs a `viewportSize.y −` flip that
  is identical on both builders.
- **Roadmap item 5 — look presets as data (D5) (2026-12-03):** the
  picture's knobs left the code they were hardcoded in and became the
  `LOOKS` table (`lopoly/src/presets/looks.ts`): a `Look` record composes the
  CRT blit constants (the 9-value `CRT` object moved here from frame.ts,
  re-exported where it always was), the switches (low-res size, quantise,
  CRT on/off), the context's snap/affine/wobble settings, and the fog's
  depth SHAPE (colour stays scene weather). Three named looks ship:
  `period` (hardware faithful: 320×240, 15-bit dither, snap, affine,
  plain linear fog, no CRT dressing), `hollowmere` (the shipped game —
  every value exactly what the code hardcoded before the table existed,
  which the golden suite re-proved byte-identical: frame graph 215680 px,
  game adapter 76800 px, all pairs green), and `clean-hd` (nothing on).
  Application: `PSXFrame` takes `look` (constructor + `setLook` — the
  switches, blit uniforms and internal size move together), `PSXContext`
  likewise (`setLook` mutates the shared uniforms, so live materials
  follow), and the game's `Frame(canvas, look)` wires both through the
  one adapter door. `?look=period|clean-hd` in the URL boots a named
  look (unknown names fall back to hollowmere); the game's `FOG` tuple
  now reads its shape from the look. Live-boot verified: the three looks
  render visibly distinct (scanline dressing on/off, fog bands, swim vs
  perspective-correct uv) with zero console errors. Deliberately NOT in
  a look: the finale's dawn fog-lift (a scripted cinematic value authored
  to the shipped valley, not a default) and the blur sigmas inside the
  glow pass (pass-graph internals, not knobs).
- **Roadmap item 6 — retire `src/engine/bits.ts` (2026-12-03):** the old
  engine's integer bit-helper module (a workaround for the lint's bitwise
  ban). Its CLUT maths (`u32/and32/or32/xor32/shl32/shr32`) had already
  moved into lopoly (`lopoly/src/authoring/bits.ts`, used by `clut.ts`), so
  the game-side copy's only live export was `flags` — a collision-group
  helper (plain sum of power-of-two flags, no bitwise op) used by
  `physics.ts`, `player.ts` and `enemies.ts`. `flags` moved to
  `physics.ts`, where `G` and `groups` already live (its natural home — the
  three consumers already import `groups` from there), and the old file was
  deleted. The golden harness's pair-three oracle is unaffected: it vendors
  the pre-adapter `bits.ts` from git history (`git show 8e9cbe1^`), not the
  working tree. Verify green (117 files, one fewer); golden byte-identical
  across all pairs and the village still draws for real (3580 colours).
- **Roadmap item 7 — fix `?at=<x>,<z>` respawn (2026-12-03):** the known
  "culls or NaNs" bug was a loose guard in `Player.respawn(p, yaw?)`. The
  optional `yaw` is a number to claim the facing, or null/undefined to
  leave it alone — but the check was `if (yaw !== null)`, and `undefined
  !== null` is true, so every caller that omitted yaw wrote `facing =
  undefined`. `?at=` did exactly that (passing `undefined` explicitly),
  and `cam.snap(player)` then fed the undefined facing into the view math:
  NaN camera → the world culled and the override "never landed". The fall
  respawn (`this.respawn(this.safePos)`, y < -30) hit the same path — a
  second, latent instance of the bug. Fixed at the source: the guard is
  now `typeof yaw === "number"`, so only a real number claims the facing
  and null/undefined both mean "keep looking". The `?at=` call site
  dropped its explicit `undefined`. Behaviour for the two callers that
  pass a number (`revive()` with `spawnYaw`, the debug `go(x,z,yaw)`) is
  unchanged. Verified live: `?at=10,-6` and `?at=-9,3` put the player on
  the named spot with a valid facing (π) and a rendered world; golden
  byte-identical across all 7 pairs.
- **Roadmap item 8 — `@psx/tsl` game-model backend (2026-12-04):** the
  spike's hand-ported material is now the assembled emitter
  (`lopoly/src/compose/tsl/material.ts`): a TSL chunk table mirroring
  the GLSL composer's gating (`when`/`unless`/`also` through the shared
  `gateOn`/`effectiveFeatures`), covering the full game-model feature
  set — affineLight, snap, FADE, uvOff/scroll/alphaTest/blend, tile,
  prelit, wobble, wave, and the instancing alias. Golden pair eight grew
  one mesh family per commit and ends byte-identical (307200 px) with
  material-class binding checks. Two emitter laws were proved the hard
  way: trig-chain floats bind as `uniform()` nodes (a `float()` constant
  lets the GLSL compiler fold FMA contractions the oracle never forms),
  and instancing composes `(model·instance)` explicitly off the raw
  attributes (three's auto `InstanceNode` stack gives `M·(I·p)` and
  rewrites the varyings — wrong associativity, double-apply).
- **Roadmap item 9 — `@psx/tsl` three-psx backend (2026-12-04):** the
  emitter now ports both material paths in full. The classic family
  landed in four commits — the restructure (varyings gated on the
  feature set, the `!affineLight` chunk slots, the deferred opacity
  `Fn`), then `fogTail`, `uvOff`, `gte3`, and `blend` (including its
  draw states: no depth-write, additive, reverse-subtract). Golden pair
  nine renders pair one's fixed scene — repeat-12 nudge floor, fogTail
  cube, GTE wall, three blend quads, soft jitter mid-mix, live wobble
  — GLSL vs TSL, byte-identical, both sides material-class-checked. No
  throws remain inside the two feature paths; the frame-pass graph
  (item 10) is the last un-ported surface.
- **Roadmap item 10 \u2014 TSL frame passes (2026-12-04):** the whole pass
  graph runs on node materials (`lopoly/src/passes/tsl/frame.ts`):
  quantise (DM[16] dither, sway, HUD composite), bright, the two blurs,
  and the CRT blit (sharp-bilinear, curvature, smear, glow, scanlines,
  vignette, tanh knee as a native `glslFn`/`wgslFn` call — three ships
  no tanh node). Golden pair ten renders the frame scene GL-vs-TSL:
  every stage buffer verified byte-identical (rtScene, rtOut, both glow
  targets), the final frame within tolerance at 22 px / \u00b11 — the
  blit's last-ulp scheduling ties of ANGLE (raw GLSL vs node-emitted
  SSA), documented with the fallback's sampler-bind laws in the
  maintenance notes. PSXFrame gained `backend: "tsl"` + the awaited
  renderAsync() entry (WebGPURenderer's sync render is fire-and-forget:
  chained passes complete out of order).
- **Roadmap item 11 \u2014 backend selection + the `?gpu=` door (2026-12-04):**
  `PSXContext({ backend: "gl" | "tsl" })` dispatches `material()` through
  `psxTslMaterial` and hands back the SAME uniform contract: the shared
  table's number entries are uniform nodes on a tsl context (a
  UniformNode IS a {value} box, so `U.uTime.value = t` and the input
  snap/affine toggles reach the GPU as they always did), per-material
  live boxes (the day/night sunK) ride a WeakMap registry the frame
  pushes at every awaited boundary (`sync()`). `PSXFrame` follows the
  choice: a tsl frame owns a WebGPURenderer and builds its pass graph on
  the FIRST awaited frame \u2014 once init() has chosen the backend, which
  decides both laws: the WebGL2 fallback samples raw (pair ten), while
  native WebGPU stores attachments TOP-DOWN and `samp(flip)` v-flips
  every texture read back to the oracle's coordinates (the HUD canvas is
  NOT flipped: three's WebGPU upload already applies flipY).
  `isRenderTargetTexture` is per-backend too: false on the fallback (the
  uv compensation law), and it MUST stay true on native \u2014 it is also
  the flag telling the texture utils an RT has no image to upload; a
  false there copyExternalImageToTexture's a null source and the pass
  dies. The whites knee became a tiny custom Node (generate() runs per
  builder and emits the native `tanh` in both languages: r180's
  FunctionNode parses its source with the BUILDER's parser regardless of
  the declared language, and Fn bodies never receive the builder to
  choose with). init() is guarded on _initialized (r180 THROWS on a
  second init). The game's door: `?gpu=tsl` is read where the context
  mints (ps1.ts; `setGPUBackend` for hosts without a URL), the Frame
  hands the backend down and its sync `render()` dispatches to the
  awaited chain, never overlapping a tick. Golden pair eleven renders
  pair ten's scene through Dawn: rtScene and rtOut byte-identical under
  the row-flip convention, the final frame 40 px of 215680 at delta 1
  under a documented 64 px / delta-1 bar (Dawn's scheduling ties, same
  class as pair ten's ANGLE residue). Live acceptance: the valley boots
  `?gpu=tsl` with zero errors and the census draws for real (94828
  colours, 65.3% lit px). Bonus law for free: the game's importmap
  needed three/webgpu + three/tsl \u2014 lopoly has statically imported both
  since item 9 and `index.html` never mapped them: without the door the
  live server would have been broken ever since (the golden pages each
  carried their own importmap and hid it).
- Everything pushed to origin.
- **Phase 3 — engine library hygiene (2026-12-07):** boundary hygiene +
  lopoly layered layout so packages read as reusable engine libraries.
  Default look is `LOOKS.period` (hosts pass `LOOKS.hollowmere`); Hollowmere
  title/pause/victory chrome left kit for `HollowmereHud`; dialog runtime
  left `main.ts`; lopoly `src/` is `core/` / `context/` / `compose/` /
  `passes/` / `authoring/` / `presets/` / `adapters/` with named exports
  (`lopoly`, `./gui`, `./png`, `./backends/tsl`) and no wide `./*`. Package
  count stays four. Gate: `deps` + `verify` + golden GREEN ×2. Commits
  `e618ff6` / `cb18f95` / `973fd17`. Still wait: enemy FSM, registries,
  SkySpec, physics megafile split, hon-meo adopt, hypervizier Phase 3.

## The queue

Ordered by dependency; each item is one mechanical change per commit,
`bun run verify` green throughout, and its own acceptance proof. Items 1–3
are the "assets out of code" arc agreed 2026-12-03: rely on three.js for
interchange formats (PNG, glTF), hand-roll only the game-semantic data.

1. ~~Texture bake → PNG~~ **done (2026-12-03)** — see Done above. The same
   pattern (bake, decode-identity, GPU pair, boot from file with fallback)
   is the template items 2–3 follow.
2. ~~`applyToGLTF` in lopoly (D5)~~ **done (2026-12-03)** — see Done above.
3. ~~Level export — builder as compiler~~ **done (2026-12-03)** — see Done
   above; the honest boundary is recorded there (files replace the bake
   and the upload; the builder calls still run because they also carry
   collision, rooms and the dynamic content).
   3b. ~~Split static from dynamic in `level.ts`~~ **done (2026-12-03)** —
   see Done above: idle builders, pair six green with emission skipped,
   509→163 ms boot. The split it was aiming for turned out to be finer than
   static/dynamic — the build calls are now split by EFFECT (geometry vs
   books), which is what the files actually replace.
   3c. ~~Data-sourced dynamic content, then full-file boot~~ **done
    (2026-12-03)** — both halves landed as specced; see Done above for
   the scratch-world mechanism graft, the `via` proof and the 6.2x
   number. The mechanism builders (tower only, in practice) proved the
   right seam: gameplay objects stay code's, level content is data.
   3d. ~~People pages and umbrellas bake~~ **done (2026-12-03)** — see
   Done above; the assets-out-of-code arc is closed. What remains of
   "everything in files" is by nature code's: the mechanisms (orrery,
   vane, bell), the fish, the dynamic content.
4. ~~TSL spike (D2 gate)~~ **done (2026-12-03)** — see Done above; the
   verdict is **backend**: the three hard chunks (plus the affineLight
   path's binary snap) port to TSL byte-identical to the GLSL composer on
   the same WebGL2 GPU, and render on native WebGPU with a 55/307200 px
   (0.018%) raster-backend delta.
5. ~~Look presets as data (D5)~~ **done (2026-12-03)** — see Done above;
   the game boots its look from the table and `?look=` switches it live.
6. ~~Retire `src/engine/bits.ts`~~ **done (2026-12-03)** — see Done above;
   `flags` moved to physics.ts and the old bit-helper file is deleted.
7. ~~Fix `?at=<x>,<z>` respawn~~ **done (2026-12-03)** — see Done above;
   `?at=` lands the player on the named spot with a live camera, verified
   live at two coordinates.

The queue was emptied 2026-12-03 (items 1–7 all done). Items 8–11 are the
`@psx/tsl` backend the item-4 gate green-lit, scoped into the same
one-mechanical-change-per-commit, pixel-parity discipline. The spike
(`lopoly/spike/tsl`) is the worked example: it proved the game model's
hardest chunks port byte-identical. These items turn that hand-ported
spike into the assembled backend the D2 design calls for — a TSL emitter
mirroring the `shaders.ts` chunk table, so a chunk is written once per
backend but the feature model is assembled once overall.

8. ~~TSL backend — the game model (D2)~~ **done (2026-12-04)** — see
   Done above; all ten families (affineLight, snap, FADE, uvOff/scroll/
   alphaTest/blend, tile, prelit, wobble, wave, instancing) landed one
   commit each with pair eight grown to cover them, byte-identical.
9. ~~TSL backend — the three-psx path (D2)~~ **done (2026-12-04)** — see
   Done above; pair nine (the cube demo's fixed scene, GLSL vs TSL) is
   byte-identical with every classic feature on: gouraud, pointLight,
   gte3, both fog shapes, the soft snap, the uRepeat affine chain with
   its uvOff variant, and the three blend modes with their draw states.
10. ~~TSL frame passes + `PSXFrame` on WebGPU (D2/D4)~~ **done
    (2026-12-04)** — see Done above; pair ten (quantise/bright/blur/
    blit as node graphs) verified per-stage byte-identical, final frame
    within a documented 32 px / \u00b11 tolerance (the blit's compiler-
    scheduling ties).
11. ~~Backend selection in the public API (D2)~~ **done (2026-12-04)** —
    see Done above; `?gpu=tsl` boots the valley on native WebGPU with
    zero errors, pair eleven holds the frame at 40 px / ±1 under a
    documented 64 px / ±1 bar (Dawn scheduling ties, same class as
    pair ten's), and the stage buffers are byte-identical under the
    row-flip convention.

## Phase 2 — the layout (decided 2026-12-04, user directive) — ✅ CLOSED 2026-12-04

The current organization is rejected: code lives in directories, but the
strata are real (engine and std have ZERO imports from game — measured),
so the layout makes them structural. Target shape, by user decision:

```
render/lopoly/   # the renderer library (was lopoly/) — the publishable one
engine/          # systems layer (was src/engine) — input/physics/audio/world/ps1 adapter
kit/             # gameplay kit (was src/std) — hero rig, follow-cam, HUD, feedback, rooms
game/            # dark-fantasy content (was src/game + root assets/) — organized from
                 #   within: maps/, assets/, and whatever else emerges in the move
tools/           # stays for now (bake pipeline, validators, dev server)
```

Plain bun workspaces over these dirs (per-dir package.json; Nx deferred —
the graph is linear, the expensive gate is the browser suite, not build
parallelism). Naming: `@df/*` scope internally; `lopoly` keeps its own
name for publishing.

Gate for EVERY move: the golden suite byte-identical through it, one
mechanical change per commit, `bun run verify` green throughout.

12. ~~CI green (the reorg's step 0)~~ **done (2026-12-04)** — run 13 on
    `aa3522e`: bake, verify, and golden GREEN ×2, suite green on attempt 1
    of both. "Green" on the Linux runner means: the font-touching assets
    bake ON that machine, every GL-path pair byte-identical there (pair
    ten at 0 px), and the two native WebGPU pairs honestly ALLOWED there
    (SwiftShader device law, Maintenance) — the native contract stays
    fully enforced locally on Metal. The hunt's full harvest, in order:
    (a) pair-eleven's v-flip is per-Dawn-backend DIALECT, not a WebGPU
    fact (Metal stores top-down, the Vulkan/SwiftShader runner otherwise;
    `dialectFlip()` reads adapter vendor+architecture — `info.description`
    is empty on BOTH platforms), (b) the runner's canvas readback is flat
    even ON the rAF beat — Linux edition of the capture law — so the
    verdict moved to the orientation-agnostic rtOut STAGE dump,
    (c) the runner cannot HOLD a WebGPU device: every native page dies
    with the identical Device-Lost + mapAsync signature, even the bare
    cube — the triple-gated `softwareLoss` allowance covers exactly that
    class and prints its own name, (d) the game-adapter pair's 4 px/Δ25
    Linux tie is deterministic → documented 8 px/Δ32 linux-only bar;
    macOS keeps byte-identity, (e) the runner-shape Chrome fixes
    (shm/sandbox/zygote, per-page relaunch, profile wipe) plus the
    suite-wide 3× retry — any one green attempt passes, (f) the bake
    pipeline was BROKEN since item 9 (a page-template importmap) and its
    verify predicate failed OPEN on a not-yet-arrived list — both fixed,
    (g) `requestAdapter` answers null intermittently under load; patient
    retry tells ABSENT from RESTARTING, and every skip prints its
    telemetry.
13. ~~Workspace bootstrap + `lopoly/ → render/lopoly/`~~ **done
    (2026-12-04)** — run 14 green ×2 on `30c9893`: the suite came through
    the move byte-identical on both runner and Metal.
14. ~~`src/engine → engine/`~~ **done (2026-12-04)** — @df/engine: package
    identity + workspace link, 30 consumer files' imports rewritten to the
    specifier, the pages' importmaps carry `@df/engine/ → /engine/`,
    check-deps rewritten to RESOLVE specifiers (path guessing produced
    false positives the moment `lopoly/src` contains the word `src/`).
    The resolver's first catch, deliberately NOT enforced at this step:
    **`src/std/player.ts:211` imports `../game/level.ts` (type-only, in a
    dynamic `import()`)** — a kit→game content leak the item-15 audit
    must fix structurally (sword.ts's "typed structurally, game satisfies"
    is the established convention).
15. **`src/std → kit/`** (@df/kit) — WITH the content-leak audit: hero's
    knight-specific appearance moves to game/; the kit stays generic.
16. ~~`src/game → game/` + root `assets/ → game/assets/`~~ **done
    (2026-12-04)** — the content stratum at the root with its page
    (index.html follows, serve.ts routes `/` → `/game/`) and its files
    (all `/assets/` URLs → `/game/assets/`, bake/check/ loaders/golden
    pages included). The sub-organization that EMERGED: none beyond
    `assets/` — the 30 builders are one valley's contiguous content,
    inventing `maps/` over flat files that already name their places
    would move words not meanings. `src/` is gone; globals.d.ts sits at
    the root. The lesson logged in Maintenance's spirit: a global
    `s|/assets/|/game/assets/|` double-prefixed its OWN output and
    mangled lopoly's `golden/assets/` path too — the suite caught both
    (atlaspng, glbload), deterministically, as it exists to.
17. ~~`tools/` rewired~~ **done (2026-12-04)** — `tsconfig.tools.json`
    joins the typecheck script and caught a LIVE bug on first contact
    (bake-gltf/bake-level's `waitUntil(done())` on promise callbacks —
    their serve-up branches could never fire); the DAG validator with the
    game→lopoly hard fail landed early (step 3a's resolved-path rewrite)
    and was proven for teeth by injection. Run 21 green ×2.
18. ~~Publish-readiness~~ **done (2026-12-04)** — lopoly: exports
    {".", "./*"}, files/repository metadata, README rewritten to the truth
    of items 8–11 (both backends, the byte-identity contract, the storage-
    vs-content row-order law); the repo DOGFOODS the names — engine/ps1.ts
    imports `"lopoly"`, tools import `lopoly/png.ts`, every page importmap
    carries the mapping, suite green through it. engine/kit: private 0.x
    with README-stated gate rules and deep-import surfaces. The same
    commit's CI run exposed the last runner-network dependency (jsdelivr
    CDN fetches killing bake pages); fixed same-origin from
    `node_modules` — byte-verified by the bake's own verify pages.
    Run 23 green ×2.
19. ~~docs/kit-map-hon-meo.md~~ **done (2026-12-04)** — the quick-peek
    map: stack, enforced edges, hon-meo's rows (drivers→lopoly, core→
    engine, game→kit+injected HeroShapes), the published-packages blend
    stance, and why the seams hold (this session's proofs).

## Phase 2b — packages/apps (user directive, 2026-12-04)

Generalization is the point: more than one renderer may join, more than one
game (apps/dark-fantasy was the first) will compose the stack. The strata
move to the ecosystem default, and the game becomes an APP, not a layer:

```
packages/lopoly/    the renderer library (publishable; its name is the render-type)
packages/engine/    @df/engine
packages/kit/       @df/kit
apps/dark-fantasy/  the game itself: content, knight.ts, assets/, index.html
tools/              stays (repo tooling, neither app nor package)
```

20. ~~packages/ + apps/ move~~ **done (2026-12-04)** — run 25 green ×2
    on `8633746`. The stack at `packages/`, the game at
    `apps/dark-fantasy/` (honest workspace: deps), every address re-pointed;
    the recursive-pattern bug made its second appearance and the suite
    caught it again — the gate is now officially the author's nemesis.
21. ~~engine's app paths parameterized~~ **done (2026-12-04)** — run 27
    green ×2 on `6d3b645`. The compiled-level trio moved into the spec: `WorldSpec.levelFiles`
    (`{glb, json, heights}`, interface exported beside `LevelContent` in
    `load-compiled.ts`), the two loaders take it as an optional argument and
    decline to null when a game omits it, and `HOLLOWMERE` now names its own
    asset URLs. The engine's last app-path strings are gone — a second game
    composes the engine with zero dark-fantasy knowledge. (The
    `game/level-spec.ts` comment in world-spec.ts's header is the pattern's
    own era-name, not a path dependency.)

### Phase 2c — the src/ convention (user directive, 2026-12-04)

22. ~~all code under `src/`~~ **done (2026-12-04)** — run 26 green ×2 on
    `7576075`. Every package and app conforms; the layout is now fully
    conventional: `packages/<name>/src/`, `apps/<name>/src/`, exports maps
    `{"./*": "./src/*"}` across the stack.

### Tools layer

23. ~~the harness kernel becomes `packages/harness`~~ **done (2026-12-04)** —
    run 28 green ×2 on `dc6b782`. The headless-Chrome
    dance (runner flags, launch→drain→wait→reap, the pixel collector, the
    repo-server readiness) existed as four drifting copies: golden.ts and
    the three bakes, each with the same laws in its own words. Now one
    `@df/harness` (dev-only, exports `{"./*": "./src/*"}`, the `src/`
    convention from birth): `chrome.ts` owns the flags/laws/sweepShm and
    `runPage` (spawn, stderr drain, SIGKILL, reap — the caller keeps its
    verdicts), `collector.ts` the CORS POST store, `serve.ts` the
    readiness-gated server spawn, `wait.ts` the poll. `tools/chrome-flags.ts`
    is absorbed (its lore moved verbatim into the kernel header); check-deps
    grows a fifth root and a guard that NO shipped package or app may import
    the harness — it is tooling, and the day a game needs pixel-parity CI it
    takes the package as a devDependency, which the guard does not police.
    Gate: two consecutive GREEN suites (the harness-touch bar from the
    maintenance notes, met attempt-1 twice) + all three bakes + verify.

## Phase 3 — engine library hygiene — ✅ CLOSED 2026-12-07

Boundary hygiene + lopoly layered layout so packages read as reusable
engine libraries. Package _count_ stays four (`lopoly`, `@df/engine`,
`@df/kit`, `@df/harness`) until a second consumer forces a split.
Macro rule unchanged: no `@df/audio` / `@df/physics` / `@df/ai` packages
without that consumer. Hypervizier re-principling and hon-meo adopt stay
in On hold below. See Done above for the close-out.

1. ~~**Default look → `period`**~~ **done (2026-12-07)** — constructors
   default to `LOOKS.period`; Hollowmere / goldens / blank pass looks
   explicitly.
2. ~~**HUD content inversion**~~ **done (2026-12-07)** — kit primitives +
   overridable hooks; `apps/dark-fantasy/src/hud-screens.ts`
   (`HollowmereHud`). Soul meter / pause chrome finished moving into the
   host subclass (kit `drawPlayChrome` hook only).
3. ~~**lopoly layers**~~ **done (2026-12-07)** — layered `src/` + named
   exports per [psx-engine-design.md](./psx-engine-design.md); compat
   shims at old paths.
4. ~~**Macro clarity**~~ **done (2026-12-07)** — dialog runtime extracted;
   engine/kit README seams; physics megafile split deferred (second
   consumer); enemy FSM / registries / SkySpec still wait.

## Residual coupling (post Phase 3)

1. ~~**D6 `setFeature`**~~ **done (2026-12-07)** —
   `PSXContext`/`PSXFrame` `setFeature` + `features()`; engine keys 1–6
   and pause toggle list no longer poke uniforms / frame fields.
2. ~~**Shim retirement**~~ **done (2026-12-07)** — tests import layered
   folders; top-level `src/*.ts` and `src/backends/*` re-exports removed.
3. ~~**Look-policy scrub**~~ **done (2026-12-07)** — CRT/`LOOKS` comments
   and engine/kit/lopoly docs no longer treat hollowmere as the library
   default; constructors stay on `period`, titles pass named looks.
4. **App splits** — only when a second consumer needs them (stop rule).

## On hold — do not start without an explicit go

- **hon-meo-murders integration** (user instruction, 2026-12-03): keep it
  as a design target only. Everything above is built to stay compatible
  with it _without touching it_: multi-context (D1) for its two-canvas
  story, pass-graph consumers (D4) for its sky/water/postfx, the
  backend-neutral API + TSL (D2) for its WebGPU projection, authored
  assets (items 2–3) for its glTF pipeline. When the go comes, the work is
  swapping its `src/game/render` onto lopoly — not a redesign. The blend
  stance (2026-12-04): reuse flows through PUBLISHED PACKAGES, not a
  merged repo — dark-fantasy's render/lopoly+engine+kit are consumable
  dependencies; hon-meo adopts them in its own Vite/React home, and the
  port itself is the audit that finds the kit's hidden knight-assumptions.

- **Hypervizier organization question** (raised 2026-12-04): whether BOTH
  codebases eventually reorganize along hypervizier principles is
  UNDECIDED — it waits on further experimentation with hypervizier as a
  game-engine organizing principle, on hon-meo-murders. Surveyed
  2026-12-04: the experiment is _live_ (hon-meo is built on ~13
  `@hypervizier/*` packages and mid-migration to declared frame phases) —
  see `docs/hypervizier-survey.md` for the mechanism, the evidence, and the
  falsifiable gate. Phase 2's layout is deliberately compatible: strata with
  declared edges are the easier substrate for any later re-principling.

## Maintenance notes

- Golden pair three's legacy oracle pins commit `8e9cbe1^` (`git show` of
  the pre-adapter `ps1.ts`). If that history is ever rewritten, update the
  rev in `lopoly/test/golden/golden.ts`.
- Door glow peaks at 0.55 against the region-card gate of `bw < 0.5`:
  standing in a doorway suppresses region cards on purpose (rooms outrank
  valley places). Don't "fix" it without deciding the semantics first.
- **Harness law (all headless Chrome launches):** no
  `--virtual-time-budget` (it races `createImageBitmap` completions —
  internal tasks, not pending network — and ends pages mid-decode); drain
  stderr from spawn (Chrome's display spam fills the 64 KB pipe and wedges
  the page); one user-data-dir per page; `await chrome.exited` after the
  kill; tools that collect POSTs must `process.exit(0)` explicitly (the
  collector holds the loop). Two consecutive green suites is the bar after
  touching any of this.
- Pair seven's file side can also flake as _different pixels_ (observed
  once: 9430 bytes, max delta 222, with the meta still reporting all 19
  sprites served) — a served-but-stale texel upload, same decode-race
  family. The two-green bar is the remedy; do not chase it as a
  regression if a rerun comes back identical.
- **TSL binding law (pair eight):** floats that feed continuous chains
  (trig arguments, depth-affecting adds) must bind as `uniform(v, "float")`
  nodes, never `float(v)` constants — a baked constant lets the GLSL
  compiler fold FMA contractions the oracle's uniform path never forms,
  and 1-ulp argument shifts flip rasterization coverage (the wave family
  failed 6 bytes for exactly this before the switch). Frozen-at-mint is
  about the VALUE's lifetime, not the node kind.
- **TSL assembly-timing law (pair nine):** the mint code outside the
  `colorNode`/`vertexNode` `Fn` bodies runs BEFORE those bodies — the
  chunk closures fill `m.s.tex`/`m.s.clip` at build time, not mint. Any
  tail reference into that state must itself be a deferred
  `Fn(() => ...)()`; for the opacity node that ordering is real (three's
  NodeMaterial.setup consumes `opacityNode` after `colorNode`), and an
  eager `m.s.tex.a` read crashed the page with an undefined-property
  TypeError at mint.
- **TSL fallback bind laws (pair ten; native amendment pair eleven):**
  sampler binds on the WebGL
  fallback SNAPSHOT their texture at first bind — a canvas-pass-first
  bind of a render target reads EMPTY (prime it once on an RT pass),
  and mid-frame writes to uniform/texture NODES never reach a built
  bind group (draw each material once; ring-buffer targets so a texture
  is written only before its first sample). `screenCoordinate` is
  emitted y-DOWN (`viewportSize.y - gl_FragCoord.y`), so one flip
  restores GL semantics; the RT sampler compensation is switched off
  via `texture.isRenderTargetTexture = false` (the fallback attaches
  GL-native bottom-up — readbacks prove it) and passes sample raw.
  `readRenderTargetPixelsAsync(rt, x, y, w, h)` RETURNS the buffer
  (r180 signature — not an out-param; passing one crashes on a weakmap
  key).
- **Native capture law (pair eleven):** a WebGPU canvas read back after
  an idle beat returns a uniformly EMPTY bitmap — headless (and the
  spec's present model) drops the frame once the page stops ticking on
  rAF; the same canvas captured on the next rAF callback carries every
  pixel. Static pages: render, then read immediately; live loops: poll
  rAF beats until the readback has lit pixels (the gpuboot page).
  `readRenderTargetPixelsAsync` is exempt (it maps the texture, not the
  swapchain) — that is why stage dumps worked while the canvas read
  black.
- **Runner capture law (Linux edition):** on the GitHub runner a WebGPU
  canvas readback returns uniform pixels EVEN READ ON THE rAF BEAT —
  harsher than the macOS idle-only form — so a canvas census can never
  light there; the rtOut stage dump is the only native pixel truth on
  that machine (RT readbacks map the texture directly).
- **SwiftShader device law (CI, measured 2026-12-04):** the runner serves
  WebGPU (adapter `google/swiftshader`) but cannot HOLD a device: every
  native page lost it with the identical Device-Lost + mapAsync
  AbortError signature, 3/3 attempts, even the bare cube, while the same
  code measures 0 px on Metal. The `softwareLoss` allowance is triple-
  gated — linux AND a software adapter on record AND ALL page errors
  loss-class — and every acceptance prints its own name. A Metal Device
  Lost is a bug, full stop: the platform gate is first.
- **Adapter telemetry reality:** `adapter.info.description` is EMPTY on
  both platforms — the dialect fields are `vendor` + `architecture`
  (`/vulkan|swiftshader|llvmpipe/` ⇒ GL-dialect row order).
  `requestAdapter` answers NULL intermittently under SwiftShader load
  (GPU-process restarts, not absence): pages retry 10×500 ms before
  believing it, and a skip must mean ABSENT, not busy.
- **Fail-closed wait predicates (bake AND golden):** a done predicate over
  a page-POSTed list must treat null as WAIT, not DONE —
  `(list ?? []).every(...)` is vacuously TRUE in the gap between the
  page's first pixel POST and its list POST, and the poll landing there
  SIGKILLs Chrome mid-run (the CI bake race, 34 silent verdicts under a
  passing atlas line).
- **`ImageBitmap.close()`:** every bitmap taken of a WebGPU canvas is a
  full-window device allocation (~3.5 MB on SwiftShader) until closed; a
  polling census without `close()` is a deterministic device-memory bomb
  on machines where the canvas never lights (the door's 400-beat loop).
- **`git add -A` ABORTS ENTIRELY on one dead pathspec** (bitten twice:
  the step-1 move, the step-4 move): a path list containing a directory
  that no longer exists stages NOTHING, `&&`-chains then commit thin air
  or (worse) a pure-rename commit, and a watcher that matches HEAD against
  the run list can report an OLD green. Add only existing paths, check
  `git status` between add and commit, and push BEFORE arming a watcher.
- **`tools/` sits outside every tsconfig:** only biome gates it — a
  regex-inserted import inside a tool's page-template string passed
  verify while tsc never saw the file; tool changes need their scripts
  RUN directly, and the golden suite catches template breakage only for
  templates it itself executes.
- `bun run fix` before `bun run verify`; check verify's exit code
  DIRECTLY — piping it through `tail`/`grep` masks failures.
- Ultracite quirks that bit us: no bitwise operators (node:zlib `crc32` and
  arithmetic packing instead), no `type` aliases (use interfaces), no
  non-null `!` and no empty blocks (comments or `=> undefined`), `any`
  forbidden in tool files (narrow interfaces). Template strings escape lint
  entirely — lifted-out code suddenly doesn't, budget for that.
- Biome formats markdown and JSON too: `assets/` is excluded (generated
  files are outputs, not source); roadmap/doc edits pass through fix.
- GLTFExporter facts: normals quantize to int16 (the 15-bit pipeline
  absorbs it — pairs stayed green); images encode PNG unless
  `map.userData.mimeType` says jpeg; `flipY` is handled on export;
  non-POT is safe on WebGL2. Canvas textures upload **premultiplied**, PNGs
  **straight** — so partial-alpha pixels cannot round-trip (the rune's
  refusal); alphas in {0, 255} can, which is why everything baked passes.
- Live game testing: `bun serve.ts 8185` (dev server), Space leaves the
  title; movement probes drift (camera-relative W) — poll state via a
  temporary `globalThis.__dbg` hook, don't drive by keypress.
