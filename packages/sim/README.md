# @df/sim

The simulation. It draws nothing and knows no title. Built on `@df/core`; three.js and Rapier are peers.

- `world.ts`: the heightfield collision world and its queries. Extents are injected by the title.
- `static.ts`, `load-level.ts`: static colliders and the compiled-level collision data.
- `rapier.ts`, `physics.ts`: rigid bodies and the step that advances them.
- `water.ts`: buoyancy against the same waves the water shader draws.
- `mover.ts`: the kinematic character mover.
- `verlet.ts`: the shared cloth integrator. The runtime's hero cloth and banners use it.
- `shatter.ts`: breaking props into pieces.

`@df/runtime` presents this (props, banners, the hero). A game adds content, not another physics world.

Private workspace package: `@df/sim/<module>.ts` deep imports are the API.
