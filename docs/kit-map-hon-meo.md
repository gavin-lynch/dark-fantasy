# Kit map — the stack and where hon-meo-murders plugs in

One screen for the planned integration (roadmap: **on hold until an
explicit go**). The layout below is Phase 2's result, machine-verified at
every step by the byte-identical golden suite.

## The stack, bottom up

```
packages/lopoly          "lopoly"    the renderer package: instance pipeline,
                                     GLSL + TSL backends, frame graph, glTF
                                     contract (the publishable one)
packages/engine/   "@df/engine"      systems: input, physics, audio, world/
                                     level loading — and ps1.ts, the ONE
                                     lopoly door
packages/kit/         "@df/kit"      gameplay machinery: hero rig (assembled
                                     from an injected HeroShape), player,
                                     follow-cam, HUD, feedback, rooms, fx,
                                     sword
apps/dark-fantasy/    "@df/dark-fantasy"  THE GAME: content, knight.ts (the
                                     shape), assets/ (bakes), index.html —
                                     a second game arrives as apps/<name>
tools/                pipeline        bake (textures/gltf/level), validators,
                                     dev server — CI-grade: same-origin
                                     modules only
```

Every arrow below is enforced by `scripts/check-deps.ts` on RESOLVED paths:

```
game ──▶ kit ──▶ engine ──▶ lopoly          (nothing ever points upward;
  └──────────────▶ engine    └──▶ three      lopoly touches none of them)
```

## Reading it from hon-meo-murders' side

| hon-meo has | meets here           | the seam                                                     |
| ----------- | -------------------- | ------------------------------------------------------------ |
| `drivers/`  | `render/lopoly`      | swap its render drivers onto `PSXContext`/`PSXFrame`; the    |
|             |                      | backend-neutral API (`?gpu=` / `backend:`) covers its WebGPU |
|             |                      | projection; the pass-graph consumers ride `PSXFrame`         |
| `core/`     | `engine/`            | systems layer is content-free by gate — its input/physics/   |
|             |                      | audio/world drop in under any game loop                      |
| `game/`     | `kit/` + own content | kit supplies rig/player/cam/HUD/rooms machinery; the         |
|             |                      | CHARACTERS are shapes: write a `HeroShape` (bones, paint     |
|             |                      | pages, mesh, hit geometry) and the kit animates it — exactly |
|             |                      | how `apps/dark-fantasy/knight.ts` injects the knight         |

**The blend stance (decided 2026-12-04):** reuse flows through PUBLISHED
PACKAGES, not a merged repo. `lopoly` publishes for real; `engine` and
`kit` are private 0.x today but structurally publishable (package
identity, exports, README-stated rules). hon-meo adopts them as
dependencies in its own Vite/React home — its bundler resolves the same
specifiers (`lopoly`, `@df/engine/*`, `@df/kit/*`) that bun resolves here.
The port itself is the audit: whatever hidden knight- or valley-assumptions
survive the kit will surface the moment a different game injects a
different shape.

## Why the seams hold (this session's proofs)

- **Content vs machinery is mechanical, not vibes**: the audit split a
  3,019-line hero file along injected-data (`HeroShape`) with every pixel
  staying byte-identical.
- **Structural typing over nominal imports**: the kit types what it needs
  of the game (`PlayerWorld`, `SwordShapeSpec`, sword.ts's convention), so
  upward imports are unnecessary, and the gate rejects them anyway.
- **The browser resolves what bun resolves**: page importmaps carry the
  same specifier table (`lopoly`, `@df/*`) the workspace links; the golden
  suite's pages boot the real entry modules, so a mapping that lies fails
  the pixel gate.
- **A machine gate exists and has teeth**: CI runs bake + verify + the
  golden suite twice consecutively on a software-rendering Linux runner;
  every Phase-2 move passed through it byte-identical.

## Phase 3 (undecided, on hold)

Whether BOTH codebases eventually reorganize along hypervizier principles
waits on experimentation with hon-meo-murders. Surveyed 2026-12-04: that
experiment is already running here — hon-meo consumes the
`@hypervizier/{kernel,runner,node,graph,capability,…}` stack and is
mid-migration to declaring frame phases as collected capabilities
(`docs/hypervizier-survey.md`). The gate is now falsifiable: watch that
migration land. This layout is the right substrate either way: strata with
declared, enforced edges are the easiest thing to re-principle.
