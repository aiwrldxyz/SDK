/**
 * `@aiwrld/data`: every public read of the AIWRLD API, typed, plus the live stream. No key, no wallet. The root exports the read
 * client and its HTTP core flat, and the other parts as namespaces. Import a part directly to load only what it needs:
 *
 *   @aiwrld/data/api     every public read, typed, with retries, cache and pagination
 *   @aiwrld/data/live    the live stream: trades, launches, candles, chain head
 *   @aiwrld/data/perps   read-only perps market data, grouped by coin
 *   @aiwrld/data/utils   formatting, address checks, chain registry, site links
 *   @aiwrld/data/errors  the error classes every AIWRLD package throws
 *
 * @module
 */
export * as live from "./live/index.js";
export * as perps from "./perps/index.js";
export * as utils from "./utils/index.js";

export { AiwrldClient, createAiwrldClient, type AiwrldClientOptions } from "./client.js";
export { AiwrldStream, createAiwrldStream, type StreamOptions } from "./live/stream.js";
export { ApiClient, DEFAULT_API_URL, type ApiOptions, type RequestOptions } from "./shared/api.js";
export { MemoryCache, type AiwrldCache } from "./shared/cache.js";
export { Paginator, paginate, type Page } from "./shared/paginate.js";
export type { RetryOptions } from "./shared/retry.js";
export { SDK_VERSION } from "./shared/version.js";
export { AIWRLD_MINT, AIWRLD_TOKEN } from "./token.js";
export { isEvmToken, isOutsideToken, isSolToken, normalizeCandleInterval, tokenChain, type CandleInterval, type MarketToken } from "./api/common.js";
export * from "./shared/errors.js";
