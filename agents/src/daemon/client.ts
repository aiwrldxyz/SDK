/**
 * A client for the AIWRLD Agent OS desktop app's local daemon: JSON-RPC over its Unix socket, one JSON object per line.
 *
 *   → {"id":1,"method":"hello","params":{"token":"…","client":"sdk"}}
 *   ← {"id":1,"result":{"ok":true,"version":"…"}}
 *   → {"id":2,"method":"engine.status","params":{}}
 *   ← {"id":2,"result":{…}}            or  {"id":2,"error":{"code":"E_…","message":"…"}}
 *   ← {"event":"trade.open","data":{…},"ts":…,"seq":…}   after "sub"
 *
 * The first call on a connection must be `hello` with the token from the app's folder; {@link connectAgentOs} does that. The
 * socket never leaves the machine: there is no TCP listener.
 *
 * This client wraps the daemon's reads and its paper trading only. {@link AgentOsClient.call} refuses any other method unless
 * you list it in `allowMethods`: settings, keys, the vault, live arming and launches stay in the app.
 *
 * @module
 */
import { readFile } from "node:fs/promises";
import net from "node:net";

import { daemonPaths, type DaemonPathInputs } from "./paths.js";
import type {
  ActivityKind,
  ActivityPage,
  DaemonEvent,
  Decision,
  EngineStatus,
  EquityPoint,
  HomeSummary,
  Lane,
  OfficialTokenView,
  PaperAccount,
  PaperPosition,
  Portfolio,
  Position,
  Strategy,
  TokenSnap,
} from "./types.js";

/** Methods that only read. */
export const DAEMON_READ_METHODS = [
  "sys.ping",
  "sys.status",
  "sys.methods",
  "engine.status",
  "engine.strategies",
  "engine.feed",
  "engine.token",
  "engine.decisions",
  "trade.positions",
  "trade.get",
  "portfolio.get",
  "portfolio.equity",
  "home.summary",
  "activity.timeline",
  "agent.state",
  "agent.thoughts",
  "wallets.list",
  "wallets.signals",
  "chain.get",
  "market.status",
  "market.chains",
  "market.view.get",
  "market.trending",
  "market.lanes",
  "market.token",
  "market.candles",
  "market.holders",
  "market.traders",
  "market.search",
  "market.official",
  "market.officialToken",
  "market.paper.account",
  "market.paper.positions",
  "market.paper.get",
] as const;

/**
 * Methods that change a paper account, or start and stop the engine. The daemon itself decides who may call them: paper buys,
 * sells and resets come from the owner (a client named `desktop` or `cli`, or the paired phone), never from a client named `agent`.
 */
export const DAEMON_PAPER_METHODS = ["market.paper.buy", "market.paper.sell", "market.paper.reset", "portfolio.reset", "portfolio.deposit", "engine.start", "engine.stop"] as const;

export type DaemonReadMethod = (typeof DAEMON_READ_METHODS)[number];
export type DaemonPaperMethod = (typeof DAEMON_PAPER_METHODS)[number];

/** An error the daemon answered with (`E_AUTH`, `E_FORBIDDEN`, `E_NO_METHOD`, …), or one this client raised (`E_CLIENT_*`). */
export class AgentOsError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "AgentOsError";
  }
}

export interface AgentOsOptions extends DaemonPathInputs {
  /** The socket. Default: the app's, from {@link daemonPaths}. */
  socketPath?: string;
  /** The access token. Default: read from the app's `token` file. */
  token?: string;
  /** Where the token file is. Default: the app's. */
  tokenPath?: string;
  /** The name the daemon logs and decides by. Default `sdk`. */
  client?: string;
  /** Per call. Default 30 s. */
  timeoutMs?: number;
  /** Methods to allow beyond the read and paper ones. Use with care: these are the owner's controls. */
  allowMethods?: readonly string[];
  /** Answers longer than this end the connection. Default 4 MB, the daemon's own line limit. */
  maxLineBytes?: number;
}

interface Pending {
  resolve: (v: unknown) => void;
  reject: (e: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

type EventHandler = (e: DaemonEvent) => void;

const TOKEN_RE = /^[0-9a-f]{64}$/;

/** A connection to the daemon. Make one with {@link connectAgentOs}. */
export class AgentOsClient {
  /** What `hello` answered: `{ ok, version, pid }`. */
  hello: { ok: boolean; version?: string; pid?: number } | null = null;
  private sock: net.Socket | null = null;
  private buf = "";
  private nextId = 1;
  private readonly pending = new Map<number, Pending>();
  private readonly handlers = new Set<EventHandler>();
  private readonly allowed: Set<string>;
  private readonly timeoutMs: number;
  private readonly maxLine: number;

  constructor(private readonly opts: AgentOsOptions = {}) {
    this.allowed = new Set<string>([...DAEMON_READ_METHODS, ...DAEMON_PAPER_METHODS, ...(opts.allowMethods ?? [])]);
    this.timeoutMs = opts.timeoutMs ?? 30_000;
    this.maxLine = opts.maxLineBytes ?? 4 * 1024 * 1024;
  }

  get connected(): boolean {
    return !!this.sock && !this.sock.destroyed;
  }

  /** Opens the socket and says hello. Rejects with `E_AUTH` on a bad token, or a connection error if the app isn't running. */
  async connect(): Promise<this> {
    const paths = daemonPaths(this.opts);
    const socketPath = this.opts.socketPath ?? paths.socket;
    const token = this.opts.token ?? (await readFile(this.opts.tokenPath ?? paths.token, "utf8").catch(() => "")).trim();
    if (!TOKEN_RE.test(token)) throw new AgentOsError("E_CLIENT_TOKEN", "No daemon token: is the AIWRLD app installed and has it run once? Pass `token` or `tokenPath`.");
    await new Promise<void>((resolve, reject) => {
      const s = net.createConnection(socketPath);
      s.setEncoding("utf8");
      const fail = (e: Error) => reject(new AgentOsError("E_CLIENT_CONNECT", `Couldn't reach the AIWRLD daemon at its socket: ${e.message}. Is the app running?`));
      s.once("error", fail);
      s.once("connect", () => {
        s.off("error", fail);
        s.on("error", () => undefined);
        this.sock = s;
        resolve();
      });
      s.on("data", (chunk: string) => this.onData(chunk));
      s.on("close", () => this.failAll(new AgentOsError("E_CLIENT_CLOSED", "The connection to the daemon closed.")));
    });
    try {
      this.hello = (await this.raw("hello", { token, client: this.opts.client ?? "sdk" })) as AgentOsClient["hello"];
    } catch (error) {
      this.close();
      throw error;
    }
    return this;
  }

  /** Ends the connection. Pending calls reject. */
  close(): void {
    this.sock?.destroy();
    this.sock = null;
    this.failAll(new AgentOsError("E_CLIENT_CLOSED", "The client closed."));
  }

  /** Calls a method by name. Only the read and paper methods, and any in `allowMethods`. */
  call<T = unknown>(method: string, params: Record<string, unknown> = {}, opts: { timeoutMs?: number } = {}): Promise<T> {
    if (method === "hello" || method === "sub" || method === "unsub" || !this.allowed.has(method)) {
      return Promise.reject(new AgentOsError("E_CLIENT_METHOD", `${method} isn't one this client sends. It wraps the daemon's reads and paper trading; pass allowMethods to add one.`));
    }
    return this.raw(method, params, opts.timeoutMs) as Promise<T>;
  }

  /**
   * Subscribes to events by topic prefix (`"trade."`, `"activity."`, `"*"` for all). Replaces any earlier topics on this connection.
   * Returns a function that removes `handler`.
   */
  async subscribe(topics: readonly string[], handler: EventHandler): Promise<() => void> {
    this.handlers.add(handler);
    await this.raw("sub", { topics: [...topics] });
    return () => this.handlers.delete(handler);
  }

  // ---- reads ---------------------------------------------------------------------------------------------------------

  ping = () => this.call<{ pong: number }>("sys.ping");
  status = () => this.call<Record<string, unknown>>("sys.status");
  methods = () => this.call<string[]>("sys.methods");

  engineStatus = () => this.call<EngineStatus>("engine.status");
  strategies = () => this.call<Strategy[]>("engine.strategies");
  /** The coins the engine watches, best first by default. */
  feed = (p: { lane?: Lane | "all"; limit?: number; sort?: "score" | "age" | "vol" | "fees" } = {}) => this.call<TokenSnap[]>("engine.feed", p);
  /** One coin as the engine sees it, with its decisions. `null` if it isn't watched. */
  token = (mint: string) => this.call<{ token: TokenSnap; decisions: Decision[]; position?: Position; memories: unknown[] } | null>("engine.token", { mint });
  decisions = (p: { limit?: number; mint?: string } = {}) => this.call<Decision[]>("engine.decisions", p);

  positions = (p: { status?: "open" | "closed" | "all"; limit?: number; offset?: number } = {}) => this.call<Position[]>("trade.positions", p);
  position = (id: string) => this.call<Position | null>("trade.get", { id });
  portfolio = () => this.call<Portfolio>("portfolio.get");
  equity = (p: { sinceMs?: number; points?: number } = {}) => this.call<EquityPoint[]>("portfolio.equity", p);

  /** The Home screen: P&L today and over 7 days, open positions, the agent's state and the wallet's balance. */
  homeSummary = () => this.call<HomeSummary>("home.summary");
  /** The Activity feed, newest first. Pass `next` back as `before` for older rows. */
  activity = (p: { limit?: number; before?: string; kinds?: ActivityKind[]; since?: number } = {}) => this.call<ActivityPage>("activity.timeline", p);
  agentState = () => this.call<{ state: string; detail: string; thoughts: unknown[] }>("agent.state");

  /** $AIWRLD's price, market cap and holders. Never fails: a problem is in `error`. */
  officialToken = (p: { refresh?: boolean } = {}) => this.call<OfficialTokenView>("market.officialToken", p);
  marketTrending = (p: { chain?: string; window?: "1m" | "5m" | "1h" | "6h" | "24h"; limit?: number } = {}) => this.call<Record<string, unknown>>("market.trending", p);
  marketLanes = (p: { chain?: string } = {}) => this.call<Record<string, unknown>>("market.lanes", p);
  marketToken = (address: string, chain?: string) => this.call<Record<string, unknown>>("market.token", { address, chain });
  marketCandles = (address: string, p: { chain?: string; res?: string; to?: number; limit?: number } = {}) => this.call<Record<string, unknown>>("market.candles", { address, ...p });
  marketSearch = (q: string, chain?: string) => this.call<Record<string, unknown>>("market.search", { q, chain });

  // ---- paper ---------------------------------------------------------------------------------------------------------

  paperAccount = (chain: string) => this.call<PaperAccount>("market.paper.account", { chain });
  paperPositions = (p: { chain?: string; status?: "open" | "closed" | "all"; limit?: number } = {}) => this.call<PaperPosition[]>("market.paper.positions", p);
  paperPosition = (id: string) => this.call<PaperPosition | null>("market.paper.get", { id });
  /** A relay-priced paper buy. The daemon takes it from the owner's clients only (`client: "cli"` or `"desktop"`). */
  paperBuy = (p: { chain: string; mint: string; usd: number }) => this.call<PaperPosition>("market.paper.buy", p);
  /** Sells `pct` (default 100) of a paper position. Owner's clients only. */
  paperSell = (p: { id: string; pct?: number }) => this.call<PaperPosition>("market.paper.sell", p);

  /** Starts the trading engine, but only while it is in paper mode: a live engine is the owner's to start, in the app. */
  async startPaperEngine(strategy?: string): Promise<EngineStatus> {
    const s = await this.engineStatus();
    if (s.mode !== "paper") throw new AgentOsError("E_CLIENT_LIVE", "The engine is armed for live trading; start it from the AIWRLD app.");
    return this.call<EngineStatus>("engine.start", strategy ? { strategy } : {});
  }

  /** Stops new entries. Open positions are still managed to their exits. */
  stopEngine = () => this.call<EngineStatus>("engine.stop");

  // ---- the wire ------------------------------------------------------------------------------------------------------

  private raw(method: string, params: Record<string, unknown>, timeoutMs = this.timeoutMs): Promise<unknown> {
    const sock = this.sock;
    if (!sock || sock.destroyed) return Promise.reject(new AgentOsError("E_CLIENT_CLOSED", "Not connected to the daemon."));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new AgentOsError("E_CLIENT_TIMEOUT", `${method} got no answer within ${timeoutMs} ms.`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      sock.write(JSON.stringify({ id, method, params }) + "\n");
    });
  }

  private onData(chunk: string) {
    this.buf += chunk;
    if (this.buf.length > this.maxLine && !this.buf.includes("\n")) {
      this.sock?.destroy();
      this.failAll(new AgentOsError("E_CLIENT_LINE", "The daemon sent a line over the size limit."));
      return;
    }
    let i: number;
    while ((i = this.buf.indexOf("\n")) >= 0) {
      const line = this.buf.slice(0, i);
      this.buf = this.buf.slice(i + 1);
      if (!line.trim()) continue;
      let msg: { id?: number; result?: unknown; error?: { code?: string; message?: string }; event?: string; data?: unknown; ts?: number; seq?: number };
      try {
        msg = JSON.parse(line);
      } catch {
        continue;
      }
      if (typeof msg.event === "string") {
        const evt = { event: msg.event, data: msg.data, ts: msg.ts ?? 0, seq: msg.seq ?? 0 };
        for (const h of this.handlers) {
          try {
            h(evt);
          } catch {
            // a handler's own error never breaks the connection
          }
        }
        continue;
      }
      const p = typeof msg.id === "number" ? this.pending.get(msg.id) : undefined;
      if (!p) continue;
      this.pending.delete(msg.id!);
      clearTimeout(p.timer);
      if (msg.error) p.reject(new AgentOsError(String(msg.error.code ?? "E_INTERNAL"), String(msg.error.message ?? "The daemon answered with an error.")));
      else p.resolve(msg.result ?? null);
    }
  }

  private failAll(e: Error) {
    for (const p of this.pending.values()) {
      clearTimeout(p.timer);
      p.reject(e);
    }
    this.pending.clear();
  }
}

/** Connects to the daemon and says hello. */
export async function connectAgentOs(opts: AgentOsOptions = {}): Promise<AgentOsClient> {
  return new AgentOsClient(opts).connect();
}
