// Dependency-direction guard: one table of packages and what each may
// import, judged on RESOLVED targets, not pattern guesses ("../src/x.ts"
// from a nested folder is internal; the same words elsewhere are an
// escape — only the resolved path knows the difference).
//
//   core     nothing outside itself, not even three   (three-free, portable)
//   lopoly   nothing outside itself but its externals (the publishable renderer)
//   engine   core, and lopoly through ps1.ts ONLY      (systems, content-free)
//   kit      core, engine                              (mechanics, no content)
//   game     core, engine, kit                         (the content)
//   harness  nothing; and nothing imports it           (tooling only)
//
// Core's no-DOM rule is the compiler's: packages/core/tsconfig.json has no
// DOM lib. The served pages' import maps must equal importmap.json. Run with `bun run deps` (part of `bun run verify`).
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { cdnPackage, readImportMap } from "@df/harness/importmap.ts";

const HERE = resolve(import.meta.dir, "..");

interface Rule {
  /** the package's root, for resolving relative imports */
  root: string;
  /** the folders whose files are checked */
  dirs: string[];
  /** the bare specifiers that name it */
  names: string[];
  /** the other packages it may import */
  allow: string[];
  /** bare externals (three, rapier) are allowed unless this is set */
  noExternals?: boolean;
}

const pkg = (...parts: string[]) => resolve(HERE, ...parts);
const RULES: Record<string, Rule> = {
  core: {
    root: pkg("packages", "core"),
    dirs: [pkg("packages", "core", "src")],
    names: ["@df/core"],
    allow: [],
    noExternals: true,
  },
  lopoly: {
    root: pkg("packages", "lopoly"),
    dirs: [
      pkg("packages", "lopoly", "src"),
      pkg("packages", "lopoly", "example"),
    ],
    names: ["lopoly"],
    allow: [],
  },
  engine: {
    root: pkg("packages", "engine"),
    dirs: [pkg("packages", "engine", "src")],
    names: ["@df/engine"],
    allow: ["core", "lopoly"],
  },
  kit: {
    root: pkg("packages", "kit"),
    dirs: [pkg("packages", "kit", "src")],
    names: ["@df/kit"],
    allow: ["core", "engine"],
  },
  game: {
    root: pkg("apps", "dark-fantasy"),
    dirs: [pkg("apps", "dark-fantasy", "src")],
    names: ["@df/dark-fantasy"],
    allow: ["core", "engine", "kit"],
  },
  harness: {
    root: pkg("packages", "harness"),
    dirs: [pkg("packages", "harness", "src")],
    names: ["@df/harness"],
    allow: [],
  },
};

/** the one file of a package another may enter it through, when narrower than the package */
const DOORS: Record<string, { from: string; to: string; file: string }> = {
  "engine->lopoly": {
    from: "engine",
    to: "lopoly",
    file: pkg("packages", "engine", "src", "ps1.ts"),
  },
};

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      return walk(full);
    }
    return entry.name.endsWith(".ts") ? [full] : [];
  });
const isUnder = (path: string, root: string) =>
  path === root || path.startsWith(`${root}/`);
const specifiers = (text: string) =>
  [...text.matchAll(/(?:from|import)\s*\(?\s*"(?<spec>[^"]+)"/g)].map(
    (match) => match.groups?.spec ?? ""
  );

/** which package an import lands in: a name, "external", or "outside" (a path in no package) */
function targetOf(file: string, spec: string): string {
  if (spec.startsWith("./") || spec.startsWith("../")) {
    const path = resolve(dirname(file), spec);
    const owner = Object.entries(RULES).find(([, rule]) =>
      isUnder(path, rule.root)
    );
    return owner ? owner[0] : "outside";
  }
  const named = Object.entries(RULES).find(([, rule]) =>
    rule.names.some((name) => spec === name || spec.startsWith(`${name}/`))
  );
  return named ? named[0] : "external";
}

let bad = 0;
for (const [name, rule] of Object.entries(RULES)) {
  for (const file of rule.dirs.flatMap(walk)) {
    for (const spec of specifiers(readFileSync(file, "utf8"))) {
      const target = targetOf(file, spec);
      const why = verdict(name, rule, file, target);
      if (why) {
        console.log(`${relative(HERE, file)}: ${why} ("${spec}")`);
        bad += 1;
      }
    }
  }
}

function verdict(
  name: string,
  rule: Rule,
  file: string,
  target: string
): string | null {
  if (target === name) {
    return null;
  }
  if (target === "external") {
    return rule.noExternals ? `${name} imports no external package` : null;
  }
  if (target === "outside") {
    return `${name} may not reach outside the packages`;
  }
  if (target === "harness") {
    return "harness is tooling — no package or app imports it";
  }
  if (!rule.allow.includes(target)) {
    return `${name} may not import ${target}`;
  }
  const door = DOORS[`${name}->${target}`];
  if (door && file !== door.file) {
    return `only ${relative(HERE, door.file)} may import ${target}`;
  }
  return null;
}

// the import map: the served pages embed importmap.json exactly, and each
// CDN pin is the version bun installed (what typecheck and the bakes saw)
const PAGES = [
  pkg("apps", "dark-fantasy", "index.html"),
  pkg("examples", "blank", "index.html"),
];
const canonical = readImportMap();
for (const page of PAGES) {
  const embedded = /<script type="importmap">(?<map>[\s\S]*?)<\/script>/.exec(
    readFileSync(page, "utf8")
  )?.groups?.map;
  const same =
    embedded !== undefined &&
    JSON.stringify(JSON.parse(embedded)) === JSON.stringify(canonical);
  if (!same) {
    console.log(
      `${relative(HERE, page)}: its import map is not importmap.json's (copy it in)`
    );
    bad += 1;
  }
}
for (const url of Object.values(canonical.imports)) {
  const cdn = cdnPackage(url);
  if (!cdn) {
    continue;
  }
  const installed = (
    JSON.parse(
      readFileSync(pkg("node_modules", cdn.name, "package.json"), "utf8")
    ) as { version: string }
  ).version;
  if (installed !== cdn.version) {
    console.log(
      `importmap.json: ${cdn.name}@${cdn.version} on the CDN, ${installed} installed`
    );
    bad += 1;
  }
}

if (bad) {
  console.log(`\n${bad} dependency-direction violation(s)`);
  process.exit(1);
}
console.log("dependency directions ok");
