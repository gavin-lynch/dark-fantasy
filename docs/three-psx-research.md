# three-psx: overlap and integration notes

Researched 2026-12-03. `../three-psx` (MIT, codedgar) is a ~560-line source
library: a `PSX` context object that owns a low-res render target, a blit/post
pass, shared lighting/fog uniforms, and a `material()` factory, plus a lil-gui
panel, React-Three-Fiber bindings, and `applyToGLTF()` (name materials
`*_unlit` / `*_nofog` / `*_cutout` in Blender).

## What we each are

`three-psx` targets **authored scenes**: load a GLB, call `applyToGLTF`, get
the PS1 look. `engine/ps1.ts` targets **code-authored worlds**: every surface
in this game comes from `mat()` (25 files import it), and the whole
bake/atlas/fade pipeline hangs off its shader features. They are the same
genre of tool at different depths.

## Overlap (same idea, twice built)

| Feature                                     | three-psx                                     | engine/ps1.ts                                                                    |
| ------------------------------------------- | --------------------------------------------- | -------------------------------------------------------------------------------- |
| Affine UVs (uv·w trick)                     | yes                                           | yes                                                                              |
| Vertex snapping                             | per-material mix (`uJitter` 0..1)             | global toggle (`U.uSnap`, key 1)                                                 |
| Gouraud                                     | ambient + 1 dir + 1 point light               | ambient + **3** dirs (sun/fill/bounce) + per-mat `sunK`, **no point light**      |
| Vertex colour ("prelit")                    | no                                            | yes — the bake pipeline is built on it                                           |
| Fog                                         | single near/far                               | near band + far **tail** (two-stage, layers the horizons), to-black for additive |
| Dither                                      | Bayer 2/4/8 recursive or IGN, threshold style | the PS1 GPU's real signed DM[16] table, added to 8-bit before the 5-bit cut      |
| Low-res pipeline + upscale                  | fit / integer / stretch                       | sharp-bilinear 4:3 letterbox (integer scale covered by the same shader)          |
| Bloom                                       | cheap 12-tap ring, pre-dither                 | bright-pass + H/V blur into the CRT glow                                         |
| CRT                                         | none                                          | the full model (scanlines, chroma smear, vignette, knee, tube curve)             |
| UV scroll                                   | yes                                           | yes                                                                              |
| Atlas / TILED window                        | no                                            | yes                                                                              |
| Wall fade (FADE stipple)                    | no                                            | yes                                                                              |
| PS1 blend modes (B/2+F/2, B+F, B−F)         | no (plain opacity)                            | yes                                                                              |
| Vertex wobble (hold-frame jitter)           | yes                                           | **no**                                                                           |
| CLUT texture authoring (median cut, mottle) | no                                            | yes (CPU side, `ps1Texture`)                                                     |
| HUD composite before dither                 | no                                            | yes                                                                              |

## Verdict on integration

( superseded in part: once the goal became "the best architecture, workload no
object", this turned into the combined design in
[psx-engine-design.md](./psx-engine-design.md) )

- **Replace / wrap `ps1.ts` with `three-psx`: no.** It lacks prelit, TILED,
  FADE, the three-light GTE, the sub-blend, `wave`, decal offsets, the HUD
  pass and the CRT model — all load-bearing here (the defines alone are used
  by ten-plus files). Swapping would mean forking it into our engine, which
  is just our engine with extra steps and an upstream to fight.
- **Use it directly in this repo: no natural slot.** Its entry points
  (`applyToGLTF`, R3F, the gui panel) assume an asset pipeline this game
  deliberately doesn't have.
- **Steal three ideas: yes, cheaply:**
  1. **Hold-frame vertex wobble** — their `wobbleTime = floor(t·15)/15` +
     hash jitter is the one PS1 artifact we never implemented (crackle on
     still geometry, like _Crash_'s). ~10 lines in our VS + a slot in the
     feature toggles.
  2. **IGN dither mode** — a noise option beside our DM table for the
     quantize pass (their roadmap wants more dithers too; see below).
  3. **Integer scale mode** as a blit option (`uOut/uSrc` whole multiples,
     nearest) — our sharp-bilinear approximates it but an exact mode is
     nicer for screenshots; `readFrame` already exists for that use.
- **Give back (upstream PRs, since the author is active and the 0.2 roadmap
  literally asks):** our authentic GPU dither table as a new `DITHER_MODES`
  entry ("PS1 table"), the hardware blend modes (B/2+F/2, B+F, B−F) as
  material options, and the multi-directional light (their roadmap's
  "multiple point lights" sibling). MIT in, MIT out — no licensing friction.
- **For the next diorama/game on the split engine:** `three-psx` is a fine
  _alternative_ renderer tier when a project wants GLB assets and a tuning
  panel instead of baked code-authored worlds — worth remembering as the
  escape hatch that proves our engine tier is not secretly renderer-bound
  (anything that can call `mat()`-shaped uniforms can call `psx.material()`).

## Not worth it

- Vendoring it into `src/engine/` (two renderer tiers, no consumer).
- Adapting our builders to its uniform names (renaming 844 lines' surface).
- Its GUI panel over our 1-6 toggles (the toggles are in the README's console
  API; a lil-gui dependency in a zero-dependency-ish engine is a downgrade).
