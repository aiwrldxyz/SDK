/**
 * Read tools over `@aiwrld/data`: the board across chains, one coin, its trades and holders, trending, the Feed, a wallet's
 * portfolio and the platform's numbers. All `read`: none can spend.
 *
 * Answers are trimmed to the fields a model needs, so a tool result stays small.
 *
 * @module
 */
import { createAiwrldClient, type AiwrldClient, type AiwrldClientOptions } from "@aiwrld/data";
import { tokenChain, type MarketToken } from "@aiwrld/data/api";
import { AIWRLD_TOKEN } from "@aiwrld/data/api";

import { defineTool, type AnyAgentTool } from "./types.js";

const SOL_ADDRESS = "^[1-9A-HJ-NP-Za-km-z]{32,44}$";
const ANY_ADDRESS = "^([1-9A-HJ-NP-Za-km-z]{32,44}|0x[0-9a-fA-F]{40})$";
const CHAINS = ["solana", "robinhood", "bnb", "hyperevm", "base", "arc", "ethereum", "arbitrum", "avalanche"] as const;

/** A coin row cut down to what a model reads. */
export function compactCoin(t: MarketToken) {
  return {
    chain: tokenChain(t),
    address: t.address,
    symbol: t.symbol,
    name: t.name,
    stage: t.status,
    launchedHere: !t.outside,
    priceUsd: t.priceUsd,
    marketCapUsd: t.marketCapUsd,
    liquidityUsd: t.liquidityUsd,
    volume24hUsd: t.volume24hUsd,
    changePct: t.change,
    holders: t.holders,
    taxBps: t.taxBps,
    createdAt: t.createdAt,
  };
}

export interface DataToolsOptions {
  /** The client to read with. Default: a new one on the public API. */
  client?: AiwrldClient;
  /** Options for the default client. */
  clientOptions?: AiwrldClientOptions;
}

/** Every read tool over the public API. */
export function createDataTools(opts: DataToolsOptions = {}): AnyAgentTool[] {
  const c = opts.client ?? createAiwrldClient(opts.clientOptions);

  return [
    defineTool({
      name: "aiwrld_list_coins",
      kind: "read",
      description:
        "List coins on the AIWRLD launchpad across chains (Solana and the EVM chains), newest first by default. Use it to scan the board, find new launches, or rank by volume or market cap. Returns up to `limit` coins with price, market cap, volume, holders and stage (new, graduating, migrated).",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          chains: { type: "array", description: "Chains to include. Default: every live chain.", items: { type: "string", enum: CHAINS, description: "A chain key." }, maxItems: 9 },
          stages: { type: "array", description: "Stages to include. Default: all.", items: { type: "string", enum: ["new", "graduating", "migrated"], description: "A stage." } },
          sort: { type: "string", description: "Sort key. Default age.", enum: ["age", "marketCap", "volume", "liquidity", "holders", "change1h", "change24h", "progress"] },
          ownOnly: { type: "boolean", description: "Only coins launched on AIWRLD, leaving out external trending coins. Default false." },
          limit: { type: "integer", description: "How many to return, 1 to 50. Default 20.", minimum: 1, maximum: 50 },
        },
      },
      handler: async (i: { chains?: string[]; stages?: ("new" | "graduating" | "migrated")[]; sort?: "age"; ownOnly?: boolean; limit?: number }) => {
        const page = await c.market.list({ chains: i.chains as never, stages: i.stages, sort: i.sort, ownOnly: i.ownOnly });
        return { coins: page.items.slice(0, i.limit ?? 20).map(compactCoin), more: page.nextCursor != null };
      },
    }),

    defineTool({
      name: "aiwrld_search_coins",
      kind: "read",
      description: "Search AIWRLD coins by name, ticker or address across chains. Returns the best matches with price and market cap.",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["query"],
        properties: {
          query: { type: "string", description: "A name, a ticker (with or without $) or an address.", minLength: 1, maxLength: 64 },
          limit: { type: "integer", description: "1 to 20. Default 8.", minimum: 1, maximum: 20 },
        },
      },
      handler: async (i: { query: string; limit?: number }) => {
        const found = await c.market.search(i.query, { limit: i.limit ?? 8 });
        return { coins: found.map(compactCoin) };
      },
    }),

    defineTool({
      name: "aiwrld_trending",
      kind: "read",
      description: "The cross-chain Trending list: coins launched on AIWRLD and external coins trending on their chains, ranked. Use it to see what is moving right now.",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          chains: { type: "array", description: "Chains to include. Default: every live chain.", items: { type: "string", enum: CHAINS, description: "A chain key." } },
          limit: { type: "integer", description: "1 to 50. Default 20.", minimum: 1, maximum: 50 },
        },
      },
      handler: async (i: { chains?: string[]; limit?: number }) => {
        const t = await c.market.trending({ chains: i.chains as never });
        return { coins: t.coins.slice(0, i.limit ?? 20) };
      },
    }),

    defineTool({
      name: "aiwrld_coin",
      kind: "read",
      description:
        "One coin's market page on any live chain: price, market cap, liquidity, volume, holders, socials and, for coins launched on AIWRLD, the launch's terms. Pass the chain for a 0x address.",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["address"],
        properties: {
          address: { type: "string", description: "The coin's mint (Solana) or 0x address (EVM).", pattern: ANY_ADDRESS },
          chain: { type: "string", description: "The chain key. Default solana; required for a 0x address.", enum: CHAINS },
        },
      },
      handler: (i: { address: string; chain?: string }) => c.sol.market.coin(i.address, i.chain ? { chain: i.chain } : {}),
    }),

    defineTool({
      name: "aiwrld_coin_risk",
      kind: "read",
      description: "Risk checks for a Solana coin launched on AIWRLD: holder concentration, the creator's history and other flags. Read it before suggesting a buy.",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["mint"],
        properties: { mint: { type: "string", description: "The coin's Solana mint.", pattern: SOL_ADDRESS } },
      },
      handler: (i: { mint: string }) => c.sol.tokens.risk(i.mint),
    }),

    defineTool({
      name: "aiwrld_coin_trades",
      kind: "read",
      description: "The latest trades on a Solana coin launched on AIWRLD, newest first: side, size in USD, trader and time.",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["mint"],
        properties: {
          mint: { type: "string", description: "The coin's Solana mint.", pattern: SOL_ADDRESS },
          limit: { type: "integer", description: "1 to 100. Default 30.", minimum: 1, maximum: 100 },
        },
      },
      handler: async (i: { mint: string; limit?: number }) => {
        const page = await c.sol.tokens.trades(i.mint);
        return {
          trades: page.items.slice(0, i.limit ?? 30).map((t) => ({ side: t.side, valueUsd: t.valueUsd, trader: t.trader, timestamp: t.timestamp, txHash: t.txHash })),
        };
      },
    }),

    defineTool({
      name: "aiwrld_coin_holders",
      kind: "read",
      description: "The top holders of a Solana coin launched on AIWRLD, with their share of supply.",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["mint"],
        properties: {
          mint: { type: "string", description: "The coin's Solana mint.", pattern: SOL_ADDRESS },
          limit: { type: "integer", description: "1 to 100. Default 20.", minimum: 1, maximum: 100 },
        },
      },
      handler: async (i: { mint: string; limit?: number }) => {
        const holders = await c.sol.tokens.holders(i.mint);
        return { holders: (Array.isArray(holders) ? holders : []).slice(0, i.limit ?? 20) };
      },
    }),

    defineTool({
      name: "aiwrld_feed",
      kind: "read",
      description: "The AIWRLD Feed: launches, big trades, claims and posts as they happen. Use it for a quick sense of what the platform is doing.",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: { limit: { type: "integer", description: "1 to 50. Default 20.", minimum: 1, maximum: 50 } },
      },
      handler: async (i: { limit?: number }) => c.feed.list({ limit: i.limit ?? 20 }),
    }),

    defineTool({
      name: "aiwrld_wallet_portfolio",
      kind: "read",
      description: "A Solana wallet's holdings and their value, as AIWRLD sees them. Read-only: it never needs a key.",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["wallet"],
        properties: { wallet: { type: "string", description: "A Solana wallet address.", pattern: SOL_ADDRESS } },
      },
      handler: (i: { wallet: string }) => c.sol.wallets.portfolio(i.wallet),
    }),

    defineTool({
      name: "aiwrld_platform_stats",
      kind: "read",
      description: "Platform-wide numbers across chains: coins launched, volume and the like.",
      inputSchema: { type: "object", additionalProperties: false, properties: {} },
      handler: () => c.market.stats(),
    }),

    defineTool({
      name: "aiwrld_official_token",
      kind: "read",
      description: "The official $AIWRLD token: its Solana mint and, when the platform has it configured, its live config.",
      inputSchema: { type: "object", additionalProperties: false, properties: {} },
      handler: async () => ({ token: AIWRLD_TOKEN, config: await c.platform.officialToken().catch(() => null) }),
    }),
  ];
}
