/**
 * Read tools over the site's agent market routes: trending per chain, the Live board's lanes, any coin's page and candles, and
 * search, in one coin shape for every chain.
 *
 * @module
 */
import { AGENT_MARKET_CHAINS, AGENT_MARKET_RESOLUTIONS, AGENT_MARKET_WINDOWS, AgentMarketClient } from "../market/client.js";
import { defineTool, type AnyAgentTool } from "./types.js";

const ADDRESS = "^([1-9A-HJ-NP-Za-km-z]{32,44}|0x[0-9a-fA-F]{40})$";
const chain = { type: "string" as const, description: "The chain id: sol, bsc, base, hyperevm, robinhood or arc have data.", enum: AGENT_MARKET_CHAINS };

/** Market read tools. */
export function createMarketTools(client: AgentMarketClient = new AgentMarketClient()): AnyAgentTool[] {
  return [
    defineTool({
      name: "aiwrld_market_trending",
      kind: "read",
      description: "Trending coins on one chain over a time window (1m, 5m, 1h, 6h, 24h), with price, market cap, liquidity, volume, change and holders.",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["chain"],
        properties: {
          chain,
          window: { type: "string", description: "The window. Default 1h.", enum: AGENT_MARKET_WINDOWS },
          limit: { type: "integer", description: "1 to 100. Default 25.", minimum: 1, maximum: 100 },
        },
      },
      handler: (i: { chain: (typeof AGENT_MARKET_CHAINS)[number]; window?: (typeof AGENT_MARKET_WINDOWS)[number]; limit?: number }) => client.trending({ chain: i.chain, window: i.window, limit: i.limit ?? 25 }),
    }),
    defineTool({
      name: "aiwrld_market_lanes",
      kind: "read",
      description: "The Live board on one chain: fresh launches, coins close to graduating (soon) and graduated coins.",
      inputSchema: { type: "object", additionalProperties: false, properties: { chain } },
      handler: (i: { chain?: (typeof AGENT_MARKET_CHAINS)[number] }) => client.lanes({ chain: i.chain }),
    }),
    defineTool({
      name: "aiwrld_market_coin",
      kind: "read",
      description: "One coin's page on any chain. A base58 address is read on sol and a 0x one on base unless you pass the chain.",
      inputSchema: { type: "object", additionalProperties: false, required: ["address"], properties: { address: { type: "string", description: "The coin's address.", pattern: ADDRESS }, chain } },
      handler: (i: { address: string; chain?: (typeof AGENT_MARKET_CHAINS)[number] }) => client.token(i.address, { chain: i.chain }),
    }),
    defineTool({
      name: "aiwrld_market_candles",
      kind: "read",
      description: "Price candles for a coin, oldest first: t (Unix seconds), o, h, l, c, v.",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["address"],
        properties: {
          address: { type: "string", description: "The coin's address.", pattern: ADDRESS },
          chain,
          res: { type: "string", description: "Candle size. Default 1m.", enum: AGENT_MARKET_RESOLUTIONS },
          limit: { type: "integer", description: "1 to 500. Default 120.", minimum: 1, maximum: 500 },
        },
      },
      handler: (i: { address: string; chain?: (typeof AGENT_MARKET_CHAINS)[number]; res?: (typeof AGENT_MARKET_RESOLUTIONS)[number]; limit?: number }) =>
        client.candles(i.address, { chain: i.chain, res: i.res, limit: i.limit ?? 120 }),
    }),
    defineTool({
      name: "aiwrld_market_search",
      kind: "read",
      description: "Search coins by name, ticker or address on one chain or all of them.",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["query"],
        properties: {
          query: { type: "string", description: "1 to 64 characters.", minLength: 1, maxLength: 64 },
          chain: { type: "string", description: "A chain id, or all. Default all.", enum: [...AGENT_MARKET_CHAINS, "all"] },
        },
      },
      handler: (i: { query: string; chain?: (typeof AGENT_MARKET_CHAINS)[number] | "all" }) => client.search(i.query, { chain: i.chain }),
    }),
  ];
}
