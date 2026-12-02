# Agent market routes

```ts
import { createAgentMarketClient } from "@aiwrld/agents/market";

const market = createAgentMarketClient(); // or (apiClient) or ({ apiUrl, fetch, … })
const { coins } = await market.trending({ chain: "sol", window: "5m" });
```

The site's `/api/market/*` routes: the market data the AIWRLD Agent OS app reads, with one coin shape for every chain (`AgentCoin`: `mint`, `chain`, `symbol`, `priceUsd`, `mcapUsd`, `liquidityUsd`, `volumeUsd`, `changePct`, `holders`, `venue`, `curvePct`, `socials`, …). Unknown numbers are `null`, never 0.

| Method | Route | Notes |
| --- | --- | --- |
| `trending({ chain, window?, limit? })` | `GET /market/trending` | `window`: `1m`, `5m`, `1h` (default), `6h`, `24h`. `limit` 1 to 100 |
| `lanes({ chain?, launchpads?, quotes? })` | `GET /market/lanes` | The Live board: `fresh`, `soon`, `graduated`, each filterable by launchpad and quote |
| `token(address, { chain? })` | `GET /market/token/:address` | A base58 address defaults to `sol`, a 0x one to `base` |
| `candles(address, { chain?, res?, to?, limit? })` | `GET /market/token/:address/candles` | `res`: `1s` to `1d`; `to` in Unix seconds; `limit` 1 to 500 |
| `holders(address, { chain? })` | `GET /market/token/:address/holders` | The platform's own Solana coins only; others answer an empty list |
| `traders(address, { chain? })` | `GET /market/token/:address/traders` | Same |
| `search(q, { chain? })` | `GET /market/search` | 1 to 64 characters, one chain or `all` |
| `official()` | `GET /market/official` | The $AIWRLD widget |
| `overview()` | `GET /market/overview` | SOL's USD price and whether the Live board is live |

Chains use the app's ids (`AGENT_MARKET_CHAINS`): `sol`, `bsc`, `base`, `hyperevm`, `robinhood` and `arc` have data (`AGENT_MARKET_DATA_CHAINS`); the rest answer empty lists. Input is checked before any request. These routes answer errors as `{ error: { code, message } }`; the client raises them as `AiwrldApiError` with that `code` (`E_BAD`, `E_NOT_FOUND`, …) and `status`.
