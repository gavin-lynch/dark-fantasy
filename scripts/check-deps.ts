// Dependency-direction guard for the Phase-2 layout (docs/roadmap.md):
//   engine/            three + lopoly (the latter ONLY through the adapter,
//                      engine/ps1.ts — the auditable door)
//   src/std/           engine + std — never game
//   src/game/          anything
//   render/lopoly/     nothing outside itself (a package: no engine, no src)
// Specifiers are RESOLVED, not pattern-guessed — "../src/index.ts" from
// lopoly/src/backends is internal, while the same words elsewhere are an
// escape, and only the resolved path knows the difference.
// Run with `bun run deps` (part of `bun run verify`). Exit 1 lists violations.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

const HERE = resolve(import.meta.dir, "..");
const IN = (path: string, ...roots: string[]) =>
  roots.some((root) => path === root || path.startsWith(`${root}/`));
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

const SRC = join(HERE, "src");
const LOPOLY = resolve(HERE, "render", "lopoly");
const ENGINE = resolve(HERE, "engine");

let bad = 0;
const specifiers = (text: string) => [
  ...[...text.matchAll(/from (?<spec>"[^"]+")/g)].map((m) => m[1].slice(1, -1)),
  ...[...text.matchAll(/import\((?<spec>"[^"]+")\)/g)].map((m) =>
    m[1].slice(1, -1)
  ),
];
const violation = (file: string, why: string, spec: string) => {
  console.log(`${relative(HERE, file)}: ${why} ("${spec}")`);
  bad += 1;
};
const target = (file: string, spec: string) =>
  spec.startsWith(".") ? resolve(dirname(file), spec) : "";

// engine: content-free systems layer; lopoly only via the ps1.ts door
for (const f of walk(ENGINE)) {
  for (const s of specifiers(readFileSync(f, "utf8"))) {
    if (s === "@df/kit" || s.startsWith("@df/kit/")) {
      violation(f, "engine may not import the kit", s);
      continue;
    }
    const t = target(f, s);
    if (!t) {
      continue;
    }
    if (IN(t, SRC)) {
      violation(f, "engine may not import the game's tiers", s);
    } else if (IN(t, LOPOLY) && !f.endsWith("ps1.ts")) {
      violation(f, "only the adapter (engine/ps1.ts) may import lopoly", s);
    }
  }
}

// src tiers: internal direction law; the lopoly door moved to the engine.
// Static imports ONLY, exactly as the old law: the dynamic edge
// src/std/player.ts:211 (import("../game/level.ts").World, type-only) is a
// content leak the kit audit (roadmap item 15) must fix structurally —
// sword.ts already shows the convention ("typed structurally, game satisfies").
const ALLOWED: Record<string, string[]> = {
  std: [join(SRC, "std")],
  game: [join(SRC, "std"), join(SRC, "game")],
};
for (const tier of ["std", "game"] as const) {
  for (const f of readdirSync(join(SRC, tier))) {
    if (!f.endsWith(".ts")) {
      continue;
    }
    const file = join(SRC, tier, f);
    const text = readFileSync(file, "utf8");
    for (const s of [...text.matchAll(/from (?<spec>"[^"]+")/g)].map((m) =>
      m[1].slice(1, -1)
    )) {
      if (s === "lopoly" || s.startsWith("@df/engine")) {
        continue; // the engine edge is always allowed (engine cannot
      } // import either tier, which the scan above guarantees)
      if (s === "@df/kit" || s.startsWith("@df/kit/")) {
        continue; // kit is std's own name; src-relative law covers it
      }
      const t = target(file, s);
      if (!t) {
        continue;
      }
      if (IN(t, LOPOLY)) {
        violation(
          file,
          "src may not import lopoly (only engine/ps1.ts does)",
          s
        );
      } else if (IN(t, SRC) && !IN(t, ...ALLOWED[tier])) {
        violation(file, `src/${tier} may not import that tier`, s);
      }
    }
  }
}

// lopoly: the publishable package sees nothing of the game
for (const f of walk(join(LOPOLY, "src")).concat(
  walk(join(LOPOLY, "example"))
)) {
  for (const s of specifiers(readFileSync(f, "utf8"))) {
    if (s.startsWith("@df/")) {
      violation(f, "lopoly may not import the game's packages", s);
      continue;
    }
    const t = target(f, s);
    if (t && !IN(t, LOPOLY)) {
      violation(
        f,
        "lopoly may not leave the package (it must stay a package)",
        s
      );
    }
  }
}

if (bad) {
  console.log(`\n${bad} dependency-direction violation(s)`);
  process.exit(1);
}
console.log("dependency directions ok");
