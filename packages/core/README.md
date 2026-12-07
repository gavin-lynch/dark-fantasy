# @df/core

The contracts every title and host shares. Three-free: no three.js, no physics, no DOM. `@df/render`, `@df/sim` and `@df/runtime` are built on this and never the other way round (`bun run deps` enforces it).

- `math/`: one `Vec3`, scalars, the seeded rng.
- `time/`: `Clock`, the scheduler, timelines, timers and the event bus.
- `input/`: intents and the binding table. Devices live in the runtime.
- `camera/`: framing. The runner that applies it lives in the runtime.
- `motion/`: locomotion and paths.
- `volumes/`: spatial queries over authored volumes.
- `anim/`: poses and feel (hit-stop, shake amounts). The rig is the runtime's.
- `env/`, `fx/`: environment and particle descriptions. The runtime draws them.
- `world/`: the world data shapes a title fills in.

Private workspace package: `@df/core/<folder>/<module>.ts` deep imports are the API.
