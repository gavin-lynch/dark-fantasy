# @df/engine

dark-fantasy's systems layer: input, physics (rapier), audio/song, cloth,
world + level loading (code and compiled-file paths), and `ps1.ts` — the
thin adapter that presents the [lopoly](../render/lopoly/README.md) renderer
under the game's historical API.

Rules the dependency gate (`scripts/check-deps.ts`) enforces: the engine is
content-free — it imports `three` and lopoly, and lopoly ONLY through
`ps1.ts` (the one auditable door). Nothing above it imports down into game
files.

Private workspace package (never published): `@df/engine/<module>.ts` deep
imports are the API.
