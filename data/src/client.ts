/**
 * `AiwrldClient`: one typed client for every public read of the AIWRLD API, plus the live stream. No key, no wallet.
 *
 * ```ts
 * import { createAiwrldClient } from "@aiwrld/data";
 *
 * const aiwrld = createAiwrldClient();
 * const { items } = await aiwrld.market.list({ stages: ["new"], sort: "volume" });
 * const coin = await aiwrld.sol.tokens.get(items[0]!.address);
 * for await (const trade of aiwrld.sol.tokens.iterateTrades(coin.address).take(100)) console.log(trade);
 * ```
 *
 * For launches and trades that need a signature, use `AiwrldSolana` (`/solana`) and `AiwrldEvm` (`/evm`).
 *
 * @module
 */
import { EvmApi } from "./api/evm.js";
import { FeedApi } from "./api/feed.js";
import { MarketApi, MultichainGroupsApi, PlatformApi, SocialApi } from "./api/platform.js";
import { SolApi } from "./api/sol.js";
import { AiwrldStream, type StreamOptions } from "./live/stream.js";
import { ApiClient, type ApiOptions } from "./shared/api.js";

export interface AiwrldClientOptions extends ApiOptions {
  /** Settings for {@link AiwrldClient.live}. Its URL follows `apiUrl` unless you set `stream.url`. */
  stream?: Omit<StreamOptions, "apiUrl">;
}

/** Every public read, grouped by area. */
export class AiwrldClient {
  /** The HTTP core, for a route the SDK doesn't wrap yet: `aiwrld.api.get<T>("/path")`. */
  readonly api: ApiClient;
  /** Site settings, $AIWRLD's config, status, chart events, IPFS. */
  readonly platform: PlatformApi;
  /** The launchpad's coins across every chain at once. */
  readonly market: MarketApi;
  /** Solana: coins, the Jupiter market, wallets, burns, leaderboards, marketing. */
  readonly sol: SolApi;
  /** EVM chains: per-chain boards, coins, marketing and hidden wallets. */
  readonly evm: EvmApi;
  /** The Feed, profiles and the fee board. */
  readonly feed: FeedApi;
  /** Multi-chain launch groups. */
  readonly multichain: MultichainGroupsApi;
  /** Social accounts, for social launches. */
  readonly social: SocialApi;

  private readonly streamOpts: StreamOptions;
  private stream: AiwrldStream | null = null;

  constructor(opts: AiwrldClientOptions = {}) {
    const { stream, ...api } = opts;
    this.api = new ApiClient(api);
    this.platform = new PlatformApi(this.api);
    this.market = new MarketApi(this.api);
    this.sol = new SolApi(this.api);
    this.evm = new EvmApi(this.api);
    this.feed = new FeedApi(this.api);
    this.multichain = new MultichainGroupsApi(this.api);
    this.social = new SocialApi(this.api);
    this.streamOpts = { ...stream, apiUrl: this.api.apiUrl };
  }

  /** The live stream, opened on first subscription and shared by every caller of this client. */
  live(): AiwrldStream {
    if (!this.stream || this.stream.state === "closed") this.stream = new AiwrldStream(this.streamOpts);
    return this.stream;
  }

  /** Closes the live stream, if open. */
  close(): void {
    this.stream?.close();
    this.stream = null;
  }
}

export const createAiwrldClient = (opts: AiwrldClientOptions = {}) => new AiwrldClient(opts);
