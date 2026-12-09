// Dependency-direction guard: one table of packages and what each may
// import, judged on RESOLVED targets, not pattern guesses ("../src/x.ts"
// from a nested folder is internal; the same words elsewhere are an
// escape — only the resolved path knows the difference).
//
//   core     nothing outside itself, not even three   (three-free, portable)
//   render   core                                      (drawing: psx, material, mesh, texture, bake)
//   sim      core                                      (collision world, bodies, water, mover; draws nothing)
//   runtime  core, render, sim                         (what a title runs on; no content)
//   game     core, render, runtime, sim                (the content)
//
// render and sim never import each other: the picture and the simulation
// meet only in the layers above them.
//   harness  nothing; and nothing imports it           (tooling only)
//   tools    anything, harness included               (tools/, scripts/, serve.ts, render's tests)
//
// Inside render, the psx renderer is walled: only material/psx.ts (and
// psx's own demos and tests) enter it — the one auditable door. Its
// adapters (png, lil-gui) are published entries and stay open. The wall
// is sealed both ways: psx imports nothing of the repo outside itself.
// A served page's absolute "/packages/..." import is judged like any other.
//
// The no-DOM rules are the compiler's: packages/core/tsconfig.json has no
// DOM lib, and packages/sim/tsconfig.json only the worker one (fetch). The served pages' import maps must equal importmap.json. Run with `bun run deps` (part of `bun run verify`).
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
  /** may reach files in no package (tooling) */
  outside?: boolean;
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
  render: {
    root: pkg("packages", "render"),
    dirs: [
      pkg("packages", "render", "src"),
      pkg("packages", "render", "example"),
    ],
    names: ["@df/render"],
    allow: ["core"],
  },
  sim: {
    root: pkg("packages", "sim"),
    dirs: [pkg("packages", "sim", "src")],
    names: ["@df/sim"],
    allow: ["core"],
  },
  runtime: {
    root: pkg("packages", "runtime"),
    dirs: [pkg("packages", "runtime", "src")],
    names: ["@df/runtime"],
    allow: ["core", "render", "sim"],
  },
  game: {
    root: pkg("apps", "dark-fantasy"),
    dirs: [pkg("apps", "dark-fantasy", "src")],
    names: ["@df/dark-fantasy"],
    allow: ["core", "render", "runtime", "sim"],
  },
  blank: {
    root: pkg("examples", "blank"),
    dirs: [pkg("examples", "blank")],
    names: [],
    allow: ["core", "render", "runtime", "sim"],
  },
  harness: {
    root: pkg("packages", "harness"),
    dirs: [pkg("packages", "harness", "src")],
    names: ["@df/harness"],
    allow: [],
  },
  tools: {
    root: pkg("tools"),
    dirs: [
      pkg("tools"),
      pkg("scripts"),
      pkg("serve.ts"),
      pkg("packages", "render", "test"),
    ],
    names: [],
    allow: ["core", "render", "sim", "runtime", "game", "blank", "harness"],
    outside: true,
  },
};

/** a folder only its gates (files or folders, and itself) may import from, whoever is asking; its open entries anyone may; a sealed one reaches nothing of the repo outside itself */
const WALLS: {
  dir: string;
  gates: string[];
  open: string[];
  sealed?: boolean;
}[] = [
  {
    dir: pkg("packages", "render", "src", "psx"),
    gates: [
      pkg("packages", "render", "src", "material", "psx.ts"),
      pkg("packages", "render", "example"),
      pkg("packages", "render", "test"),
    ],
    open: [pkg("packages", "render", "src", "psx", "adapters")],
    sealed: true,
  },
];

const walk = (dir: string): string[] =>
  dir.endsWith(".ts")
    ? [dir]
    : readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = join(dir, entry.name);
        if (entry.isDirectory() && !entry.name.startsWith(".")) {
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

/** where an import lands: its package (a name, "external", or "outside": a path in no package) and, inside a package, the file */
function targetOf(file: string, spec: string): { pkg: string; path?: string } {
  if (spec.startsWith("./") || spec.startsWith("../") || spec.startsWith("/")) {
    const path = spec.startsWith("/")
      ? join(HERE, spec)
      : resolve(dirname(file), spec);
    const owner = Object.entries(RULES).find(([, rule]) =>
      isUnder(path, rule.root)
    );
    return { pkg: owner ? owner[0] : "outside", path };
  }
  const names = (candidate: string) =>
    spec === candidate || spec.startsWith(`${candidate}/`);
  for (const [pkgName, rule] of Object.entries(RULES)) {
    const bare = rule.names.find(names);
    if (bare !== undefined) {
      const sub = spec.slice(bare.length + 1);
      return {
        pkg: pkgName,
        path: sub ? join(rule.root, "src", sub) : undefined,
      };
    }
  }
  return { pkg: "external" };
}

function wallBreach(
  file: string,
  target: { pkg: string; path?: string }
): string | null {
  const home = WALLS.find(
    (candidate) => candidate.sealed && isUnder(file, candidate.dir)
  );
  if (
    home &&
    target.pkg !== "external" &&
    !(target.path && isUnder(target.path, home.dir))
  ) {
    return `${relative(HERE, home.dir)} is sealed: it imports nothing outside itself`;
  }
  const { path } = target;
  if (!path) {
    return null;
  }
  const wall = WALLS.find(
    (candidate) => isUnder(path, candidate.dir) && !isUnder(file, candidate.dir)
  );
  if (
    !wall ||
    wall.gates.some((gate) => isUnder(file, gate)) ||
    wall.open.some((entry) => isUnder(path, entry))
  ) {
    return null;
  }
  return `only ${wall.gates.map((gate) => relative(HERE, gate)).join(", ")} may enter ${relative(HERE, wall.dir)}`;
}

let bad = 0;
for (const [name, rule] of Object.entries(RULES)) {
  for (const file of rule.dirs.flatMap(walk)) {
    for (const spec of specifiers(readFileSync(file, "utf8"))) {
      const target = targetOf(file, spec);
      const why = verdict(name, rule, target.pkg) ?? wallBreach(file, target);
      if (why) {
        console.log(`${relative(HERE, file)}: ${why} ("${spec}")`);
        bad += 1;
      }
    }
  }
}

function verdict(name: string, rule: Rule, target: string): string | null {
  if (target === name) {
    return null;
  }
  if (target === "external") {
    return rule.noExternals ? `${name} imports no external package` : null;
  }
  if (target === "outside") {
    return rule.outside ? null : `${name} may not reach outside the packages`;
  }
  if (target === "harness" && !rule.allow.includes("harness")) {
    return "harness is tooling — no package or app imports it";
  }
  if (!rule.allow.includes(target)) {
    return `${name} may not import ${target}`;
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
// render's example pages keep their own map (lil-gui, relative sources), but
// every three entry psx reaches must be importmap.json's
const EXAMPLES = join(HERE, "packages", "render", "example");
for (const file of readdirSync(EXAMPLES).filter((f) => f.endsWith(".html"))) {
  const page = join(EXAMPLES, file);
  const embedded = /<script type="importmap">(?<map>[\s\S]*?)<\/script>/.exec(
    readFileSync(page, "utf8")
  )?.groups?.map;
  const imports = embedded
    ? (JSON.parse(embedded) as { imports: Record<string, string> }).imports
    : {};
  for (const [name, url] of Object.entries(canonical.imports)) {
    if (name.startsWith("three") && imports[name] !== url) {
      console.log(
        `${relative(HERE, page)}: "${name}" is not importmap.json's (copy it in)`
      );
      bad += 1;
    }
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
