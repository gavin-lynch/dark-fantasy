// Texture bake — roadmap item 1, and its continuation (round two): run the
// game's own painting code once and write the static atlas and every named
// sprite out as real PNG files (indexed when ≤256 colours, truecolour
// otherwise). A page paints through the game's actual makeAtlas; a second
// page imports the sprite-registering modules and paints each registered
// sprite; both POST canvas bytes; this tool encodes them with lopoly's png
// writer into assets/textures/; a third page then loads every written file
// back, and the decoded bytes must equal the painted ones — byte for byte.
// That is the bake's own proof: the file is the canvas, nothing else.
// Sprites whose paint has partial-alpha pixels (antialiasing) are refused,
// not fuzzed: a canvas texture's GPU upload is premultiplied and a PNG's is
// not, so partial alpha could never render identically from a file — those
// sites keep painting (the registry is silent about them), and the bake
// says which and why.
//
// Same headless-Chrome dance as the golden harness (lopoly/test/golden).
// Run with `bun run bake`.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { runPage } from "@df/harness/chrome.ts";
import { startCollector } from "@df/harness/collector.ts";
import { startRepoServer } from "@df/harness/serve.ts";
import { encodePng } from "lopoly/png";

const repo = join(import.meta.dir, "..");
const bake = join(import.meta.dir, ".bake");
const assets = join(repo, "apps", "dark-fantasy", "assets", "textures");
const PORT = 8187;
const COLLECT = 9337;
const base = `http://localhost:${PORT}/tools/.bake`;

mkdirSync(bake, { recursive: true });
mkdirSync(assets, { recursive: true });
mkdirSync(join(assets, "sprites"), { recursive: true });

// ---------- the pages ----------
const html = (key: string) => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>bake — ${key}</title>
    <script type="importmap">
      {
        "imports": {
          "@df/core/": "/packages/core/src/",
          "@df/engine/": "/packages/engine/src/",
          "lopoly": "/packages/lopoly/src/index.ts",
          "@df/kit/": "/packages/kit/src/",
          "three": "/node_modules/three/build/three.module.js",
          "three/webgpu": "/node_modules/three/build/three.webgpu.js",
          "three/tsl": "/node_modules/three/build/three.tsl.js",
          "three/addons/": "/node_modules/three/examples/jsm/",
          "@dimforge/rapier3d-compat": "/node_modules/@dimforge/rapier3d-compat/dist/rapier.mjs"
        }
      }
    </script>
  </head>
  <body>
    <script type="module" src="./page-${key}.ts"></script>
  </body>
</html>
`;

// paint: the game's own atlas spec through the game's own makeAtlas; the
// CanvasTexture keeps its canvas in .image, and those pixels are the truth
// the file must match
writeFileSync(
  join(bake, "page-paint.ts"),
  `
import { atlasSpec } from "/apps/dark-fantasy/src/texture-painters.ts";
import { makeAtlas } from "/packages/engine/src/textures.ts";

const tex = makeAtlas(atlasSpec());
const c = tex.image;
const g = c.getContext("2d", { willReadFrequently: true });
const d = g.getImageData(0, 0, c.width, c.height);
fetch(
  "http://localhost:${COLLECT}/pix?name=paint&w=" + c.width + "&h=" + c.height,
  { method: "POST", body: new Uint8Array(d.data) }
);
`
);

// sprites: the named static sprites (round two), painted exactly as the
// game paints them. The module imports are for their defineSprite calls;
// each registered name is then painted through the engine's own helper and
// POSTed, one canvas of bytes per sprite
writeFileSync(
  join(bake, "page-sprites.ts"),
  `
window.addEventListener("error", (e) =>
  fetch("http://localhost:${COLLECT}/err", {
    method: "POST",
    body: "sprites: " + e.message + " @ " + e.filename + ":" + e.lineno,
  })
);
window.addEventListener("unhandledrejection", (e) =>
  fetch("http://localhost:${COLLECT}/err", {
    method: "POST",
    body: "sprites: rejected: " + e.reason,
  })
);
import { paintSprite, spriteNames, spriteEntry } from "/packages/engine/src/textures.ts";
import "/apps/dark-fantasy/src/texture-painters.ts";
import "/apps/dark-fantasy/src/enemies.ts";
import "/apps/dark-fantasy/src/fish.ts";
import "/apps/dark-fantasy/src/banner-art.ts";
import "/apps/dark-fantasy/src/people.ts";

const names = spriteNames();
await fetch("http://localhost:${COLLECT}/list", {
  method: "POST",
  body: JSON.stringify(
    names.map((n) => {
      const e = spriteEntry(n);
      return { name: n, w: e.w, h: e.h, repeat: e.repeat };
    })
  ),
});
for (const n of names) {
  const c = paintSprite(n);
  const g = c.getContext("2d", { willReadFrequently: true });
  const d = g.getImageData(0, 0, c.width, c.height);
  await fetch(
    "http://localhost:${COLLECT}/pix?name=" +
      encodeURIComponent("sprite:" + n) +
      "&w=" +
      c.width +
      "&h=" +
      c.height,
    { method: "POST", body: new Uint8Array(d.data) }
  );
}
`
);

// verify: every written file, decoded the way three.js will decode it
// (blob -> ImageBitmap), drawn back to a canvas, read as pixels — the
// atlas and each sprite the manifest lists
writeFileSync(
  join(bake, "page-verify.ts"),
  `
const report = (m) =>
  fetch("http://localhost:${COLLECT}/err", { method: "POST", body: "verify: " + m });
window.addEventListener("error", (e) =>
  report(e.message + " @ " + e.filename + ":" + e.lineno)
);
window.addEventListener("unhandledrejection", (e) => report("rejected: " + e.reason));
const post = async (name, c) => {
  const g = c.getContext("2d", { willReadFrequently: true });
  const d = g.getImageData(0, 0, c.width, c.height);
  await fetch(
    "http://localhost:${COLLECT}/pix?name=" +
      encodeURIComponent(name) +
      "&w=" +
      c.width +
      "&h=" +
      c.height,
    { method: "POST", body: new Uint8Array(d.data) }
  );
};
const decode = async (url) => {
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error("bake: " + url + " not served (" + resp.status + ")");
  }
  const bmp = await createImageBitmap(await resp.blob());
  const c = document.createElement("canvas");
  c.width = bmp.width;
  c.height = bmp.height;
  c.getContext("2d", { willReadFrequently: true }).drawImage(bmp, 0, 0);
  return c;
};
const mf = await (await fetch("/apps/dark-fantasy/assets/textures/manifest.json")).json();
await post("verify", await decode("/apps/dark-fantasy/assets/textures/" + mf.atlas.file));
await fetch("http://localhost:${COLLECT}/vlist", {
  method: "POST",
  body: JSON.stringify(Object.keys(mf.sprites ?? {})),
});
for (const [name, s] of Object.entries(mf.sprites ?? {})) {
  await post("sprite-v:" + name, await decode("/apps/dark-fantasy/assets/textures/" + s.file));
}
`
);
for (const key of ["paint", "sprites", "verify"]) {
  writeFileSync(join(bake, `page-${key}.html`), html(key));
}

// ---------- collector: the pages POST their pixels here ----------
interface Pixels {
  bytes: Uint8Array;
  w: number;
  h: number;
}
interface SpriteMeta {
  name: string;
  w: number;
  h: number;
  repeat: boolean;
}
const pix = new Map<string, Pixels>();
// assigned from a request handler, so keep the declared type wide
let spriteList = null as SpriteMeta[] | null;
let verifyList: string[] | null = null;
const pageErrs: string[] = [];
startCollector(COLLECT, {
  "/err": async (req) => {
    pageErrs.push(await req.text());
  },
  "/pix": async (req, url) => {
    pix.set(url.searchParams.get("name") ?? "?", {
      bytes: new Uint8Array(await req.arrayBuffer()),
      w: Number(url.searchParams.get("w")),
      h: Number(url.searchParams.get("h")),
    });
  },
  "/list": async (req) => {
    spriteList = await req.json();
  },
  "/vlist": async (req) => {
    verifyList = await req.json();
  },
});

// ---------- static server for the pages ----------
const serve = await startRepoServer({
  repo,
  port: PORT,
  check: `${base}/page-paint.html`,
  tries: 50,
  label: "bake",
});

async function shoot(
  key: string,
  done: () => boolean,
  tries = 600
): Promise<boolean> {
  pageErrs.splice(0);
  // a profile per shot: the previous Chrome is SIGKILLed, and its still-
  // dying child processes can hold the shared user-data-dir's singleton
  // socket long enough to make the next launch silently no-op (the race
  // that ate the verify page twice)
  const { got, tail } = await runPage({
    consoleLog: true,
    url: `${base}/page-${key}.html`,
    profile: join(bake, `chrome-profile-${key}`),
    done,
    tries,
  });
  if (!got) {
    const noise = tail
      .join("")
      .split(/\r?\n/)
      .filter(
        (line) =>
          (line.includes("CONSOLE") || line.includes("ERROR")) &&
          !line.includes("CVDisplayLink") &&
          !line.includes("task_policy") &&
          !line.includes("crashpad") &&
          !line.includes("Crashpad")
      )
      .slice(-8)
      .join("\n");
    console.log(`bake: ${key} page produced no pixels`);
    for (const err of pageErrs) {
      console.log("   page:", err.slice(0, 300));
    }
    if (noise) {
      console.log(noise);
    }
  }
  return got;
}

// ---------- the run: paint the atlas, paint the sprites, encode, verify ----------
if (!(await shoot("paint", () => pix.has("paint")))) {
  serve.kill("SIGKILL");
  process.exit(1);
}
const atlasPix = pix.get("paint") as Pixels;
const { png, mode, colors } = encodePng(atlasPix.w, atlasPix.h, atlasPix.bytes);
writeFileSync(join(assets, "atlas.png"), png);
console.log(
  `bake: atlas ${atlasPix.w}x${atlasPix.h} -> assets/textures/atlas.png (${mode}${
    mode === "indexed" ? `, ${colors}-colour CLUT` : ""
  }, ${png.length} bytes)`
);

// ---------- round two: the named sprites ----------
if (
  !(await shoot(
    "sprites",
    () =>
      spriteList?.every((sprite) => pix.has(`sprite:${sprite.name}`)) ?? false,
    900
  ))
) {
  serve.kill("SIGKILL");
  process.exit(1);
}
interface SpriteRec {
  file: string;
  w: number;
  h: number;
  mode: string;
  colors: number;
  bytes: number;
  repeat: boolean;
}
const spriteRecs = new Map<string, SpriteRec>();
const refused: [string, number][] = [];
for (const sprite of spriteList ?? []) {
  const spritePix = pix.get(`sprite:${sprite.name}`) as Pixels;
  const partial = alphaStats(spritePix.bytes);
  if (partial > 0) {
    // a canvas texture reaches the GPU premultiplied, a PNG straight: a
    // paint with antialiased edges has no file that renders the same
    refused.push([sprite.name, partial]);
    continue;
  }
  const enc = encodePng(sprite.w, sprite.h, spritePix.bytes);
  writeFileSync(join(assets, "sprites", `${sprite.name}.png`), enc.png);
  spriteRecs.set(sprite.name, {
    file: `sprites/${sprite.name}.png`,
    w: sprite.w,
    h: sprite.h,
    mode: enc.mode,
    colors: enc.colors,
    bytes: enc.png.length,
    repeat: sprite.repeat,
  });
  console.log(
    `bake: sprite ${sprite.name} ${sprite.w}x${sprite.h} -> assets/textures/sprites/${sprite.name}.png (${enc.mode}${
      enc.mode === "indexed" ? `, ${enc.colors}-colour CLUT` : ""
    }, ${enc.png.length} bytes)`
  );
}
for (const [name, partial] of refused) {
  console.log(
    `bake: sprite ${name} refuses to bake — ${partial} partial-alpha px (antialiased paint; the site keeps painting it)`
  );
}
writeFileSync(
  join(assets, "manifest.json"),
  `${JSON.stringify(
    {
      atlas: {
        file: "atlas.png",
        w: atlasPix.w,
        h: atlasPix.h,
        mode,
        colors,
        bytes: png.length,
      },
      sprites: Object.fromEntries(spriteRecs),
    },
    null,
    2
  )}\n`
);

// ---------- verify: every file decodes back to its canvas ----------
if (
  !(await shoot(
    "verify",
    // fail CLOSED on the list itself: (verifyList ?? []) is vacuously
    // every() when the page has POSTed its atlas but not yet its /vlist,
    // and the poll landing in that gap SIGKILLs Chrome mid-page — the CI
    // bake race ("verify page never answered" x34 while the atlas
    // verdict passed); null must mean WAIT, not DONE
    () =>
      verifyList !== null &&
      pix.has("verify") &&
      verifyList.every((spriteName) => pix.has(`sprite-v:${spriteName}`)),
    900
  ))
) {
  serve.kill("SIGKILL");
  process.exit(1);
}
serve.kill("SIGKILL");

// ---------- the verdict: each file is its canvas, byte for byte ----------
function alphaStats(bytes: Uint8Array): number {
  let partial = 0;
  for (let i = 3; i < bytes.length; i += 4) {
    if (bytes[i] !== 0 && bytes[i] !== 255) {
      partial += 1;
    }
  }
  return partial;
}

function verdict(
  name: string,
  painted: Pixels,
  decoded: Pixels | undefined
): boolean {
  if (!decoded) {
    console.log(`bake: ${name}: the verify page never answered`);
    return false;
  }
  if (
    decoded.w !== painted.w ||
    decoded.h !== painted.h ||
    decoded.bytes.length !== painted.bytes.length
  ) {
    console.log(
      `bake: ${name}: size mismatch (painted ${painted.w}x${painted.h}, decoded ${decoded.w}x${decoded.h})`
    );
    return false;
  }
  let diff = 0;
  for (let i = 0; i < painted.bytes.length; i += 1) {
    if (painted.bytes[i] !== decoded.bytes[i]) {
      diff += 1;
    }
  }
  if (diff === 0) {
    console.log(
      `bake: ${name}: decoded PNG is the painted canvas, byte for byte (${
        painted.w * painted.h
      } px, ${alphaStats(painted.bytes)} partial-alpha px)`
    );
    return true;
  }
  console.log(
    `bake: ${name}: ${diff} of ${painted.bytes.length} bytes differ (${alphaStats(
      painted.bytes
    )} partial-alpha px — premultiply round-trip?)`
  );
  return false;
}

let ok = verdict("atlas", atlasPix, pix.get("verify"));
for (const name of spriteRecs.keys()) {
  ok =
    verdict(
      `sprite ${name}`,
      pix.get(`sprite:${name}`) as Pixels,
      pix.get(`sprite-v:${name}`)
    ) && ok;
}
process.exit(ok ? 0 : 1);
