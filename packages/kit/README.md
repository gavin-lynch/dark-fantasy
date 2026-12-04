# @df/kit

dark-fantasy's gameplay kit: the hero RIG machinery (skinning, animation
state machine, verlet cloth — assembled from an injected `HeroShape`, never
a built-in character), the player controller, follow-cam, HUD, feedback,
rooms, fx, sword.

Rules the dependency gate enforces: the kit imports `three` and
`@df/engine` and itself — never the game, never lopoly directly. What the
kit needs of game objects it types STRUCTURALLY (sword.ts's convention:
"type what you need, the game satisfies it"). The knight's look is content:
`apps/dark-fantasy/knight.ts` injects it.

Private workspace package (never published): `@df/kit/<module>.ts` deep
imports are the API.
