// The kernel's plumbing: the poll every run waits on, the collector pages POST home to, and the ports each
// tool serves on (distinct, so runs can overlap on one machine).
import { describe, expect, test } from "bun:test";
import { startCollector } from "../src/collector.ts";
import { PORTS } from "../src/ports.ts";
import { fetchOk, waitUntil } from "../src/wait.ts";

describe("waitUntil", () => {
  test("answers at once when already done", async () => {
    let polls = 0;
    expect(
      await waitUntil(() => {
        polls += 1;
        return true;
      }, 5)
    ).toBe(true);
    expect(polls).toBe(1);
  });
  test("polls until done, awaiting async checks", async () => {
    let polls = 0;
    expect(
      await waitUntil(() => {
        polls += 1;
        return Promise.resolve(polls === 3);
      }, 5)
    ).toBe(true);
    expect(polls).toBe(3);
  });
  test("gives up after its tries (one look, then one a try)", async () => {
    let polls = 0;
    expect(
      await waitUntil(() => {
        polls += 1;
        return false;
      }, 2)
    ).toBe(false);
    expect(polls).toBe(3);
  });
});

describe("collector", () => {
  test("a POST to a route runs it and answers ok; anything else is a 404", async () => {
    const got: string[] = [];
    const server = startCollector(0, {
      "/pix": async (req, url) => {
        got.push(`${url.searchParams.get("k")}:${await req.text()}`);
      },
    });
    const base = `http://localhost:${server.port}`;
    try {
      const posted = await fetch(`${base}/pix?k=a`, {
        method: "POST",
        body: "hello",
      });
      expect(posted.status).toBe(200);
      expect(await posted.text()).toBe("ok");
      expect(posted.headers.get("access-control-allow-origin")).toBe("*");
      expect((await fetch(`${base}/pix?k=b`)).status).toBe(404);
      expect(
        (await fetch(`${base}/other`, { method: "POST", body: "" })).status
      ).toBe(404);
      expect(got).toEqual(["a:hello"]);
      expect(await fetchOk(`${base}/pix`)).toBe(false);
    } finally {
      server.stop(true);
    }
  });
  test("fetchOk is false where nothing listens", async () => {
    expect(await fetchOk("http://localhost:1/")).toBe(false);
  });
});

test("every tool has a port of its own", () => {
  const ports = Object.values(PORTS);
  expect(new Set(ports).size).toBe(ports.length);
});
