// Scene fingerprint: the byte-identity check for what the bakes and the
// golden suite never see — the live actors, their poses, the AI, the HUD.
// Each title boots with Math.random seeded and the clock faked, runs a
// scripted input for a fixed number of frames, and every `every` frames
// hashes every scene it drew (matrices, geometry, materials) plus the game
// state and the 2D canvases. `--save` records the lists as the baseline
// (tools/.bake/fingerprint/); a plain run compares against it and names the
// first frame that differs. `--no-state` leaves the state hash out of the
// comparison: a change that only reshapes the state (a field renamed, a
// countdown made a Timer) shows the scenes and canvases identical before
// the baseline is re-saved.
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { PORTS } from "@df/harness/ports.ts";
import { join } from "node:path";
import { chromeTail, requireChrome, runPage } from "@df/harness/chrome.ts";
import { startCollector } from "@df/harness/collector.ts";
import { startRepoServer } from "@df/harness/serve.ts";

const repo = join(import.meta.dir, "..");
const scratch = join(import.meta.dir, ".bake");
const baselines = join(scratch, "fingerprint");
const PORT = PORTS.fingerprint;
const COLLECT = 9341;

interface Act {
  at: number;
  down?: string;
  up?: string;
  go?: [number, number, number | null];
}
interface Script {
  frames: number;
  every: number;
  needsGame?: boolean;
  acts: Act[];
}

const hold = (code: string, from: number, to: number): Act[] => [
  { at: from, down: code },
  { at: to, up: code },
];
const taps = (code: string, from: number, to: number, gap: number): Act[] => {
  const acts: Act[] = [];
  for (let f = from; f < to; f += gap) {
    acts.push(...hold(code, f, f + 2));
  }
  return acts;
};

const PAGES: { name: string; path: string; script: Script }[] = [
  {
    name: "dark-fantasy",
    path: "/apps/dark-fantasy/index.html?play&fps=60",
    script: {
      frames: 1500,
      every: 30,
      needsGame: true,
      acts: [
        // the village: walk, swing, jump, roll
        ...hold("KeyW", 20, 200),
        ...taps("KeyF", 60, 140, 14),
        ...hold("Space", 150, 160),
        ...hold("ShiftLeft", 175, 178),
        ...hold("KeyD", 120, 190),
        // the graveyard: the buried thralls rise
        { at: 220, go: [-33.5, -1.5, 180] },
        ...hold("KeyW", 240, 330),
        ...taps("KeyF", 300, 520, 16),
        ...hold("KeyA", 380, 430),
        // the courtyard: the brute, the thralls and a bat
        { at: 540, go: [0, -70, 180] },
        ...hold("KeyW", 560, 640),
        ...taps("KeyF", 600, 820, 15),
        ...hold("ShiftLeft", 700, 703),
        // the Grand Stair's bats
        { at: 840, go: [1, -30, 180] },
        ...hold("KeyW", 850, 960),
        ...taps("KeyF", 900, 1040, 18),
        // the ridge thrall, then the camera turning
        { at: 1060, go: [33, -38, 180] },
        ...hold("KeyW", 1070, 1150),
        ...taps("KeyF", 1100, 1260, 16),
        ...hold("ArrowLeft", 1270, 1330),
        // back to the village to watch the villagers and the mere
        { at: 1340, go: [1.9, 8, 180] },
        ...hold("KeyS", 1350, 1450),
      ],
    },
  },
  {
    name: "blank",
    path: "/examples/blank/index.html",
    script: {
      frames: 600,
      every: 30,
      acts: [
        ...hold("KeyW", 30, 250),
        ...hold("KeyD", 120, 200),
        ...hold("Space", 160, 170),
        ...hold("ShiftLeft", 260, 263),
        ...hold("KeyA", 300, 420),
        ...hold("KeyW", 320, 520),
        ...hold("ArrowLeft", 430, 480),
      ],
    },
  },
];

interface PrintReport {
  prints: string[];
  errors: string[];
  scenes: number;
}

const args = process.argv.slice(2);
const save = args.includes("--save");
const noState = args.includes("--no-state");
/** frame:scene:state:canvas, the state dropped under --no-state */
const compared = (line: string | undefined) => {
  if (!(noState && line)) {
    return line;
  }
  const [frame, scene, , canvas] = line.split(":");
  return `${frame}:${scene}:${canvas}`;
};
const only = args.filter((a) => !a.startsWith("--"));
const pages = only.length ? PAGES.filter((p) => only.includes(p.name)) : PAGES;

requireChrome("fingerprint");
mkdirSync(baselines, { recursive: true });

const reports = new Map<string, PrintReport>();
startCollector(COLLECT, {
  "/print": async (req, url) => {
    reports.set(
      url.searchParams.get("page") ?? "",
      (await req.json()) as PrintReport
    );
  },
});
const base = `http://localhost:${PORT}`;
const serve = await startRepoServer({
  repo,
  port: PORT,
  check: `${base}/tools/fingerprint/index.html`,
  tries: 150,
  label: "fingerprint",
});

async function print(page: (typeof PAGES)[number]): Promise<boolean> {
  const profile = join(scratch, `print-profile-${page.name}`);
  rmSync(profile, { recursive: true, force: true });
  const url = `${base}/tools/fingerprint/index.html?app=${encodeURIComponent(page.path)}&collect=${COLLECT}&script=${encodeURIComponent(JSON.stringify(page.script))}`;
  const { tail } = await runPage({
    url,
    profile,
    done: () => reports.has(page.path),
    tries: 1800,
    consoleLog: true,
    window: "640,360",
  });
  const report = reports.get(page.path);
  if (!report) {
    console.log(`fingerprint: ${page.name} sent nothing`);
    console.log(chromeTail(tail));
    return false;
  }
  if (report.errors.length > 0) {
    console.log(`fingerprint: ${page.name} page errors:`);
    for (const err of report.errors.slice(0, 5)) {
      console.log(`  ${err.slice(0, 400)}`);
    }
  }
  const file = join(baselines, `${page.name}.json`);
  if (save || !existsSync(file)) {
    writeFileSync(file, JSON.stringify(report.prints, null, 1));
    console.log(
      `fingerprint: ${page.name} baseline saved (${report.prints.length} prints, ${report.scenes} scenes)`
    );
    return report.errors.length === 0;
  }
  const want = JSON.parse(readFileSync(file, "utf8")) as string[];
  const first = want.findIndex(
    (w, i) => compared(w) !== compared(report.prints[i])
  );
  if (first < 0 && want.length === report.prints.length) {
    console.log(
      `fingerprint: ${page.name} identical${noState ? " (state not compared)" : ""} (${want.length} prints, ${report.scenes} scenes)`
    );
    return report.errors.length === 0;
  }
  console.log(`fingerprint: ${page.name} DIFFERS from print ${first}:`);
  console.log(`  want ${want[first]}`);
  console.log(`  got  ${report.prints[first]}`);
  return false;
}

let failed = 0;
for (const page of pages) {
  // one Chrome at a time
  // biome-ignore lint/performance/noAwaitInLoops: each page is reaped before the next launches
  failed += (await print(page)) ? 0 : 1;
}
serve.kill("SIGKILL");
process.exit(failed > 0 ? 1 : 0);
