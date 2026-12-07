# PSX renderer library: combined design

**Design study · 2026-12-03.** The goal, from the three-psx research: not to
pick a winner, but to take the aggregate feature set of both systems and the
best architecture of both, plus the tier/construct discipline this repo has
built, into one standalone PS1-style renderer — a future dependency of
dark-fantasy (dogfood) and of hon-meo-murders (the "multi-look presentation"
axis its portability roadmap names). Workload is not a constraint; correctness
is. The detailed comparison is in [three-psx-research.md](./three-psx-research.md).

## What each input actually contributes

| Input                                      | Contributes                                                                                                                                                                                                                                                                                                                                                   | Architectural lesson                                                                                                                               |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/engine/ps1.ts` + Frame (dark-fantasy) | the deep hardware model: prelit vertex colour (the bake pipeline's substrate), 3-directional GTE, two-stage fog tail, TILED atlas windows, FADE stipple groups, B/2+F/2, B+F, B−F blend modes, wave/uvOff/decal, the real DM[16] GPU dither table, HUD-before-dither compositing, the CRT model, CLUT authoring (`ps1Texture`, median cut, mottle), readFrame | correctness of features — but a **module-global** design (`U`, import-time `ColorManagement` mutation): no multi-context, no clean R3F/tests story |
| `three-psx` (~/projects/games/three-psx)   | the instance skeleton (`new PSX({renderer?})`, shared uniforms by reference, BYO/borrowed renderer, dispose), hold-frame vertex wobble, per-vertex point light, Bayer 2/4/8 + IGN dither modes, resolution/color-bit/scale presets, `applyToGLTF` name flags, lil-gui panel, R3F bindings                                                                     | correctness of shape — but a **fixed feature set**: one VS, one FS, one blit; games consume it through its seams only                              |
| this repo's program                        | the tier discipline (engine/std/game + dependency guard), constructs as named data (Scheduler, EventRouter, bindings, WorldSpec), verify culture, code-as-asset authoring                                                                                                                                                                                     | where the renderer sits in an engine, not just in a frame loop                                                                                     |

## Decisions

### D1 — A context, not globals

Everything lives on a `PSXContext` instance: uniforms, targets, passes,
feature flags, materials it minted. `new PSXContext({ renderer })` owns no
renderer it didn't create; `dispose()` gives it back. Three-psx already gets
this right; ps1.ts gets it wrong. Consequences: two canvases, R3F strict-mode
double-mount, headless tests, and per-view settings all become possible;
`THREE.ColorManagement.enabled = false` becomes a context option, not an
import side effect.

### D2 — Backend-neutral API, GLSL first, TSL gate

The API (features, passes, presets, authoring) names NO shader language.
Adapters: `@psx/gl` now (both codebases' features are WebGL/GLSL and can be
ported verbatim), `@psx/tsl` later — needed before hon-meo (WebGPU) can take
it as its alternative projection. Gate: a TSL spike of the three hardest
chunks (affine `uv·w` varying, per-vertex GTE with 3 dir lights, FADE's
`flat`-interpolated stipple) decides whether `@psx/tsl` is a backend or a
someday. The composer's chunk sources stay the single source of truth either
way; the adapters provide a small emit vocabulary (`mul`, `saturate`,
`flatVarying`, `uniformVec3`…) so chunks are written once per backend but
assembled once overall.

> **Gate cleared (2026-12-03):** the spike landed in `lopoly/spike/tsl/`
> and the verdict is **backend**. All three hard chunks (plus the
> affineLight path's binary snap) port to TSL and render **byte-identical**
> to the GLSL composer on the same WebGL2 GPU (0/307200 px); on native
> WebGPU the delta is 55/307200 px (0.018%, max 136) — raster-backend
> edge tiebreaks, not logic. See [roadmap.md](./roadmap.md) Done for the
> three API facts the adapter must honour (vec4-packed uniform arrays,
> the `mix` chain's rotated args, TSL's y-down `screenCoordinate`).

### D3 — Feature model: assembled materials, not one shader

three-psx's mistake and ps1.ts's are mirrored: each hardcodes one pipeline.
The library composes materials from a typed feature union — every feature
either codebase has becomes a named, combinable option, and the shader
composer assembles VS/FS from per-feature chunks with a program cache keyed
by the feature set (three.js does exactly this with `#include`s; defines are
already halfway there in ps1.ts):

- snapping: `{off | mix 0..1 | global}` + wobble `{holdFps, amp}` (theirs)
- uv: affine on/off (both), scroll, uvOff (ours), repeat (theirs)
- lighting: `prelit` (vertex colour IS the light — ours) | `gte` (ambient +
  3 dirs + per-material sunK — ours) | `gouraud` (ambient + 1 dir + 1 point
  light — theirs) — one union, not three booleans
- fog: `{off | band | band + tail}` (ours) with to-black option for additive
- blending: opaque | `half` | `add` | `sub` (ours) | opacity (theirs)
- geometry/uv extras: tiled atlas window (ours), fade-group stipple (ours),
  wave (ours), decal polygon-offset (ours), doubleSide/cutout (both)
- instance support kept from ps1.ts's `USE_INSTANCING` path

### D4 — A pass graph, not a render() method

Both render chains (scene→quantize→rtOut→glow→CRT-blit here; scene→blit
there) become a declared list of passes with an RT pool, like the frame
scheduler this repo already built for game logic:

`[scene, hud, quantize(dither: DM-table|bayer2|bayer4|bayer8|ign, bits), grade(contrast,saturation), glow(bloom|crt-2pass), blit(crt|sharp|integer|stretch|fit)]`

Games reorder, skip, or contribute passes (hon-meo's sky/water/postfx are
just pass consumers). `readFrame()` survives (golden images, stills).

### D5 — Authoring and presets are first-class exports

- **clut**: `ps1Texture` median-cut/mottle/dither stays — it's the CPU-side
  half of the look (ours, and unique to us).
- **gltf**: name-flag conventions `*_unlit/*_nofog/*_cutout` + `applyToGLTF`
  (theirs) — the library must serve authored-asset projects, not just
  code-as-asset ones.
- **presets**: theirs (resolutions, color bits, dither, scale) extended with
  **look presets** as data — this repo's `CRT` constants, the fog-tail
  defaults, the wobble settings compose into named looks ("period",
  "hollowmere", "clean-hd"); tuning a look is editing data, which is how
  every construct in this repo has worked.
  _(Landed 2026-12-03: the `LOOKS` table in `lopoly/src/presets/looks.ts`,
  applied by `PSXFrame.setLook`/`PSXContext.setLook`, picked by the game
  via `?look=`; hollowmere's numbers are the former hardcoded values and
  the golden pairs stayed byte-identical across the move.)_
- the lil-gui panel and R3F bindings survive as thin adapters over the
  context (optional deps, as three-psx does).

### D6 — Toggles belong to the game, switches to the context

ps1.ts's 1–6 keys are dark-fantasy's UI, not renderer policy. The context
exposes `setFeature(name, value)` / `features()` for snap and affine; the
frame exposes the same pair for quantize, lowRes, and crt. The game maps
keys, menus, or a URL query string onto them — never mutates uniforms or
frame fields directly. (The bindings table built here is the pattern.)

## Package shape

Single publishable package first (multi-package split only when a second
consumer needs subset installs). Internal layout — folders + named
exports, not a wide `./*` surface:

```
packages/lopoly/
  package.json           exports: "." | "./gui" | "./png" | "./backends/tsl"
  src/
    index.ts             stable barrel (Context, Frame, Features, LOOKS, …)
    core/
      features.ts        D3  typed feature union — the public surface
      shared.ts          uniforms / MatOpts / deriveFeatures
    context/
      context.ts         D1  PSXContext
      gltf.ts            D5  name flags / applyToGLTF helpers
    compose/
      glsl/              D3  chunk tables + compose* (WebGL)
      tsl/               D2  TSL material emitter (backend)
    passes/
      graph.ts           D4  PSXFrame orchestration
      gl/ · tsl/         post passes (quant / glow / blit / prime)
      dialect.ts         WebGPU store-order flip
    authoring/
      bits.ts, clut.ts   D5  CLUT / rng
    presets/
      hardware.ts        resolutions, color bits, dither, scale
      looks.ts           Look data; default look = period (hosts pass
                         hollowmere / clean-hd by name)
    adapters/
      gui.ts             D5  lil-gui (optional peer)
      png.ts             Node bake helper
      # react/ later when a consumer asks
```

Bun + biome + golden-image tests: a fixed procedural scene renders through
the library and must match `readFrame()` baselines within tolerance — the
same "browser check is the real safety net" role that guard plays here.
Default look is **`period`** (hardware-faithful); game titles inject their
own look at construction.

## Migration of the two consumers

**Acceptance for the combined library: both demos run on it.** From this
repo's server, `/lopoly/example/cube.html` (the three-psx fidelity demo) and
`/` (the dark-fantasy game, through the `ps1.ts` adapter) must both render
and play through the same `PSXContext`. The cube proves we absorbed
three-psx faithfully; the game proves we absorbed `ps1.ts`. Neither is a
throwaway harness — they are the library's two regression eyes, browser-
checked at every port step.

> **Met (2026-12-03):** the adapter flip landed (`8e9cbe1`) and golden
> pairs one/two/three are byte-identical (cube, frame graph, game adapter —
> see [roadmap.md](./roadmap.md) for the live queue).

- **dark-fantasy (dogfood gate):** `engine/ps1.ts` shrinks to an adapter —
  create one context at boot, `mat(o)` maps `MatOpts` onto feature unions,
  `U` references become `ctx.u`, the 1–6 toggles call `setFeature`. Every
  consumer file (25 of them) keeps its call sites: the feature names are
  already the option names. This is the extraction's proof, the way the
  diorama proved the engine boundary. Done per feature, one commit each,
  `bun run verify` + boot/walk/swing green throughout — the same discipline.
- **hon-meo-murders (the real second consumer):** its core is already
  renderer-free (portability steps 4–5); its `src/game/render` becomes a
  pass-graph contributor and feature-composed materials; R3F adapter +
  borrowed renderer fit its Canvas. Its Rapier stays theirs — this library
  is rendering only, never a physics or ECS absorption (their layer record's
  "nouns do not import vendors" holds here too: the renderer is the vendor
  the host adapter imports).

## Explicitly not in this design

- no scene graph, ECS, audio, input — those are engine-tier (this repo has
  its own opinions: Scheduler, EventRouter, bindings, and they can be spun
  out of the engine tier later, into the same package family, if a second
  consumer appears — same rule that governed every construct here).
- no merging of the three-psx repo itself — it stays MIT prior art, credited;
  features are ported, not depended on, since the architecture diverges at
  D3/D4.
- no premature TSL: the backend gate is a spike, not a phase-zero rewrite.

## Name

The feel wanted: low-poly / lo-fi — evocative, not insider lore (an earlier
SDK-command round of candidates was rejected). All npm-checked FREE:

| Candidate                           | The feel it evokes                                                                                    |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------- |
| **lopoly** ⭐                       | "low-poly" said lazily — lo-fi and low-poly in one word; short, brandable, says the genre outright    |
| **polyhaze**                        | chunky shapes sunk in fog: exactly the look both consumer projects render                             |
| **polycrawl**                       | the PS1 phenomenon the README warns about (silhouettes crawling on coarse geometry) + a CRT/VHS crawl |
| **ditherfall**                      | reads like a place name or a band; dither + falling pixels                                            |
| **polydusk**                        | the mood of Hollowmere itself — endless dusk, flat facets                                             |
| **chunkyverts**                     | self-explanatory, affectionate, meme-ready                                                            |
| **facetgrain**                      | the audio-head side of lo-fi meets geometry                                                           |
| **polycrumble**                     | playful: facets about to tumble                                                                       |
| **dimpoly**                         | dim lighting, dim detail — softly pejorative in the endearing way                                     |
| **lofi3d**                          | plain-spoken SEO-friendly fusion                                                                      |
| **vertgrain / polyfuzz / polygrit** | the noise-texture family                                                                              |
| **softpoly / flatfog / polydrift**  | the gentle-blur family                                                                                |

(Excluded — taken on npm: `gte`, `pu2`, `mode2`, `clut`, `crackle`, `lowpoly`,
`polyflat`-adjacent generics.)

**Chosen: `lopoly`** (2026-12-03) — the one word that contains both halves
of the brief ("lo-fi" + "low-poly"). Considered and passed over: `lolpoly`
(funnier, but the low-poly reading hides behind the LOL), `polycrawl`,
`polyhaze`, `ditherfall`. Repo layout below is `lopoly`; npm scope
`@lopoly/*`.

## Decisions taken

- **Port order:** three-psx's features first — their context skeleton _is_
  the architecture and their codebase is a quarter the size; our feature set
  then lands as chunks and passes against it. (2026-12-03)
- **TSL/WebGPU gate:** after dark-fantasy dogfoods on GL — the dogfood proves
  the feature model; the WebGPU adapter then reuses it, proving the
  backend-neutral API. (2026-12-03)
- **Asset formats:** textures bake to indexed PNG (palette = CLUT; three.js
  `TextureLoader`, no custom loader), meshes are glTF (three.js `GLTFLoader`
  - an `applyToGLTF` rebind — the look lives in materials, not geometry),
    level _semantics_ (rooms/regions/doors/lights) are hand-rolled JSON and
    the builder stays a compiler that exports. Rely on three.js for
    interchange; hand-roll only game data. (2026-12-03; queue: roadmap 1–3)
- **hon-meo-murders: on hold.** A design target, not a work item — nothing
  starts there without an explicit go; the queue above stays compatible
  with it by construction. (2026-12-03)

## Open questions

1. ~~Name and home of the new repo~~ — name chosen (`lopoly`); home:
   in-repo package until it's published.
2. Does the level export (roadmap item 3) keep the analytic `W.ground`
   alongside the baked height field, or retire it once the grid is proven?
