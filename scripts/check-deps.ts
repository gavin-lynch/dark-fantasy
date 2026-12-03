// Dependency-direction guard for the tiered layout (docs/engine-split-plan.md):
//   engine/ may import only engine/
//   std/    may import engine/ and std/
//   game/   may import anything
// Run with `bun run deps` (part of `bun run verify`). Exit 1 lists violations.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ALLOWED: Record<string, string[]> = {
  engine: ["engine"],
  std: ["engine", "std"],
  game: ["engine", "std", "game"],
};

let bad = 0;
for (const tier of ["engine", "std", "game"] as const) {
  const dir = join(import.meta.dir, "..", "src", tier);
  for (const f of readdirSync(dir)) {
    if (!f.endsWith(".ts")) {
      continue;
    }
    const text = readFileSync(join(dir, f), "utf8");
    const hits = [
      ...text.matchAll(
        /from "\.\.\/(?<tier>engine|std|game)\/[a-z0-9-]+\.ts"/g
      ),
    ].filter((m) => !ALLOWED[tier].includes(m[1]));
    for (const m of hits) {
      console.log(`src/${tier}/${f}: may not import ${m[1]}/ ("${m[0]}")`);
      bad += 1;
    }
  }
}
if (bad) {
  console.log(`\n${bad} dependency-direction violation(s)`);
  process.exit(1);
}
console.log("dependency directions ok");
