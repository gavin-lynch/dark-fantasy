# @df/runtime

What a dark-fantasy title runs on, with no content of its own:

- `input/`, `ui/touch.ts`: keyboard, mouse, gamepad and touch devices, read into core intents.
- `audio/`: the sound engine and the song player.
- `camera/`, `env/`, `fx/`: runners for core's camera framing, environment and particle contracts, plus feedback (hit-stop, shake) and the blob shadow.
- `rooms/`: interiors, their doors and fades.
- `hero/`: the biped rig, assembled from an injected `HeroShape` (the game's knight is content), with its animation and verlet cloth.
- `props/`: the physics props as things you see (`Props`, extended by a game), and cloth banners, over `@df/sim`.
- `ui/hud.ts`: HUD draw primitives and life/boss bars; title, pause and victory screens belong to the game.
- `shell/`: boot, the fixed-step loop, and the mode stack. A title brings its own step and render.
- `world/`: the world spec and its boot (`loadWorld`).

The dependency gate (`bun run deps`) allows `@df/core`, `@df/render` and `@df/sim`, never the game. What the runtime needs of game objects it types structurally.

Private workspace package: `@df/runtime/<folder>/<module>.ts` deep imports are the API.
