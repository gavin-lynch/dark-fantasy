# @df/render

The drawing package. Its heart is the psx renderer (`src/psx/`, once
lopoly: lo-fi + low-poly), a PS1-style three.js renderer. A hardware-faithful
feature model — vertex snapping, affine texture warps, per-vertex lighting,
15-bit colour, ordered dithering, CLUT authoring, fog, blend modes — over an
instance-based pipeline, ported faithful from
[three-psx](https://github.com/codedgar/three-psx) (MIT, © codedgar) and
grown well past it.

## Two backends, one feature model

Every feature is assembled once and emitted twice:

- **`gl`** — a GLSL shader composer on `WebGLRenderer` (three's classic
  pipeline). The baseline everything is proven against.
- **`tsl`** — a TSL/`NodeMaterial` emitter on `WebGPURenderer`, native
  WebGPU with a WebGL2 fallback, mirroring the same chunk table
  (`src/psx/shaders/`, lowered by `src/psx/ir/`). The three-psx path (gouraud, pointLight, gte3, both
  fogs, soft snap, the uRepeat affine chain, the blend modes with their
  draw states) and the game model (prelit, tile, fade, wobble, wave,
  instancing) both port byte-identical to the GLSL composer.

Select at construction or boot: `new PSXFrame({ canvas, context, look,
backend: "tsl" })`, or `?gpu=tsl` in a host URL. Default look is
`LOOKS.period` (hardware-faithful); a title passes its own `Look` record
(Hollowmere's is `apps/dark-fantasy/src/look.ts`, wearing the tuned `CRT`).

## Layout

```
src/psx/core/       features + shared uniforms
src/psx/shaders/    the material and blit, once, as IR chunks
src/psx/ir/         the IR, printed as GLSL and lowered to TSL
src/psx/compose/    the two emitters (glsl/, tsl/)
src/psx/passes/     PSXFrame graph; gl/ and tsl/ post passes
src/psx/context/    PSXContext + glTF helpers
src/psx/authoring/  CLUT / bits
src/psx/presets/    hardware tables + LOOKS
src/psx/adapters/   gui (optional lil-gui), png (Node bake)
src/material/       the game's material door over psx
src/mesh/           mesh building
src/texture/        canvas textures and painters
src/bake/           vertex-light baking
src/load/           compiled-level meshes
```

The package surface is the explicit `exports` map (deep
`@df/render/<folder>/<module>.ts` imports). No wide `./*` catch-all.

## The frame graph

`PSXFrame` is the CRT pass chain — quantise → bright → blur → blit — and it
runs as a real render-target graph on both backends (on WebGPU the passes
are node graphs; the binding laws that make them schedule identically are
documented in the dark-fantasy repo's Maintenance notes).

## glTF authoring contract

`applyToGLTF` + `renameAuthoredSlots` bind authored attributes to
documented slots (**every TEXCOORD a VEC2** — Blender's importer crashes on
vec4) and name-flag the materials (`_prelit`, `_tile`, `_fade`, `_half`,
`_add`, `_sub`, plus three-psx's `unlit`/`nofog`/`cutout`). PS1 texture
contract on load: nearest, no mips, raw texels.

## Proof, not eyeballs

`test/golden/` is a browser-driven pixel-parity suite (headless Chrome,
golden pairs against the vendored three-psx oracle and pre-migration code):
ten pairs byte-identical (cube materials, frame graph, game adapter, atlas,
glb round-trip, compiled level, sprites, both TSL paths), one pair under a
documented scheduling-tie bar (the native frame, rtOut stage dumps compared
orientation-agnostically — row order is a per-backend STORAGE fact: top-down
on Dawn/Metal, otherwise on the SwiftShader dialect; the adapter decides).
CI runs the suite twice on a software-rendering Linux runner. `bun run
render:test` covers the unit side and is part of `verify`; the golden suite
is `bun run render:golden`.

- Design: [`docs/psx-engine-design.md`](../../docs/psx-engine-design.md)
  (decisions D1–D6, the feature matrix, the dogfood plan).
- Demos: `bun serve.ts` from the repo root, then
  `/packages/render/example/cube.html` (and busstop, pool, rooftop).
- Tests: `bun run render:test`; the golden suite: `bun run render:golden`.

## Install

Bun workspace in-repo (`"@df/render": "workspace:*"`); the psx renderer is
`src/psx/`:

```ts
import { PSXContext, PSXFrame, LOOKS } from "@df/render/psx/index.ts";
```

`three` is a peer (`>=0.150.0`); optional peer `lil-gui` for
`@df/render/psx/adapters/gui.ts`.
PNG encoder: `import { encodePng } from "@df/render/psx/adapters/png.ts"`.

## License

MIT, © codedgar (the ported three-psx baseline) and the lopoly authors.
