// Waiting for a page to produce: the poll the golden harness and every
// bake run on. Extracted from four identical copies (golden.ts, the three
// bakes) when the harness became packages/harness.

// waits without awaiting inside a loop (the lint's point: recursion makes
// each step's completion explicit)
export async function waitUntil(
  done: () => boolean | Promise<boolean>,
  tries: number
): Promise<boolean> {
  if (await done()) {
    return true;
  }
  if (tries <= 0) {
    return false;
  }
  await Bun.sleep(100);
  return waitUntil(done, tries - 1);
}

export function fetchOk(url: string): Promise<boolean> {
  return fetch(url)
    .then((r) => r.ok)
    .catch(() => false);
}
