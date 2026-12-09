// The browser import map: importmap.json at the repo root is the one copy.
// The served pages embed it verbatim (`bun run deps` holds them to it); the
// generated tool pages render it here, from the CDN like the pages, or from
// this machine's node_modules for the bakes (offline, and the exact build
// bun installed).
import { readFileSync } from "node:fs";
import { join } from "node:path";

export interface ImportMap {
  imports: Record<string, string>;
}

export const IMPORT_MAP_FILE = join(
  import.meta.dir,
  "..",
  "..",
  "..",
  "importmap.json"
);

export function readImportMap(): ImportMap {
  return JSON.parse(readFileSync(IMPORT_MAP_FILE, "utf8")) as ImportMap;
}

const CDN_URL =
  /^https:\/\/cdn\.jsdelivr\.net\/npm\/(?<name>(?:@[^/]+\/)?[^@/]+)@(?<version>[^/]+)\//;

/** a jsDelivr npm URL's package name and version, or null */
export function cdnPackage(
  url: string
): { name: string; version: string } | null {
  const groups = CDN_URL.exec(url)?.groups;
  return groups?.name && groups.version
    ? { name: groups.name, version: groups.version }
    : null;
}

/** the map as a <script type="importmap"> body */
export function importMapJson(source: "cdn" | "local" = "cdn"): string {
  const { imports } = readImportMap();
  const resolved =
    source === "local"
      ? Object.fromEntries(
          Object.entries(imports).map(([name, url]) => [
            name,
            url.replace(CDN_URL, "/node_modules/$<name>/"),
          ])
        )
      : imports;
  return JSON.stringify({ imports: resolved }, null, 2);
}

/** a page that runs one module under the local import map (the bakes' pages) */
export function modulePage(title: string, src: string): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>${title}</title>
    <script type="importmap">
${importMapJson("local")}
    </script>
  </head>
  <body>
    <script type="module" src="${src}"></script>
  </body>
</html>
`;
}
