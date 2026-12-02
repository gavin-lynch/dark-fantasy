/**
 * Serve this folder with caching off, plus a way for the page to save what it renders:
 *   POST /video/<name>?w=&h=&fps=&up=   body = one raw RGBA frame (bottom-up), sent in order -> piped into ffmpeg
 *   POST /video/<name>/end              closes the encoder -> work/<name>.mp4
 *   POST /png/<name>                    body = a PNG -> work/<name>.png (contact sheets)
 * Frames arrive at the low internal resolution and are scaled up `up` times with nearest neighbour,
 * so the pixels stay square and crisp.
 * Browser `.ts` modules under this folder are transpiled on the fly to JavaScript.
 *   bun serve.ts [port] [--lan]
 * --lan also serves the game to phones and tablets on the same network (it prints the address to open); the
 * saving endpoints above still only answer this machine.
 */
import type { Subprocess } from "bun";
import { spawn } from "bun";
import { mkdir } from "node:fs/promises";
import { networkInterfaces } from "node:os";
import { join, resolve, sep } from "node:path";

const HERE = import.meta.dir;
const FFMPEG = Bun.which("ffmpeg") || "/opt/homebrew/bin/ffmpeg";

type Encoder = Subprocess<"pipe", "ignore", "ignore">;
const encoders = new Map<string, Encoder>();

const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const lan = process.argv.includes("--lan");
const port = Number(args[0]) || 8181;

const NAME = /^[A-Za-z0-9_]{1,24}$/;
const NO_CACHE: Record<string, string> = {
  "Cache-Control": "no-store, max-age=0",
};

function isLocal(req: Request): boolean {
  const ip = server.requestIP(req)?.address;
  return ip === "127.0.0.1" || ip === "::1" || ip === "::ffff:127.0.0.1";
}

function lanAddress(): string {
  for (const list of Object.values(networkInterfaces())) {
    for (const net of list ?? []) {
      if (net.family === "IPv4" && !net.internal) {
        return net.address;
      }
    }
  }
  return "<this computer's address>";
}

function contentType(path: string): string {
  const file = Bun.file(path);
  return file.type || "application/octet-stream";
}

async function serveStatic(pathname: string): Promise<Response> {
  let rel = decodeURIComponent(pathname);
  if (rel.endsWith("/")) {
    rel += "index.html";
  }
  if (rel === "/") {
    rel = "/index.html";
  }

  const full = resolve(HERE, `.${rel}`);
  if (full !== HERE && !full.startsWith(HERE + sep)) {
    return new Response("Forbidden", { status: 403, headers: NO_CACHE });
  }

  const file = Bun.file(full);
  if (!(await file.exists())) {
    return new Response("Not Found", { status: 404, headers: NO_CACHE });
  }

  if (full.endsWith(".ts")) {
    const source = await file.text();
    const js = await new Bun.Transpiler({
      loader: "ts",
      target: "browser",
    }).transform(source);
    return new Response(js, {
      headers: {
        ...NO_CACHE,
        "Content-Type": "text/javascript;charset=utf-8",
      },
    });
  }

  return new Response(file, {
    headers: { ...NO_CACHE, "Content-Type": contentType(full) },
  });
}

async function handlePost(req: Request, url: URL): Promise<Response> {
  if (!isLocal(req)) {
    return new Response("Forbidden", { status: 403, headers: NO_CACHE });
  }

  const data = Buffer.from(await req.arrayBuffer());
  // biome-ignore lint/style/useNamedCaptureGroup: pre-existing game code; clean up incrementally
  const png = url.pathname.match(/^\/png\/([A-Za-z0-9_]{1,24})$/);
  if (png) {
    await mkdir(join(HERE, "work"), { recursive: true });
    await Bun.write(join(HERE, "work", `${png[1]}.png`), data);
    return new Response(null, { status: 204, headers: NO_CACHE });
  }

  // biome-ignore lint/style/useNamedCaptureGroup: pre-existing game code; clean up incrementally
  const video = url.pathname.match(/^\/video\/([A-Za-z0-9_]{1,24})(\/end)?$/);
  if (!(video && NAME.test(video[1]))) {
    return new Response("Not Found", { status: 404, headers: NO_CACHE });
  }

  // biome-ignore lint/style/useDestructuring: pre-existing game code; clean up incrementally
  const name = video[1];
  if (video[2]) {
    const p = encoders.get(name);
    if (p) {
      encoders.delete(name);
      p.stdin.end();
      await p.exited;
    }
  } else {
    let proc = encoders.get(name);
    if (!proc) {
      const w = Number(url.searchParams.get("w"));
      const h = Number(url.searchParams.get("h"));
      const fps = Number(url.searchParams.get("fps"));
      const up = Number(url.searchParams.get("up") || "3");
      await mkdir(join(HERE, "work"), { recursive: true });
      proc = spawn(
        [
          FFMPEG,
          "-y",
          "-loglevel",
          "error",
          "-f",
          "rawvideo",
          "-pix_fmt",
          "rgba",
          "-s",
          `${w}x${h}`,
          "-r",
          String(fps),
          "-i",
          "-",
          "-vf",
          `vflip,scale=${w * up}:${h * up}:flags=neighbor`,
          "-c:v",
          "libx264",
          "-pix_fmt",
          "yuv420p",
          "-crf",
          "14",
          "-preset",
          "slow",
          "-tune",
          "animation",
          "-movflags",
          "+faststart",
          join(HERE, "work", `${name}.mp4`),
        ],
        { stdin: "pipe", stdout: "ignore", stderr: "ignore" }
      );
      encoders.set(name, proc);
    }
    proc.stdin.write(data);
  }
  return new Response(null, { status: 204, headers: NO_CACHE });
}

const server = Bun.serve({
  port,
  hostname: lan ? "0.0.0.0" : "127.0.0.1",
  // biome-ignore lint/suspicious/useAwait: pre-existing game code; clean up incrementally
  async fetch(req) {
    const url = new URL(req.url);
    if (req.method === "POST") {
      return handlePost(req, url);
    }
    if (req.method === "GET" || req.method === "HEAD") {
      return serveStatic(url.pathname);
    }
    return new Response("Method Not Allowed", {
      status: 405,
      headers: NO_CACHE,
    });
  },
});

if (lan) {
  console.log(
    `Hollowmere: on this computer http://localhost:${port}  on a phone on the same Wi-Fi http://${lanAddress()}:${port}`
  );
} else {
  console.log(`Hollowmere: http://localhost:${port}`);
}
