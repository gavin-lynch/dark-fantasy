// Dependency-direction guard for the tiered layout (docs/engine-split-plan.md):
//   engine/ may import only engine/
//   std/    may import engine/ and std/
//   game/   may import anything
//   lopoly/ imports nothing from src/ (a package in the making), and src/
//           reaches it only through the adapter, engine/ps1.ts
// Run with `bun run deps` (part of `bun run verify`). Exit 1 lists violations.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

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

// lopoly is a standalone package in the making (docs/psx-engine-design.md):
// it may not import src/ at all. The game reaches lopoly through exactly one
// file — the adapter, src/engine/ps1.ts — so the bridge stays auditable:
// any other src/ file importing lopoly/ is drift, not dogfooding.
const HERE = join(import.meta.dir, "..");
const lopolyDir = join(HERE, "render", "lopoly");
const walk = (dir: string): string[] => {
  const out: string[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) {
      out.push(...walk(join(dir, e.name)));
    } else if (e.name.endsWith(".ts")) {
      out.push(join(dir, e.name));
    }
  }
  return out;
};
for (const f of walk(join(lopolyDir, "src")).concat(
  walk(join(lopolyDir, "example"))
)) {
  if (
    /from "[^"]*\/src\/(?<tier>engine|std|game)\//.test(readFileSync(f, "utf8"))
  ) {
    console.log(
      `${relative(f)}: lopoly may not import the game's src/ (it must stay a package)`
    );
    bad += 1;
  }
}
for (const tier of ["engine", "std", "game"] as const) {
  for (const f of readdirSync(join(HERE, "src", tier))) {
    if (
      f.endsWith(".ts") &&
      f !== "ps1.ts" &&
      readFileSync(join(HERE, "src", tier, f), "utf8").includes("lopoly/")
    ) {
      console.log(
        `src/${tier}/${f}: only the adapter (ps1.ts) may import lopoly/`
      );
      bad += 1;
    }
  }
}
if (bad) {
  console.log(`\n${bad} dependency-direction violation(s)`);
  process.exit(1);
}
console.log("dependency directions ok");
