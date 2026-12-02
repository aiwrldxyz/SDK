/**
 * Tools over the AIWRLD Agent OS daemon on this Mac: its engine's view of the market, its positions and P&L, the Activity feed and
 * relay-priced paper trades. Reads are `read`; paper buys and sells are `paper`: they never touch real money, so the guard allows
 * them in paper mode too. The daemon still decides who may place them (see `AgentOsClient.paperBuy`).
 *
 * @module
 */
import type { AgentOsClient } from "../daemon/client.js";
import { defineTool, type AnyAgentTool } from "./types.js";

/** Daemon tools for a connected client. */
export function createDaemonTools(os: AgentOsClient): AnyAgentTool[] {
  return [
    defineTool({
      name: "aiwrld_os_home",
      kind: "read",
      description: "The Agent OS Home screen: realized P&L today and over 7 days, open positions, the agent's and the trader's state, and the wallet's balance.",
      inputSchema: { type: "object", additionalProperties: false, properties: {} },
      handler: () => os.homeSummary(),
    }),
    defineTool({
      name: "aiwrld_os_engine_status",
      kind: "read",
      description: "Whether the trading engine runs, in paper or live mode, with which strategy, and how many coins it watches.",
      inputSchema: { type: "object", additionalProperties: false, properties: {} },
      handler: () => os.engineStatus(),
    }),
    defineTool({
      name: "aiwrld_os_feed",
      kind: "read",
      description: "The coins the engine watches, with its score (0 to 100), lane, fees, holders and flags.",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          lane: { type: "string", description: "One lane, or all. Default all.", enum: ["fresh", "momentum", "bonding", "copy", "watch", "all"] },
          sort: { type: "string", description: "Default score.", enum: ["score", "age", "vol", "fees"] },
          limit: { type: "integer", description: "1 to 100. Default 20.", minimum: 1, maximum: 100 },
        },
      },
      handler: (i: { lane?: "all"; sort?: "score"; limit?: number }) => os.feed({ lane: i.lane, sort: i.sort, limit: i.limit ?? 20 }),
    }),
    defineTool({
      name: "aiwrld_os_positions",
      kind: "read",
      description: "The engine's positions (paper or live, as the engine runs), with size, P&L and fills.",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          status: { type: "string", description: "Default open.", enum: ["open", "closed", "all"] },
          limit: { type: "integer", description: "1 to 100. Default 20.", minimum: 1, maximum: 100 },
        },
      },
      handler: (i: { status?: "open" | "closed" | "all"; limit?: number }) => os.positions({ status: i.status ?? "open", limit: i.limit ?? 20 }),
    }),
    defineTool({
      name: "aiwrld_os_activity",
      kind: "read",
      description: "The Activity feed, newest first: trades, launches, approvals, vault moves, agent notes and alerts.",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          limit: { type: "integer", description: "1 to 100. Default 20.", minimum: 1, maximum: 100 },
          kinds: { type: "array", description: "Only these kinds.", items: { type: "string", enum: ["trade", "launch", "approval", "vault", "agent", "alert"], description: "A kind." } },
        },
      },
      handler: (i: { limit?: number; kinds?: ("trade" | "launch" | "approval" | "vault" | "agent" | "alert")[] }) => os.activity({ limit: i.limit ?? 20, kinds: i.kinds }),
    }),
    defineTool({
      name: "aiwrld_os_official_token",
      kind: "read",
      description: "The $AIWRLD token's price, market cap, liquidity and holders.",
      inputSchema: { type: "object", additionalProperties: false, properties: {} },
      handler: () => os.officialToken(),
    }),
    defineTool({
      name: "aiwrld_os_paper_account",
      kind: "read",
      description: "The relay-priced paper account on one chain: cash, equity and open paper positions.",
      inputSchema: { type: "object", additionalProperties: false, required: ["chain"], properties: { chain: { type: "string", description: "An Agent OS chain id with paper trading, like base or elysium.", minLength: 2, maxLength: 20 } } },
      handler: (i: { chain: string }) => os.paperAccount(i.chain),
    }),
    defineTool({
      name: "aiwrld_os_paper_buy",
      kind: "paper",
      description: "A paper buy, priced from live market data: no real money moves. Size in USD.",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["chain", "mint", "usd"],
        properties: {
          chain: { type: "string", description: "An Agent OS chain id with paper trading.", minLength: 2, maxLength: 20 },
          mint: { type: "string", description: "The coin's address.", pattern: "^([1-9A-HJ-NP-Za-km-z]{32,44}|0x[0-9a-fA-F]{40})$" },
          usd: { type: "number", description: "Paper dollars to spend.", exclusiveMinimum: 0, maximum: 100000 },
        },
      },
      handler: (i: { chain: string; mint: string; usd: number }) => os.paperBuy(i),
    }),
    defineTool({
      name: "aiwrld_os_paper_sell",
      kind: "paper",
      description: "Sell part or all of a paper position. No real money moves.",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id"],
        properties: {
          id: { type: "string", description: "The paper position's id.", minLength: 1, maxLength: 80 },
          pct: { type: "number", description: "Percent to sell, 1 to 100. Default 100.", minimum: 1, maximum: 100 },
        },
      },
      handler: (i: { id: string; pct?: number }) => os.paperSell(i),
    }),
  ];
}
