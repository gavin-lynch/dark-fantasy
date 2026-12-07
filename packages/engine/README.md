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

- **Look:** `Frame(canvas, look)` — default is `LOOKS.period`; pass
  `LOOKS.hollowmere` (or your own Look) for a title’s CRT/fog dressing.
- **lopoly door:** only this package’s `ps1.ts` may import `lopoly`.
- **Physics:** world colliders + step/sync live in `physics.ts`; prop
  factories (`crate`/`barrel`/`boat`/…) are methods on the same class —
  extract to a sibling module only when a second consumer wants Rapier
  without the prop kit.
- **WorldSpec / levelFiles:** parameterized; no hardcoded app asset paths.
