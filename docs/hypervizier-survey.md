# Hypervizier survey — what Phase 3 actually is (2026-12-04)

Read-only investigation prompted by the Phase 3 hold notes (roadmap "Hypervizier
organization question", kit-map "Phase 3 (undecided, on hold)"). Those notes
treated hypervizier as a principle awaiting experimentation. **It is not
awaiting anything: the experiment is live, mid-migration, in hon-meo-murders
today.** The hold stands — but its subject changed from "will this shape work
for a game" to "watch this shape work for a game, and record where it binds".

## What hypervizier is (references)

- **The term's home**: a real monorepo at `~/work/midland/packages/hypervizier`
  — ~45 packages: kernel, runner, node, graph, capability, construct, plan,
  time, topology, instance, collections, event-bus, dimensions, behaviour,
  authoring, architecture, transports (redis, websocket), persistence
  (prisma outbox/queue), plus a trait family (`trait-state`, `trait-lifecycle`,
  `trait-events`, `trait-dataflow`, `trait-contract`, `trait-sink`,
  `trait-story`, …).
- **The doctrine, written down**: `~/projects/garden-historical/garden-map/docs/
  HYPERVIZIER-GARDEN-CODEGEN-INTEGRATION-PLAN.md`. Three laws:
  1. **Two trees, never conflated** — the _execution tree_ (what runs, in what
     order, with what dependencies) vs. the _domain tree_ (what the thing IS).
  2. **Machinery flows upward, content stays local** — generic orchestration
     becomes product; consumers keep their domain representation and interpret
     data through the product, never re-owning compiler/loader logic.
  3. **Declared boundaries with a status legend** — every file is Active Core /
     Transitional / Consumer / Preserve-and-Mine / Retire. Edges are law.
     (The garden doc is a third application of the same doctrine — codegen. The
     games are the fourth.)

## The core mechanism, from the source

`@hypervizier/capability` (`hypervizier-capability/src/index.ts`):

> a capability is a named string carrying, as a phantom, the type of what it
> provides; a _collected_ capability is one many drivers provide together —
> each gives one entry keyed by its `id`, a reader gets them all. The
> declaration rides on the name … it imports nothing, so any bundle and any
> project can hold it.

`capability()` makes a name, `collected()` marks it many-owner, `isCollected()`
reads it. Zero imports, so it can live at the bottom of any dependency stack.
The rule the games would inherit: **declarations hold data only — ordering
smarts live in the driver.**

## Evidence in hon-meo-murders (the experiment, running)

- **Dependencies** (`package.json:106-120`): `@hypervizier/{architecture,
  authoring, behavior, capability, construct, dimensions, event-bus, graph,
  kernel, node, runner}` and `@trait/{state,story}` — all `file:` links into
  `~/work/midland`. The whole organizing stack, not a helper lib.
- **Domain tree as graph data**: `GameProgress.campaignStory?: GraphData`
  (`src/core/types.ts`) — the story _is_ a hypervizier graph record in the save.
- **Execution tree as declared capability, in migration right now**:
  `src/core/engine/capabilities/framePhases.ts` —
  `FRAME_PHASES = collected<FramePhaseDeclaration>('game.frame.phases', 'duty')`.
  Its header: _"Phase 2 of the hypervizier extension roadmap: entity-frame
  phase membership as declared data. Each P0-D frame owner declares one entry;
  the driver (`engine/drivers/frame.ts`) derives the ordered schedule from the
  entries."_ This is exactly the roadmap's pending re-principling — imperative
  frame ownership becoming a collection the kernel interprets.
- **The seams stay typed**: `src/core/play/visitContracts.ts` — commands in,
  observations out, presentation behind `VisitPresentationPort`, gameplay
  behind `VisitGameplayFrameAdapter`. React owns none of the execution order.
- Also threaded through physics drivers (`kinematic`, `rapier`), the social
  graph (`campaignStory.ts`, `graphWords.ts`), and entity frames
  (`runEntityFrame.ts`).

## What Phase 3 would look like for dark-fantasy

Not an invented GameSpec — adoption of the mechanism hon-meo is proving:

| dark-fantasy today                                                | hypervizier-shaped Phase 3                                                                                                                              |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| lopoly pass graph (D4)                                            | already an execution tree — the most natural fit; pass membership/edges become collected-capability declarations, the frame driver derives the schedule |
| `main.ts` boot choreography (manual `new Frame/Sfx/Hud/Feedback`) | subsystems contribute capability entries; an engine driver derives boot/frame order                                                                     |
| `WorldSpec` (the one declarative island)                          | the seed — grows as imperative glue becomes declarations                                                                                                |
| kit rooms/dialogue/hero state machines                            | the trait family's territory (lifecycle, events, state)                                                                                                 |
| baked level trio (glb/json/heights)                               | the domain tree — unchanged; already pure data                                                                                                          |
| check-deps DAG                                                    | law-3's machinery already exists; capability _names_ would join spec _types_ as the declared edge                                                       |

The golden suite is the re-principling's oracle: every declaration-ization
step is judged byte-identical, which is a proof standard neither garden nor
hon-meo has.

## What the gate means now (sharper than the hold notes said)

The roadmap's "waits on further experimentation" is now falsifiable:
**watch hon-meo's extension-roadmap Phase 2 land.** Does declaring frame
phases as data survive contact with gameplay — hot frame paths, event
flushing, presentation ports — without the driver degenerating into
config-programming? If it holds, Phase 3 here is a known-good port. If hon-meo
fights it, the verdict is recorded the same way and the seams stay as-is.

Caveat for either outcome: hon-meo consumes hypervizier via `file:` links,
but the blend stance (2026-12-04) says reuse flows through PUBLISHED
PACKAGES. If dark-fantasy ever takes hypervizier packages as a dependency,
they must cross the publishing bar lopoly did (exports map, src/ convention,
a green consumer) — or the mechanism gets re-implemented inside
`@df/engine` the way the capability idea might not need an import at all
(it is ~100 lines, imports nothing).

## Status

No decision changed: Phase 3 and hon-meo integration both remain **on hold,
explicit go required**. This doc exists so the next survey starts from
evidence instead of from the two-line hold notes.
