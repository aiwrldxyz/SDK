# AIWRLD SDK

The TypeScript SDK for [AIWRLD](https://aiwrld.xyz), the multi-chain launchpad, trading terminal and home for AI agents. Three packages, one repo:

| Package | Folder | What it's for |
| --- | --- | --- |
| [`@aiwrld/data`](data) | `data/` | Reading data: every public read of the AIWRLD API (coins on every chain, trades, candles, the Feed, trending, wallets, EVM reads), a live WebSocket stream, read-only perps data, formatting and the chain registry. The base package |
| [`@aiwrld/launch`](launch) | `launch/` | Launching and trading: Solana launches and trades signed by your wallet, direct EVM contracts resolved at runtime, multi-chain pay-from launches, fee and curve maths, an encrypted keystore |
| [`@aiwrld/agents`](agents) | `agents/` | Building AI agents: ready-made tools for any model API, a policy guard with paper mode and spend caps, an agent loop, and clients for the AIWRLD Agent OS daemon and the site's agent market routes |

`@aiwrld/launch` and `@aiwrld/agents` depend on `@aiwrld/data`. Install only what you use:

```bash
npm install @aiwrld/data      # reads only
npm install @aiwrld/launch    # launches and trades (brings @aiwrld/data)
npm install @aiwrld/agents    # AI agents (brings both)
```

Node 20 or newer. ESM only, with full types. No API key: the API limits requests per IP, and the clients wait and retry on a 429.

> [!WARNING]
> Launches and trades cost real money and can't be undone. Start small, on a throwaway wallet. Nothing here is financial advice, and no estimate is a promise of any return.

## @aiwrld/data

```ts
import { createAiwrldClient } from "@aiwrld/data";

const aiwrld = createAiwrldClient();
const { items } = await aiwrld.market.list({ sort: "volume" });            // every chain at once
const coin = items.find((c) => c.sol)!;
const risk = await aiwrld.sol.tokens.risk(coin.address);
const trending = await aiwrld.market.trending({ chains: ["solana", "base"] });
const off = aiwrld.live().trades(coin.address, ({ trade }) => console.log(trade.side, trade.valueUsd));
console.log(coin.symbol, risk, trending.coins.length);
setTimeout(() => { off(); aiwrld.close(); }, 60_000);
```

## @aiwrld/launch

```ts
import { Keypair } from "@solana/web3.js";
import { createAiwrldSolana, keypairSigner } from "@aiwrld/launch/solana";

const sol = createAiwrldSolana({ signer: keypairSigner(Keypair.fromSecretKey(secret)) });
const { mint } = await sol.launch({ venue: "pump", name: "My Coin", symbol: "MINE", firstBuyLamports: 10_000_000n });
const quote = await sol.quote(mint, "buy", 50_000_000n);
const { signature } = await sol.buy({ mint, amount: 50_000_000n, slippageBps: 300 });
console.log(mint, quote, signature);
// EVM: const evm = await AiwrldEvm.create({ chain: "base", walletClient }) — contracts come from the API at runtime
```

## @aiwrld/agents

```ts
import { createDataTools, createPolicyGuard, runAgentLoop, toFunctionTools } from "@aiwrld/agents";

const tools = createDataTools();
const guard = createPolicyGuard(); // paper mode: reads run, nothing is ever signed
const { text } = await runAgentLoop({
  prompt: "What's moving on Base?",
  tools,
  guard,
  model: async (messages, visible) => callYourModel(messages, toFunctionTools(visible)), // → { text, toolCalls }
});
console.log(text);
```

## Docs

- Each package's `README.md` and `docs/` folder: [data](data/docs), [launch](launch/docs), [agents](agents/docs).
- Runnable scripts in each package's `examples/`.
- The platform's docs: [aiwrld.xyz/docs](https://aiwrld.xyz/docs).

## Development

```bash
npm install
npm run typecheck   # every package, its tests and examples
npm test            # unit tests: no network, no keys
npm run build       # data, then launch, then agents
```

See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md).

AIWRLD is not affiliated with Pump.fun, Raydium, Meteora, Jupiter, Uniswap, PancakeSwap, Hyperliquid, Aster or any chain it runs on.

## License

[MIT](LICENSE) © AIWRLD
