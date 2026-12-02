import { mkdtemp, rm, writeFile } from "node:fs/promises";
import net from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { AgentOsClient, AgentOsError, connectAgentOs, daemonHome, daemonPaths, DAEMON_READ_METHODS } from "../src/daemon/index.js";
import { createDaemonTools } from "../src/tools/index.js";

const TOKEN = "ab".repeat(32);

/**
 * A stand-in for the daemon on a real Unix socket: newline-delimited JSON, `hello` with the token first, `sub` for events. It
 * answers each method from `answers`, and splits its writes into odd-sized pieces to test the client's framing.
 */
function fakeDaemon(answers: Record<string, (params: Record<string, unknown>, client: string) => unknown>) {
  const seen: { method: string; params: Record<string, unknown>; client: string }[] = [];
  const sockets = new Set<net.Socket>();
  const server = net.createServer((sock) => {
    sockets.add(sock);
    sock.setEncoding("utf8");
    let buf = "";
    let authed = false;
    let client = "?";
    const send = (o: unknown) => {
      const line = JSON.stringify(o) + "\n";
      // in three pieces, so a frame never arrives whole
      const a = Math.floor(line.length / 3);
      sock.write(line.slice(0, a));
      sock.write(line.slice(a, 2 * a));
      sock.write(line.slice(2 * a));
    };
    sock.on("data", (chunk: string) => {
      buf += chunk;
      let i: number;
      while ((i = buf.indexOf("\n")) >= 0) {
        const msg = JSON.parse(buf.slice(0, i)) as { id: number; method: string; params: Record<string, unknown> };
        buf = buf.slice(i + 1);
        seen.push({ method: msg.method, params: msg.params, client });
        if (msg.method === "hello") {
          if (msg.params.token !== TOKEN) {
            send({ id: msg.id, error: { code: "E_AUTH", message: "bad token" } });
            sock.destroy();
            continue;
          }
          authed = true;
          client = String(msg.params.client);
          send({ id: msg.id, result: { ok: true, version: "0.1.0", pid: 1 } });
          continue;
        }
        if (!authed) {
          send({ id: msg.id, error: { code: "E_AUTH", message: "hello first" } });
          continue;
        }
        if (msg.method === "sub") {
          send({ id: msg.id, result: { ok: true, topics: msg.params.topics } });
          // two events in one write, the way a busy daemon sends them
          sock.write(JSON.stringify({ event: "activity.new", data: { id: "a1" }, ts: 1, seq: 1 }) + "\n" + JSON.stringify({ event: "trade.open", data: { id: "p1" }, ts: 2, seq: 2 }) + "\n");
          continue;
        }
        const fn = answers[msg.method];
        if (!fn) {
          send({ id: msg.id, error: { code: "E_NO_METHOD", message: `unknown method: ${msg.method}` } });
          continue;
        }
        try {
          const result = fn(msg.params, client);
          if (result !== "__silent") send({ id: msg.id, result: result ?? null });
        } catch (e) {
          send({ id: msg.id, error: { code: (e as { code?: string }).code ?? "E_INTERNAL", message: (e as Error).message } });
        }
      }
    });
    sock.on("close", () => sockets.delete(sock));
  });
  return {
    server,
    seen,
    listen: (p: string) => new Promise<void>((r) => server.listen(p, r)),
    close: () => new Promise<void>((r) => {
      for (const s of sockets) s.destroy();
      server.close(() => r());
    }),
  };
}

let dir: string;
let sockPath: string;
let daemon: ReturnType<typeof fakeDaemon>;
const forbidden = (what: string) => Object.assign(new Error(`${what} is done from the AIWRLD app`), { code: "E_FORBIDDEN" });

beforeAll(async () => {
  // a short folder: a Unix socket path must stay under about 100 bytes
  dir = await mkdtemp(path.join(tmpdir().length < 40 ? tmpdir() : "/tmp", "aw-"));
  sockPath = path.join(dir, "s.sock");
  await writeFile(path.join(dir, "token"), TOKEN + "\n");
  let mode = "paper";
  daemon = fakeDaemon({
    "sys.ping": () => ({ pong: 42 }),
    "engine.status": () => ({ running: false, mode, strategy: "default", tracked: 3 }),
    "engine.start": (p) => ({ running: true, mode, strategy: p.strategy ?? "default", tracked: 3 }),
    "home.summary": () => ({ at: 1, mode: "paper", chain: "sol", unit: "SOL", pnl: { today: { sol: 0.5 } } }),
    "activity.timeline": (p) => ({ items: [{ id: "x", kind: "trade", limit: p.limit }], next: null }),
    "market.officialToken": () => ({ mint: "EWmfdf4YPREJufPnxydUeYQMLiHW7NwX3EFd2xE5nSrP", symbol: "AIWRLD", priceUsd: null, error: null }),
    "market.paper.buy": (p, client) => {
      if (client !== "cli" && client !== "desktop") throw forbidden("place a paper buy");
      return { id: "pp1", chain: p.chain, mint: p.mint, usd: p.usd };
    },
    "trade.positions": () => "__silent",
    "test.setMode": (p) => ((mode = String(p.mode)), null),
  });
  await daemon.listen(sockPath);
});

afterAll(async () => {
  await daemon.close();
  await rm(dir, { recursive: true, force: true });
});

const open: AgentOsClient[] = [];
afterEach(() => {
  for (const c of open.splice(0)) c.close();
});
const connect = async (o: Partial<Parameters<typeof connectAgentOs>[0]> = {}) => {
  const c = await connectAgentOs({ socketPath: sockPath, tokenPath: path.join(dir, "token"), ...o });
  open.push(c);
  return c;
};

describe("daemon paths", () => {
  it("uses the app's folder on a Mac, or AIWRLD_HOME", () => {
    expect(daemonHome({ env: {}, home: "/home/u" })).toBe("/home/u/Library/Application Support/AIWRLD");
    expect(daemonPaths({ env: {}, home: "/home/u" })).toEqual({ home: "/home/u/Library/Application Support/AIWRLD", socket: "/home/u/Library/Application Support/AIWRLD/aiwrld.sock", token: "/home/u/Library/Application Support/AIWRLD/token" });
    expect(daemonPaths({ env: { AIWRLD_HOME: "/x" } }).socket).toBe("/x/aiwrld.sock");
  });

  it("moves a socket path that would be too long to a short hashed folder", () => {
    const long = "/" + "d".repeat(120);
    const p = daemonPaths({ env: { AIWRLD_HOME: long }, tmp: "/tmp" });
    expect(p.socket).toMatch(/^\/tmp\/aiwrld-[0-9a-f]{12}\/s$/);
    expect(p.token).toBe(`${long}/token`);
    expect(daemonPaths({ env: { AIWRLD_HOME: long }, tmp: "/tmp" }).socket).toBe(p.socket);
  });
});

describe("daemon client", () => {
  it("says hello with the token and its name, then calls methods", async () => {
    const c = await connect();
    expect(c.hello).toEqual({ ok: true, version: "0.1.0", pid: 1 });
    expect(await c.ping()).toEqual({ pong: 42 });
    expect((await c.homeSummary()).pnl.today.sol).toBe(0.5);
    expect((await c.activity({ limit: 5 })).items[0]).toMatchObject({ id: "x", limit: 5 });
    expect((await c.officialToken()).symbol).toBe("AIWRLD");
    const hello = daemon.seen.find((s) => s.method === "hello")!;
    expect(hello.params).toEqual({ token: TOKEN, client: "sdk" });
  });

  it("fails on a bad token, and without one", async () => {
    await expect(connect({ token: "cd".repeat(32) })).rejects.toMatchObject({ code: "E_AUTH" });
    await expect(connect({ tokenPath: path.join(dir, "missing") })).rejects.toMatchObject({ code: "E_CLIENT_TOKEN" });
  });

  it("says plainly when the app isn't running", async () => {
    await expect(connect({ socketPath: path.join(dir, "none.sock") })).rejects.toMatchObject({ code: "E_CLIENT_CONNECT" });
  });

  it("refuses methods outside the read and paper lists before sending them", async () => {
    const c = await connect();
    const before = daemon.seen.length;
    for (const m of ["vault.withdraw", "trade.arm", "sys.keys.set", "cook.launch", "hello", "sub"]) await expect(c.call(m)).rejects.toMatchObject({ code: "E_CLIENT_METHOD" });
    expect(daemon.seen.length).toBe(before);
    expect(DAEMON_READ_METHODS).not.toContain("trade.buy" as never);
    const opened = await connect({ allowMethods: ["test.setMode"] });
    await expect(opened.call("test.setMode", { mode: "paper" })).resolves.toBeNull();
  });

  it("passes the daemon's errors through with their codes", async () => {
    const c = await connect();
    await expect(c.paperBuy({ chain: "base", mint: "0x" + "1".repeat(40), usd: 10 })).rejects.toMatchObject({ code: "E_FORBIDDEN", name: "AgentOsError" });
    const owner = await connect({ client: "cli" });
    expect(await owner.paperBuy({ chain: "base", mint: "0x" + "1".repeat(40), usd: 10 })).toMatchObject({ id: "pp1", usd: 10 });
    await expect(c.call("sys.status")).rejects.toMatchObject({ code: "E_NO_METHOD" });
  });

  it("times out a call the daemon never answers", async () => {
    const c = await connect({ timeoutMs: 50 });
    await expect(c.positions()).rejects.toMatchObject({ code: "E_CLIENT_TIMEOUT" });
    expect(await c.ping()).toEqual({ pong: 42 });
  });

  it("delivers events after subscribing, two to a packet", async () => {
    const c = await connect();
    const got: string[] = [];
    const done = new Promise<void>((resolve) => {
      void c.subscribe(["activity.", "trade."], (e) => {
        got.push(`${e.event}:${(e.data as { id: string }).id}`);
        if (got.length === 2) resolve();
      });
    });
    await done;
    expect(got).toEqual(["activity.new:a1", "trade.open:p1"]);
  });

  it("starts the engine only in paper mode", async () => {
    const c = await connect({ allowMethods: ["test.setMode"] });
    expect(await c.startPaperEngine("fast")).toMatchObject({ running: true, strategy: "fast" });
    await c.call("test.setMode", { mode: "live" });
    await expect(c.startPaperEngine()).rejects.toMatchObject({ code: "E_CLIENT_LIVE" });
    await c.call("test.setMode", { mode: "paper" });
  });

  it("rejects pending calls when closed", async () => {
    const c = await connect({ timeoutMs: 5_000 });
    const p = c.positions();
    c.close();
    await expect(p).rejects.toBeInstanceOf(AgentOsError);
    expect(c.connected).toBe(false);
    await expect(c.ping()).rejects.toMatchObject({ code: "E_CLIENT_CLOSED" });
  });

  it("backs the daemon tools", async () => {
    const c = await connect();
    const tools = Object.fromEntries(createDaemonTools(c).map((t) => [t.name, t]));
    expect(await tools.aiwrld_os_home!.handler({}, {})).toMatchObject({ chain: "sol" });
    expect(await tools.aiwrld_os_official_token!.handler({}, {})).toMatchObject({ symbol: "AIWRLD" });
  });
});
