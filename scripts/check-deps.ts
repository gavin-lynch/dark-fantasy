// Dependency-direction guard for the Phase-2 layout (docs/roadmap.md).
// Four packages, one matrix, and RESOLVED paths — not pattern guesses:
// "../src/index.ts" from a nested lopoly folder is internal, the same words
// elsewhere are an escape; only the resolved target knows the difference.
//
//   packages/lopoly  nothing outside itself          (the publishable package)
//   engine         three + lopoly via ps1.ts ONLY    (systems, content-free)
//   kit            three + engine + kit              (mechanics, no content)
//   src/game       anything                          (the content)
//   engine contracts  other contracts only            (three-free, portable)
//
// Kit types what it needs of the game structurally (sword.ts, rooms.ts: the
// game satisfies the shape), so no kit file reaches into a title, statically
// or through import(). Run with `bun run deps` (part of `bun run verify`).
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

const HERE = resolve(import.meta.dir, "..");
const walk = (dir: string): string[] => {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      out.push(...walk(join(dir, entry.name)));
    } else if (entry.name.endsWith(".ts")) {
      out.push(join(dir, entry.name));
    }
  }
  return out;
};
const isUnder = (path: string, ...roots: string[]) =>
  roots.some((root) => path === root || path.startsWith(`${root}/`));
const LOPOLY = resolve(HERE, "packages", "lopoly");
const ENGINE = resolve(HERE, "packages", "engine");
const KIT = resolve(HERE, "packages", "kit");
const GAME = resolve(HERE, "apps", "dark-fantasy");
const HARNESS = resolve(HERE, "packages", "harness");

let bad = 0;
const violation = (file: string, why: string, spec: string) => {
  console.log(`${relative(HERE, file)}: ${why} ("${spec}")`);
  bad += 1;
};
const statics = (text: string) => [
  ...[...text.matchAll(/from (?<spec>"[^"]+")/g)].map((match) =>
    match[1].slice(1, -1)
  ),
];
const resolved = (file: string, spec: string) =>
  spec.startsWith("./") || spec.startsWith("../")
    ? resolve(dirname(file), spec)
    : null;

// every package may import itself and any bare external (three, rapier)
// the matrix says which OTHER resolved roots it may reach
const MATRIX: Record<string, { dir: string[]; allow: string[] }> = {
  lopoly: { dir: [join(LOPOLY, "src"), join(LOPOLY, "example")], allow: [] },
  engine: { dir: [ENGINE], allow: [LOPOLY] },
  kit: { dir: [KIT], allow: [ENGINE] },
  game: { dir: [GAME], allow: [ENGINE, KIT] },
  harness: { dir: [HARNESS], allow: [] },
};

for (const [name, rule] of Object.entries(MATRIX)) {
  const SELF = {
    lopoly: LOPOLY,
    engine: ENGINE,
    kit: KIT,
    game: GAME,
    harness: HARNESS,
  }[name];
  const files = rule.dir.flatMap(walk);
  for (const file of files) {
    for (const spec of statics(readFileSync(file, "utf8"))) {
      const selfTarget = resolved(file, spec);
      if (selfTarget && isUnder(selfTarget, SELF)) {
        continue; // internal imports are the package's own business
      }
      // the engine door: lopoly is importable ONLY through engine/ps1.ts
      if (name === "engine" && spec.startsWith("lopoly")) {
        if (!file.endsWith("ps1.ts")) {
          violation(
            file,
            "only the adapter (engine/ps1.ts) imports lopoly",
            spec
          );
        }
        continue;
      }
      if (spec.startsWith("@df/harness")) {
        violation(
          file,
          "harness is tooling — no package or app imports it",
          spec
        );
        continue;
      }
      if (spec.startsWith("@df/kit")) {
        if (name === "engine" || name === "lopoly") {
          violation(file, `${name} may not import the kit`, spec);
        }
        continue;
      }
      if (spec.startsWith("@df/engine")) {
        if (name === "lopoly") {
          violation(file, "lopoly may not import the engine", spec);
        }
        continue;
      }
      if (spec === "lopoly" || spec.startsWith("lopoly/")) {
        if (name !== "engine") {
          violation(
            file,
            `${name} may not import lopoly (engine/ps1.ts only)`,
            spec
          );
        }
        continue;
      }
      const target = resolved(file, spec);
      if (target === null) {
        continue; // bare external
      }
      if (isUnder(target, LOPOLY, ENGINE, KIT, GAME)) {
        if (isUnder(target, LOPOLY) && name !== "engine") {
          violation(file, "only engine/ps1.ts may reach lopoly", spec);
        } else if (isUnder(target, ENGINE) && name === "lopoly") {
          violation(file, "lopoly may not import the engine", spec);
        } else if (
          isUnder(target, KIT) &&
          (name === "lopoly" || name === "engine")
        ) {
          violation(file, `${name} may not import the kit`, spec);
        } else if (isUnder(target, GAME) && name !== "game") {
          violation(file, `${name} may not import the game`, spec);
        }
      } else if (name === "lopoly") {
        violation(file, "lopoly may not leave the package", spec);
      }
    }
  }
}

// the engine's contracts: the shared shapes and maths any title (or a host
// with no three.js at all) can adopt. A contract imports only other
// contracts: no three, no lopoly, no physics, no kit, no title.
const CONTRACTS = new Set(
  [
    "bindings",
    "camera",
    "env",
    "events",
    "feel",
    "intents",
    "locomotion",
    "motion",
    "particles",
    "paths",
    "pose",
    "scheduler",
    "timeline",
    "v3",
    "volumes",
  ].map((contract) => join(ENGINE, "src", `${contract}.ts`))
);
for (const file of CONTRACTS) {
  for (const spec of statics(readFileSync(file, "utf8"))) {
    const target = resolved(file, spec);
    if (target === null) {
      violation(file, "a contract imports no package", spec);
    } else if (!CONTRACTS.has(target)) {
      violation(file, "a contract imports only other contracts", spec);
    }
  }
}

if (bad) {
  console.log(`\n${bad} dependency-direction violation(s)`);
  process.exit(1);
}
console.log("dependency directions ok");
