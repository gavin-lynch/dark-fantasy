// Boot smoke: every runnable page must come up in headless Chrome, draw
// for a run of frames, and say nothing alarming on the way. Typecheck and
// unit tests cannot see a broken import map, a module that fails to link,
// or a throw on the first frame; this does.
import { mkdirSync, rmSync } from "node:fs";
import { PORTS } from "@df/harness/ports.ts";
import { join } from "node:path";
import { chromeTail, requireChrome, runPage } from "@df/harness/chrome.ts";
import { startCollector } from "@df/harness/collector.ts";
import { startRepoServer } from "@df/harness/serve.ts";

const repo = join(import.meta.dir, "..");
const scratch = join(import.meta.dir, ".bake");
const PORT = PORTS.smoke;
const COLLECT = 9340;
const FRAMES = 120;

// `bun tools/smoke.ts [page path...]` checks just those pages
const pages =
  process.argv.length > 2
    ? process.argv.slice(2).map((path) => ({ name: path, path }))
    : [
        { name: "dark-fantasy", path: "/apps/dark-fantasy/index.html" },
        { name: "blank", path: "/examples/blank/index.html" },
      ];

interface SmokeReport {
  frames: number;
  canvases: number;
  errors: string[];
}

// Chrome forwards page console lines on stderr; these are the ones that
// mean the page did not load as written
const LOAD_FAILURES = [
  /Uncaught/,
  /Failed to load/,
  /does not provide an export/,
];

requireChrome("smoke");
mkdirSync(scratch, { recursive: true });

const reports = new Map<string, SmokeReport>();
startCollector(COLLECT, {
  "/smoke": async (req, url) => {
    reports.set(
      url.searchParams.get("page") ?? "",
      (await req.json()) as SmokeReport
    );
  },
});

const base = `http://localhost:${PORT}`;
const serve = await startRepoServer({
  repo,
  port: PORT,
  check: `${base}/tools/smoke/index.html`,
  tries: 150,
  label: "smoke",
});

/** boot one page; true when it came up clean */
async function smoke(page: { name: string; path: string }): Promise<boolean> {
  const profile = join(
    scratch,
    `smoke-profile-${page.name.replace(/\W+/g, "-")}`
  );
  rmSync(profile, { recursive: true, force: true });
  const { tail } = await runPage({
    url: `${base}/tools/smoke/index.html?app=${encodeURIComponent(page.path)}&frames=${FRAMES}&collect=${COLLECT}`,
    profile,
    done: () => reports.has(page.path),
    tries: 600,
    consoleLog: true,
  });
  const report = reports.get(page.path);
  const consoleFailures = tail
    .join("")
    .split(/\r?\n/)
    .filter(
      (line) =>
        line.includes("CONSOLE") &&
        LOAD_FAILURES.some((pattern) => pattern.test(line))
    );
  const problems = [
    ...(report ? [] : [`no report after ${FRAMES} frames`]),
    ...(report && report.canvases === 0 ? ["no sized canvas"] : []),
    ...(report?.errors ?? []),
    ...new Set(consoleFailures),
  ];
  if (problems.length === 0) {
    console.log(
      `smoke: ${page.name} ok (${report?.frames} frames, ${report?.canvases} canvas)`
    );
    return true;
  }
  console.log(`smoke: ${page.name} FAILED`);
  for (const problem of problems) {
    console.log(`  ${problem}`);
  }
  if (!report) {
    console.log(chromeTail(tail));
  }
  return false;
}

// one Chrome at a time: each page is reaped before the next launches
async function smokeAll(rest: typeof pages, failures = 0): Promise<number> {
  const [page, ...after] = rest;
  if (!page) {
    return failures;
  }
  return smokeAll(after, failures + ((await smoke(page)) ? 0 : 1));
}

const failed = await smokeAll(pages);
serve.kill("SIGKILL");
process.exit(failed > 0 ? 1 : 0); // the collector would otherwise hold the loop open
