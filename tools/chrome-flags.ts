// Headless-Chrome flags the bake tools need to survive a CI runner.
// Learned the hard way by the golden harness (lopoly/test/golden/
// golden.ts, item 12's Linux hunt): a sandboxed renderer dies SILENTLY
// on kernels with restricted user namespaces (the pages never get to
// error), and SIGKILLed Chromes leak /dev/shm segments that accumulate
// across launches until a later page's renderer dies of exhaustion.
// The bake tools launch the same Chrome on the same runners, so they
// wear the same armour — one place, three tools.
export const RUNNER_FLAGS = [
  // the runner-sandbox class: ephemeral CI machines gain nothing from a
  // sandbox guarding itself, and restricted kernels kill the renderer
  // for trying
  "--no-sandbox",
  "--no-zygote",
  // keep Chrome's shared memory off the capped tmpfs the kills leak into
  "--disable-dev-shm-usage",
];
