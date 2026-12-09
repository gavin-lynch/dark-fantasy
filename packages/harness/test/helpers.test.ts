// The harness's pure helpers: reading a dead browser's stderr and writing the
// bakes' module pages.
import { describe, expect, test } from "bun:test";
import { chromeNoise, chromeTail } from "../src/chrome.ts";
import { modulePage } from "../src/importmap.ts";

const tail = [
  "[1:2:INFO] starting\n[3:4:ERROR] gpu ",
  "process lost\nCONSOLE(12) loaded\n",
  "CONSOLE(13) Download the React DevTools\n\n[5:6:ERROR] shm\n",
];

describe("chrome stderr", () => {
  test("chromeNoise keeps the CONSOLE and ERROR lines across chunk breaks", () => {
    expect(chromeNoise(tail).split("\n")).toEqual([
      "[3:4:ERROR] gpu process lost",
      "CONSOLE(12) loaded",
      "CONSOLE(13) Download the React DevTools",
      "[5:6:ERROR] shm",
    ]);
  });
  test("chromeNoise keeps the last `lines`, less the ignored", () => {
    expect(chromeNoise(tail, { lines: 2, ignore: ["DevTools"] })).toBe(
      "CONSOLE(12) loaded\n[5:6:ERROR] shm"
    );
  });
  test("chromeTail is the last non-blank lines, indented", () => {
    expect(chromeTail(tail, 2)).toBe(
      "   stderr tail:\n  CONSOLE(13) Download the React DevTools\n  [5:6:ERROR] shm"
    );
  });
});

describe("module pages", () => {
  test("modulePage runs one module under the local import map", () => {
    const page = modulePage("bake", "/tools/bake.ts");
    expect(page).toContain("<title>bake</title>");
    expect(page).toContain(
      '<script type="module" src="/tools/bake.ts"></script>'
    );
    const map = page.slice(
      page.indexOf('<script type="importmap">') + 25,
      page.indexOf("</script>")
    );
    expect(Object.keys(JSON.parse(map).imports)).toContain("three");
  });
});
