// Launching one headless-Chrome page and reaping it: the dance the golden
// suite and all three bakes used to each carry their own copy of, learned
// the hard way across the CI flake hunt (render/test/golden, item 12's
// Linux hunt). One kernel now; the callers keep their verdicts.
//
// The laws this encodes, all of them paid for in silent no-shows:
//   - no --virtual-time-budget unless the page is purely CPU-bound: it
//     races createImageBitmap completions (internal tasks, not pending
//     network) and ends pages mid-decode, exit 0, no POST;
//   - stderr must be drained from spawn: --enable-logging=stderr forwards
//     the page's console, Chrome spams display/crashpad lines too, and an
//     unread OS pipe (64 KB) blocks its logging — which can wedge a page
//     mid-run with no POST at all;
//   - a profile per page: SIGKILLed Chromes hold a shared profile's
//     singleton socket, and a launch that cannot take it over silently
//     loads nothing;
//   - the child is reaped (await exited) before the next launch, same run
//     or next run;
//   - the runner flags below: a sandboxed renderer dies SILENTLY on
//     kernels with restricted user namespaces (the pages never get to
//     error), and SIGKILLed Chromes leak /dev/shm segments that accumulate
//     across launches until a later page's renderer dies of exhaustion.
import { existsSync, readdirSync, rmSync } from "node:fs";
import { waitUntil } from "./wait.ts";

export const CHROME =
  process.env.CHROME ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

/** die if this machine has no Chrome at CHROME (the message the runners'
 *  setup steps answer to) */
export function requireChrome(label: string): void {
  if (!existsSync(CHROME)) {
    console.log(`${label}: no Chrome at ${CHROME} — set CHROME=`);
    process.exit(1);
  }
}

// the runner-sandbox class: ephemeral CI machines gain nothing from a
// sandbox guarding itself, and restricted kernels kill the renderer
// for trying
export const RUNNER_FLAGS = [
  "--no-sandbox",
  "--no-zygote",
  // keep Chrome's shared memory off the capped tmpfs the kills leak into
  "--disable-dev-shm-usage",
];

export interface PageRun {
  /** the page URL to open */
  url: string;
  /** this page's own --user-data-dir */
  profile: string;
  /** true when the artefact the page POSTs has landed */
  done: () => boolean | Promise<boolean>;
  /** waitUntil budget: 100 ms per try */
  tries: number;
  /** --enable-unsafe-webgpu: Chrome's flag is inert where the API is
   *  already default-on (macOS), and WITHOUT it Linux headless (the CI
   *  runners) never exposes navigator.gpu — native pages would "skip
   *  honestly" forever without a single red line */
  webgpu?: boolean;
  /** --enable-logging=stderr --v=0: the page's console arrives on stderr */
  consoleLog?: boolean;
  /** --virtual-time-budget=N, for the purely CPU-bound pages only (see
   *  the laws above: anything decode- or network-bound must not use it) */
  budget?: number;
  /** --window-size, default 640,480 */
  window?: string;
}

export interface PageOutcome {
  got: boolean;
  /** the last stderr chunks (diagnostics, not a stream to finish) */
  tail: string[];
}

/** spawn → drain → wait → SIGKILL → reap. Returns whether the artefact
 *  landed and the stderr tail; printing the post-mortem is the caller's
 *  (each tool reports its own verdicts). */
export async function runPage(run: PageRun): Promise<PageOutcome> {
  const chrome = Bun.spawn(
    [
      CHROME,
      "--headless=new",
      "--mute-audio",
      "--autoplay-policy=user-gesture-required",
      "--disable-gpu-sandbox",
      ...(run.webgpu ? ["--enable-unsafe-webgpu"] : []),
      ...RUNNER_FLAGS,
      ...(run.consoleLog ? ["--enable-logging=stderr", "--v=0"] : []),
      `--user-data-dir=${run.profile}`,
      `--window-size=${run.window ?? "640,480"}`,
      ...(run.budget ? [`--virtual-time-budget=${run.budget}`] : []),
      run.url,
    ],
    { stdio: ["ignore", "ignore", "pipe"] }
  );
  const tail: string[] = [];
  chrome.stderr
    .pipeTo(
      new WritableStream({
        write(chunk) {
          tail.push(new TextDecoder().decode(chunk));
          while (tail.length > 64) {
            tail.shift();
          }
        },
      })
    )
    .catch(() => undefined); // the stream ends when Chrome dies
  const got = await waitUntil(run.done, run.tries);
  chrome.kill("SIGKILL");
  await chrome.exited; // reaped before the next page's launch
  return { got, tail };
}

/** the post-mortem lines a silent page left on stderr: CONSOLE/ERROR for
 *  the quick read — but never the only read (the filter's assumptions hid
 *  the runner's first two failure classes; print chromeTail alongside).
 *  The last `lines` of them, less any containing an `ignore` string. */
export function chromeNoise(
  tail: string[],
  { lines = 6, ignore = [] }: { lines?: number; ignore?: string[] } = {}
): string {
  return tail
    .join("")
    .split(/\r?\n/)
    .filter(
      (line) =>
        (line.includes("CONSOLE") || line.includes("ERROR")) &&
        !ignore.some((noise) => line.includes(noise))
    )
    .slice(-lines)
    .join("\n");
}

/** the raw last words: what a dead browser actually said */
export function chromeTail(tail: string[], lineCount = 20): string {
  return (
    "   stderr tail:\n  " +
    tail
      .join("")
      .split(/\r?\n/)
      .filter((line) => line.trim() !== "")
      .slice(-lineCount)
      .join("\n  ")
  );
}

/** defence in depth against the shm leak class: whatever a previous kill
 *  left in /dev/shm, gone; harmless on macOS, where the dir does not hold
 *  Chrome segments */
export function sweepShm(): void {
  if (!existsSync("/dev/shm")) {
    return;
  }
  for (const file of readdirSync("/dev/shm")) {
    if (file.startsWith("com.google.")) {
      rmSync(`/dev/shm/${file}`, { force: true });
    }
  }
}
