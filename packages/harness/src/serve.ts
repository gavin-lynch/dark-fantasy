// The repo's own static server (serve.ts at the root), spawned for a run
// of pages and waited on until it answers. The shape all four browser
// tools used to duplicate: spawn, poll a page URL, die with the tool's own
// label when it never comes up.
import type { Subprocess } from "bun";
import { spawn } from "bun";
import { fetchOk, waitUntil } from "./wait.ts";

export async function startRepoServer(opts: {
  /** the repo root serve.ts runs from */
  repo: string;
  port: number;
  /** a page URL it must serve before Chrome launches */
  check: string;
  tries: number;
  /** the tool's log prefix ("golden", "bake", …) */
  label: string;
}): Promise<Subprocess<"ignore", "ignore", "ignore">> {
  const serve = spawn(["bun", "serve.ts", String(opts.port)], {
    cwd: opts.repo,
    stdio: ["ignore", "ignore", "ignore"],
  });
  if (!(await waitUntil(() => fetchOk(opts.check), opts.tries))) {
    console.log(`${opts.label}: serve.ts did not come up`);
    serve.kill("SIGKILL");
    process.exit(1);
  }
  return serve;
}
