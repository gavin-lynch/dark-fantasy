// The collector: pages POST their artefacts home. Same CORS "ok"/"nope"
// shape golden.ts and the three bakes each carried, now once. A tool that
// collects POSTs must still process.exit(0) explicitly when done — this
// server holds the event loop open (a law paid for in hung runs).
export type CollectorRoute = (req: Request, url: URL) => void | Promise<void>;

export function startCollector(
  port: number,
  routes: Record<string, CollectorRoute>
) {
  const cors = { "access-control-allow-origin": "*" };
  return Bun.serve({
    port,
    async fetch(req): Promise<Response> {
      const url = new URL(req.url);
      const route = req.method === "POST" ? routes[url.pathname] : undefined;
      if (!route) {
        return new Response("nope", { status: 404, headers: cors });
      }
      await route(req, url);
      return new Response("ok", { headers: cors });
    },
  });
}
