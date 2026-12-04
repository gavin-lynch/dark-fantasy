# lopoly

lo-fi + low-poly: a PS1-style three.js renderer, in the making.

Phase 0 (this branch): the instance-based context and the chunk-composed
shaders, ported faithful from [three-psx](https://github.com/codedgar/three-psx)
(MIT, © codedgar) — `test/parity.test.ts` holds the port to that contract.
The dark-fantasy feature set (prelit vertex colour, the three-light GTE, fog
tail, atlas windows, fade groups, hardware blend modes, the CLUT authoring
stack, the CRT pass graph) lands on top as new fragments, one per commit.

- Design: [`docs/psx-engine-design.md`](../docs/psx-engine-design.md) in the
  dark-fantasy repo (decisions D1–D6, the combined feature matrix, the
  dogfood plan for this game and hon-meo-murders).
- Demo: `bun serve.ts` from the repo root, then open `/render/lopoly/example/cube.html`.
- Tests: `bun run lopoly:test` (also part of `bun run verify`).

## License

MIT, © codedgar (the ported three-psx baseline) and the lopoly authors.
