# @df/engine

dark-fantasy's systems layer: input, physics (rapier), audio/song, cloth,
world + level loading (code and compiled-file paths), and `ps1.ts` — the
thin adapter that presents the [lopoly](../lopoly/README.md) renderer
under the game's historical API.

Rules the dependency gate (`scripts/check-deps.ts`) enforces: the engine is
content-free — it imports `three` and lopoly, and lopoly ONLY through
`ps1.ts` (the one auditable door). Nothing above it imports down into game
files.

Private workspace package (never published): `@df/engine/<module>.ts` deep
imports are the API.

## Seams for a second game

- **Look:** `Frame(canvas, look)` — default is `LOOKS.period`; pass any
  named Look (or your own) for title-specific CRT/fog dressing.
- **lopoly door:** only this package’s `ps1.ts` may import `lopoly`.
- **Physics:** the Rapier world, static colliders, buoyancy, shatter and
  step/sync live in `@df/sim` (`physics.ts`, `static.ts`, `water.ts`,
  `shatter.ts`) and draw nothing; the prop factories (`crate`/`barrel`/
  `boat`/…) and their meshes are `@df/kit`'s `Props`, which a game extends.
- **WorldSpec / levelFiles:** parameterized; no hardcoded app asset paths.
