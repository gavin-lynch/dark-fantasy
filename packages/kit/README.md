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

## Seams for a second game

- **Hero:** inject a `HeroShape` (see `apps/dark-fantasy/src/knight.ts`);
  the kit never owns a built-in character mesh.
- **HUD:** `@df/kit/hud` is draw primitives + life/boss bars. Title,
  pause, victory, and collectable chrome (soul meter) belong in the host
  (Hollowmere: subclass `HollowmereHud` in
  `apps/dark-fantasy/src/hud-screens.ts`).
- **Poses:** default biped tables ship as genre defaults (mannequin
  precedent); override per character when a registry appears.
- **Sword / ouch:** structural typing — the game supplies hit feedback.
