// One page shot with its post-mortem: run the page, and if its artefact never landed say so — what it did not
// produce, the errors the page POSTed home, Chrome's CONSOLE/ERROR lines and, when asked, the raw stderr tail.
// Whether that is fatal is the caller's verdict.
import type { PageRun } from "./chrome.ts";
import { chromeNoise, chromeTail, runPage } from "./chrome.ts";

export interface ShotReport {
  /** the tool's log prefix ("bake", "golden", …) */
  label: string;
  /** what the failure line says the page did not produce */
  fail: string;
  /** errors the page POSTed home, printed on failure */
  pageErrs?: string[];
  noise?: Parameters<typeof chromeNoise>[1];
  /** also print the raw stderr tail (what a dead browser actually said) */
  tail?: boolean;
}

export async function shootPage(
  run: PageRun,
  report: ShotReport
): Promise<boolean> {
  const { got, tail } = await runPage(run);
  if (got) {
    return true;
  }
  console.log(`${report.label}: ${report.fail}`);
  for (const err of report.pageErrs ?? []) {
    console.log("   page:", err.slice(0, 300));
  }
  const noise = chromeNoise(tail, report.noise);
  if (noise) {
    console.log(noise);
  }
  if (report.tail) {
    console.log(chromeTail(tail));
  }
  return false;
}
