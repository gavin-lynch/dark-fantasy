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
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) {
      out.push(...walk(join(dir, e.name)));
    } else if (e.name.endsWith(".ts")) {
      out.push(join(dir, e.name));
    }
  }
  return out;
};
const IN = (path: string, ...roots: string[]) =>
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
  ...[...text.matchAll(/from (?<spec>"[^"]+")/g)].map((m) => m[1].slice(1, -1)),
];
const resolved = (file: string, s: string) =>
  s.startsWith("./") || s.startsWith("../") ? resolve(dirname(file), s) : null;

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
  for (const f of files) {
    for (const s of statics(readFileSync(f, "utf8"))) {
      const t0 = resolved(f, s);
      if (t0 && IN(t0, SELF)) {
        continue; // internal imports are the package's own business
      }
      // the engine door: lopoly is importable ONLY through engine/ps1.ts
      if (name === "engine" && s.startsWith("lopoly")) {
        if (!f.endsWith("ps1.ts")) {
          violation(f, "only the adapter (engine/ps1.ts) imports lopoly", s);
        }
        continue;
      }
      if (s.startsWith("@df/harness")) {
        violation(f, "harness is tooling — no package or app imports it", s);
        continue;
      }
      if (s.startsWith("@df/kit")) {
        if (name === "engine" || name === "lopoly") {
          violation(f, `${name} may not import the kit`, s);
        }
        continue;
      }
      if (s.startsWith("@df/engine")) {
        if (name === "lopoly") {
          violation(f, "lopoly may not import the engine", s);
        }
        continue;
      }
      if (s === "lopoly" || s.startsWith("lopoly/")) {
        if (name !== "engine") {
          violation(f, `${name} may not import lopoly (engine/ps1.ts only)`, s);
        }
        continue;
      }
      const t = resolved(f, s);
      if (t === null) {
        continue; // bare external
      }
      if (IN(t, LOPOLY, ENGINE, KIT, GAME)) {
        if (IN(t, LOPOLY) && name !== "engine") {
          violation(f, "only engine/ps1.ts may reach lopoly", s);
        } else if (IN(t, ENGINE) && name === "lopoly") {
          violation(f, "lopoly may not import the engine", s);
        } else if (IN(t, KIT) && (name === "lopoly" || name === "engine")) {
          violation(f, `${name} may not import the kit`, s);
        } else if (IN(t, GAME) && name !== "game") {
          violation(f, `${name} may not import the game`, s);
        }
      } else if (name === "lopoly") {
        violation(f, "lopoly may not leave the package", s);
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
  ].map((n) => join(ENGINE, "src", `${n}.ts`))
);
for (const f of CONTRACTS) {
  for (const s of statics(readFileSync(f, "utf8"))) {
    const t = resolved(f, s);
    if (t === null) {
      violation(f, "a contract imports no package", s);
    } else if (!CONTRACTS.has(t)) {
      violation(f, "a contract imports only other contracts", s);
    }
  }
}

if (bad) {
  console.log(`\n${bad} dependency-direction violation(s)`);
  process.exit(1);
}
console.log("dependency directions ok");
