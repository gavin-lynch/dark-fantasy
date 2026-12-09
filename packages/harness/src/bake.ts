// One bake page, start to finish: the repo server up, the export page run until its artefacts land, the server
// down; a page that never delivers prints what it left (its own POSTed errors, Chrome's CONSOLE/ERROR lines) and
// exits 1. The tool still writes the artefacts and must process.exit(0) itself (the collector holds the loop open).
import type { chromeNoise, PageRun } from "./chrome.ts";
import { startRepoServer } from "./serve.ts";
import { shootPage } from "./shoot.ts";

export async function bakePage(opts: {
  repo: string;
  port: number;
  /** the export page's URL (also the server's readiness check) */
  url: string;
  /** the tool's log prefix ("bake-gltf", …) */
  label: string;
  run: Omit<PageRun, "url">;
  /** what the failure line says the page did not produce */
  fail: string;
  /** errors the page POSTed home, printed on failure */
  pageErrs?: string[];
  noise?: Parameters<typeof chromeNoise>[1];
}): Promise<void> {
  const serve = await startRepoServer({
    repo: opts.repo,
    port: opts.port,
    check: opts.url,
    tries: 150,
    label: opts.label,
  });
  const got = await shootPage(
    { ...opts.run, url: opts.url },
    {
      label: opts.label,
      fail: opts.fail,
      pageErrs: opts.pageErrs,
      noise: opts.noise,
    }
  );
  serve.kill("SIGKILL");
  if (!got) {
    process.exit(1);
  }
}
