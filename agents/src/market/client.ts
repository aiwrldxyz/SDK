/**
 * The site's agent market routes, `/api/market/*`: the same market data the AIWRLD Agent OS app reads, in the app's shapes. One
 * coin shape for every chain (`AgentCoin`), so an agent can compare coins across chains without caring where each came from.
 *
 *   GET /market/trending?chain=&window=&limit=     GET /market/lanes?chain=
 *   GET /market/token/:address?chain=              GET /market/token/:address/candles?chain=&res=&to=&limit=
 *   GET /market/token/:address/holders?chain=      GET /market/token/:address/traders?chain=
 *   GET /market/search?q=&chain=                   GET /market/official    GET /market/overview
 *
 * Chains use the app's ids: `sol`, `bsc`, `base`, `hyperevm`, `robinhood`, `arc` have data today; the other ids the app knows
 * answer empty lists. Errors come back as `AiwrldApiError` with codes such as `E_BAD` and `E_NOT_FOUND`.
 *
 * @module
 */
import { ApiClient, AiwrldInputError, type ApiOptions, type RequestOptions } from "@aiwrld/data/api";

/** The chain ids the agent market routes take. */
export const AGENT_MARKET_CHAINS = ["sol", "bsc", "elysium", "hyperevm", "base", "eth", "robinhood", "arbitrum", "avalanche", "arc", "monad", "xlayer", "stable", "megaeth", "tron"] as const;
export type AgentMarketChain = (typeof AGENT_MARKET_CHAINS)[number];
/** Chains the site has data for today. */
export const AGENT_MARKET_DATA_CHAINS = ["sol", "bsc", "base", "hyperevm", "robinhood", "arc"] as const satisfies readonly AgentMarketChain[];

export const AGENT_MARKET_WINDOWS = ["1m", "5m", "1h", "6h", "24h"] as const;
export type AgentMarketWindow = (typeof AGENT_MARKET_WINDOWS)[number];
export const AGENT_MARKET_RESOLUTIONS = ["1s", "30s", "1m", "5m", "15m", "1h", "4h", "1d"] as const;
export type AgentMarketResolution = (typeof AGENT_MARKET_RESOLUTIONS)[number];

/** A coin on any chain, in the app's shape. Unknown numbers are `null`, never 0. */
export interface AgentCoin {
  mint: string;
  chain: string;
  name: string;
  symbol: string;
  image: string | null;
  priceUsd: number | null;
  mcapUsd: number | null;
  liquidityUsd: number | null;
  volumeUsd: number | null;
  changePct: number | null;
  buys: number | null;
  sells: number | null;
  holders: number | null;
  createdAt: number | null;
  /** `pump`, `pumpswap`, `raydium`, `meteora`, `orca` or `other`. */
  venue: string;
  /** 0 to 100 on a bonding curve; 100 once migrated. */
  curvePct: number | null;
  top10Pct: number | null;
  devPct: number | null;
  snipers: number | null;
  bundlerPct: number | null;
  socials: { x?: string; telegram?: string; website?: string };
  /** `AIWRLD` for a coin launched on the platform. */
  launchpad?: string;
  official?: boolean;
  devAddress?: string;
  [key: string]: unknown;
}

export interface AgentCandle {
  /** Unix seconds. */
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

export interface AgentHolder {
  address: string;
  pct: number | null;
  amount: number | null;
  valueUsd: number | null;
  tags: string[];
  [key: string]: unknown;
}

export interface AgentTrader {
  address: string;
  boughtUsd: number | null;
  soldUsd: number | null;
  pnlUsd: number | null;
  pnlPct: number | null;
  [key: string]: unknown;
}

export interface AgentOfficial {
  show: boolean;
  name: string;
  symbol: string;
  mint: string;
  chain: string;
  status: string;
  note: string | null;
  image: string | null;
  coin: AgentCoin | null;
  ts: number;
}

const ADDRESS = /^([1-9A-HJ-NP-Za-km-z]{32,44}|0x[0-9a-fA-F]{40})$/;

function chainOf(chain: string | undefined): AgentMarketChain | undefined {
  if (chain === undefined) return undefined;
  if (!(AGENT_MARKET_CHAINS as readonly string[]).includes(chain)) throw new AiwrldInputError(`Unknown chain ${JSON.stringify(chain)}. Use one of ${AGENT_MARKET_CHAINS.join(", ")}.`);
  return chain as AgentMarketChain;
}

function addressOf(address: string): string {
  if (typeof address !== "string" || !ADDRESS.test(address)) throw new AiwrldInputError(`${JSON.stringify(address)} isn't a Solana or EVM address.`);
  return address;
}

/** The agent market routes. */
export class AgentMarketClient {
  readonly api: ApiClient;

  constructor(api: ApiClient | ApiOptions = {}) {
    this.api = api instanceof ApiClient ? api : new ApiClient(api);
  }

  /** One chain's trending coins, as ranked upstream, then the platform's own coins by volume. */
  trending(o: { chain: AgentMarketChain; window?: AgentMarketWindow; limit?: number }, opts?: RequestOptions) {
    const chain = chainOf(o.chain);
    if (!chain) throw new AiwrldInputError("trending needs a chain.");
    if (o.window !== undefined && !AGENT_MARKET_WINDOWS.includes(o.window)) throw new AiwrldInputError(`window is one of ${AGENT_MARKET_WINDOWS.join(", ")}.`);
    if (o.limit !== undefined && !(Number.isInteger(o.limit) && o.limit >= 1 && o.limit <= 100)) throw new AiwrldInputError("limit is 1 to 100.");
    return this.api.get<{ chain: string; window: AgentMarketWindow; coins: AgentCoin[]; ts: number }>("/market/trending", { chain, window: o.window, limit: o.limit }, opts);
  }

  /** The Live board's three lanes: fresh launches, coins about to graduate, and graduated ones. */
  lanes(o: { chain?: AgentMarketChain; launchpads?: Partial<Record<"fresh" | "soon" | "graduated", string[]>>; quotes?: Partial<Record<"fresh" | "soon" | "graduated", string[]>> } = {}, opts?: RequestOptions) {
    const q: Record<string, string | undefined> = { chain: chainOf(o.chain) };
    for (const lane of ["fresh", "soon", "graduated"] as const) {
      if (o.launchpads?.[lane]?.length) q[`lp_${lane}`] = o.launchpads[lane]!.join(",");
      if (o.quotes?.[lane]?.length) q[`qt_${lane}`] = o.quotes[lane]!.join(",");
    }
    return this.api.get<{ chain: string; fresh: AgentCoin[]; soon: AgentCoin[]; graduated: AgentCoin[]; ts: number }>("/market/lanes", q, opts);
  }

  /** One coin's page. A base58 address defaults to `sol`, a 0x one to `base`: pass the chain for any other. */
  token(address: string, o: { chain?: AgentMarketChain } = {}, opts?: RequestOptions) {
    return this.api.get<AgentCoin & Record<string, unknown>>(`/market/token/${encodeURIComponent(addressOf(address))}`, { chain: chainOf(o.chain) }, opts);
  }

  /** Candles, oldest first. `to` is Unix seconds; `limit` 1 to 500 (default 300). */
  candles(address: string, o: { chain?: AgentMarketChain; res?: AgentMarketResolution; to?: number; limit?: number } = {}, opts?: RequestOptions) {
    if (o.res !== undefined && !AGENT_MARKET_RESOLUTIONS.includes(o.res)) throw new AiwrldInputError(`res is one of ${AGENT_MARKET_RESOLUTIONS.join(", ")}.`);
    if (o.to !== undefined && !(Number.isInteger(o.to) && o.to > 0)) throw new AiwrldInputError("to is Unix seconds.");
    if (o.limit !== undefined && !(Number.isInteger(o.limit) && o.limit >= 1 && o.limit <= 500)) throw new AiwrldInputError("limit is 1 to 500.");
    return this.api.get<{ res: AgentMarketResolution; candles: AgentCandle[] }>(`/market/token/${encodeURIComponent(addressOf(address))}/candles`, { chain: chainOf(o.chain), res: o.res, to: o.to, limit: o.limit }, opts);
  }

  /** Top holders. The site keeps holder lists for its own Solana coins only; other coins answer an empty list. */
  holders(address: string, o: { chain?: AgentMarketChain } = {}, opts?: RequestOptions) {
    return this.api.get<{ holders: AgentHolder[] }>(`/market/token/${encodeURIComponent(addressOf(address))}/holders`, { chain: chainOf(o.chain) }, opts);
  }

  /** Top traders, for the platform's own Solana coins. */
  traders(address: string, o: { chain?: AgentMarketChain } = {}, opts?: RequestOptions) {
    return this.api.get<{ traders: AgentTrader[] }>(`/market/token/${encodeURIComponent(addressOf(address))}/traders`, { chain: chainOf(o.chain) }, opts);
  }

  /** Search by name, ticker or address: 1 to 64 characters, one chain or `all` (default). At most 50 coins. */
  search(q: string, o: { chain?: AgentMarketChain | "all" } = {}, opts?: RequestOptions) {
    const text = typeof q === "string" ? q.trim() : "";
    if (!text || Array.from(text).length > 64) throw new AiwrldInputError("Search with 1 to 64 characters.");
    const chain = o.chain === "all" || o.chain === undefined ? undefined : chainOf(o.chain);
    return this.api.get<{ coins: AgentCoin[] }>("/market/search", { q: text, chain }, opts);
  }

  /** The official $AIWRLD token's widget. */
  official(opts?: RequestOptions) {
    return this.api.get<AgentOfficial>("/market/official", {}, opts);
  }

  /** SOL's USD price and whether the Live board is live. */
  overview(opts?: RequestOptions) {
    return this.api.get<{ solUsd: number | null; live: boolean; ts: number }>("/market/overview", {}, opts);
  }
}

export const createAgentMarketClient = (api: ApiClient | ApiOptions = {}) => new AgentMarketClient(api);
