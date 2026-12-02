# Examples

Each file runs with `npx tsx examples/<file>.ts` from this folder, after `npm install` and `npm run build` at the repo root. None needs a key, and none spends anything.

| File | What it shows |
| --- | --- |
| [board.ts](board.ts) | The cross-chain board: counts, top coins, and walking every page |
| [trending.ts](trending.ts) | Trending from every chain, an external coin's page and chart, and site links |
| [coin-report.ts](coin-report.ts) | One Solana coin: price, risk, holders, top traders, launch type (`MINT`) |
| [candles-csv.ts](candles-csv.ts) | A day of 5-minute candles as CSV (`MINT`) |
| [wallet-report.ts](wallet-report.ts) | A wallet's PnL, trades, rewards and profile (`WALLET`) |
| [evm-board.ts](evm-board.ts) | An EVM chain through the API, plus polling for new trades (`CHAIN`) |
| [feed.ts](feed.ts) | The Feed, and fees paid out by type |
| [burn-tracker.ts](burn-tracker.ts) | The $AIWRLD buy back and burn |
| [live-trades.ts](live-trades.ts) | Every trade and launch as it happens, over the live stream |
| [perps-markets.ts](perps-markets.ts) | Perps markets grouped by coin, and candles |
| [robust-client.ts](robust-client.ts) | Retries, cache, hooks, cancellation and typed errors |
