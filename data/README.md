# @aiwrld/data

Typed reads of the [AIWRLD](https://aiwrld.xyz) API: coins on every chain, candles, trades, holders, risk, the Feed, trending, wallets, EVM reads, a self-healing live stream and read-only perps data. No key, no wallet.

This is the base package of the AIWRLD SDK: [`@aiwrld/launch`](../launch) and [`@aiwrld/agents`](../agents) build on it.

```bash
npm install @aiwrld/data
```

Node 20 or newer, or any modern browser. ESM only, with full types. One runtime dependency: `viem` (for EVM address checks).

## Quick start

```ts
import { createAiwrldClient } from "@aiwrld/data";
import { formatPrice, formatUsd } from "@aiwrld/data/utils";

const aiwrld = createAiwrldClient();

// the launchpad's board, every chain at once
const { items } = await aiwrld.market.list({ stages: ["new", "graduating"], sort: "volume" });
for (const coin of items.slice(0, 5)) console.log(coin.symbol, formatPrice(coin.priceUsd), formatUsd(coin.marketCapUsd));

// one Solana coin
const mint = items.find((c) => c.sol)!.address;
const [risk, holders] = await Promise.all([aiwrld.sol.tokens.risk(mint), aiwrld.sol.tokens.holders(mint)]);

// every trade, page by page
for await (const trade of aiwrld.sol.tokens.iterateTrades(mint).take(100)) console.log(trade.side, trade.valueUsd);

// live trades
aiwrld.live().trades(mint, ({ trade }) => console.log("live:", trade.side, trade.valueUsd));
```

## API overview

| Import | What it does | Docs |
| --- | --- | --- |
| `@aiwrld/data` | `createAiwrldClient`, `createAiwrldStream`, the HTTP core and errors, plus `live`, `perps` and `utils` as namespaces | |
| `@aiwrld/data/api` | Every public read, typed, with retries, cache and pagination | [docs/api.md](docs/api.md) |
| `@aiwrld/data/live` | The live stream, and a polling helper for EVM | [docs/live.md](docs/live.md) |
| `@aiwrld/data/perps` | Read-only perps market data from Hyperliquid, Aster and Jupiter, grouped by coin | [docs/perps.md](docs/perps.md) |
| `@aiwrld/data/utils` | Formatting, address checks, the chain registry and site links | [docs/utils.md](docs/utils.md) |
| `@aiwrld/data/errors` | The error classes every AIWRLD package throws | [docs/errors-and-http.md](docs/errors-and-http.md) |

The read client groups everything by area:

| Area | Methods |
| --- | --- |
| `aiwrld.platform` | `appConfig`, `tokenConfig`, `officialToken`, `status`, `statusSummary`, `chartEvents`, `ipfsUrl`, `logoUrl`, `health` |
| `aiwrld.market` | Coins across chains, with external trending coins on the All list: `list`, `iterate`, `trending`, `counts`, `search`, `stats` |
| `aiwrld.sol` | `config`, `status`, `stats`, `solPrice`, `locks`, `leaderboard`, `quote`, `txStatus`, `bundleStatus`, `balance` |
| `aiwrld.sol.tokens` | `list`, `iterate`, `search`, `get`, `find`, `candles`, `trades`, `iterateTrades`, `holders`, `topTraders`, `risk`, `creator`, `price`, `feePlan`, `buybacks`, `rewards`, `payout`, `marketing`, `metadata` |
| `aiwrld.sol.market` | Any Solana token through Jupiter, and external coins on every chain: `coin`, `candles`, `trending`, `launchers`, `quote`, `buildSwap` |
| `aiwrld.sol.wallets` | `pnl`, `trades`, `iterateTrades`, `rewards`, `analytics`, `activity`, `analysis`, `portfolio` |
| `aiwrld.sol.burn` | The $AIWRLD buy back and burn |
| `aiwrld.evm` | `config` (which EVM chains are switched on, with their contracts), `wallet`, `positions`, and `chain(key)` for one chain's reads |
| `aiwrld.feed` | `list`, `iterate`, `fees`, `feesOverview`, `profile`, `profileCoins`, `followers`, `following` |
| `aiwrld.multichain`, `aiwrld.social` | Launch groups; social accounts |
| `aiwrld.live()` | The live stream, shared by the client |

`AIWRLD_TOKEN` and `AIWRLD_MINT` name the official token: $AIWRLD, `EWmfdf4YPREJufPnxydUeYQMLiHW7NwX3EFd2xE5nSrP` on Solana (Token-2022, launched on Pump.fun, trading on PumpSwap).

Names that end in `Eth` (`priceEth`, `ethAmount`, `raisedEth`) hold the chain's native coin: SOL on Solana. The SDK keeps the API's names.

## Reliability

Retries on 5xx, 408, 425, 429, timeouts and network errors, with backoff and jitter, honouring `Retry-After`. A POST is retried only on a 429. Per-try timeouts, an `AbortSignal` per call, an optional GET cache with shared in-flight requests, request ids, `onRequest` / `onResponse` hooks, and a pluggable `fetch` and `apiUrl`. Every error is an `AiwrldError` with a stable `code`; see [docs/errors-and-http.md](docs/errors-and-http.md).

More in [`examples/`](examples) and at [aiwrld.xyz/docs](https://aiwrld.xyz/docs).

## License

MIT © AIWRLD
