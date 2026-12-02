# Changelog

All notable changes to `@aiwrld/data` are listed here. The format follows [Keep a Changelog](https://keepachangelog.com), and versions follow [Semantic Versioning](https://semver.org).

## 0.1.0

First release.

- `createAiwrldClient`: every public read of the AIWRLD API, typed and grouped by area: platform, the cross-chain market, Solana coins, the Jupiter market, wallets, the buy back and burn, marketing, EVM chains, the Feed, multi-chain groups and social accounts.
- The HTTP core: retries with backoff and jitter that honour `Retry-After`, per-try timeouts, `AbortSignal`, an optional GET cache with shared in-flight requests, request ids, hooks, a pluggable `fetch` and `apiUrl`. Error answers in either `{ error, message }` or `{ error: { code, message } }` form become an `AiwrldApiError` with the code.
- `AiwrldError` and its subclasses, with stable codes (`aiwrld_error`, `invalid_input`, `rate_limited`, …), recognised across copies of the package by `isAiwrldError`. Also at `@aiwrld/data/errors`.
- The live stream (`createAiwrldStream`, `aiwrld.live()`): trades, launches, token updates, candles and the chain head over one reconnecting WebSocket, with typed filters and async iterators; `pollTrades` for EVM.
- Read-only perps data from Hyperliquid, Aster and Jupiter Perps, grouped by coin.
- Utilities: price and amount formatting, address checks, the chain registry (Solana plus eight live EVM chains), explorer and site links.
- `AIWRLD_TOKEN` / `AIWRLD_MINT`: the official $AIWRLD token on Solana.
- Requests from servers carry `x-aiwrld-sdk` with the package version.
