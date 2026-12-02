# @aiwrld/launch

Launch and trade on [AIWRLD](https://aiwrld.xyz): Solana launches and trades built by the API and signed by your wallet, direct EVM contracts on every live chain, one-payment multi-chain launches, offline fee and curve maths, and an encrypted keystore for scripts and agents.

```bash
npm install @aiwrld/launch
```

Node 20 or newer, or a modern browser (except the keystore, which is Node only). ESM only, with full types. Depends on [`@aiwrld/data`](../data), `viem`, `@solana/web3.js` and `@noble/curves`.

> [!WARNING]
> Launches and trades cost real money and can't be undone. Start small, on a throwaway wallet. Nothing in this SDK is financial advice, and no estimate it gives is a promise of any return.

## Quick start

```ts
import { createAiwrldSolana, keypairSigner } from "@aiwrld/launch/solana";

const sol = createAiwrldSolana({ signer: keypairSigner(keypair) }); // or a wallet adapter, as it is

const { mint } = await sol.launch({ venue: "pump", name: "My Coin", symbol: "MINE", firstBuyLamports: 10_000_000n });
await sol.buy({ mint, amount: 10_000_000n, slippageBps: 300 });       // a launchpad coin, on its own venue
await sol.swap({ mint: anyMint, side: "buy", amount: 1_000_000n });    // any Solana token: picks the route
```

```ts
import { createWalletClient, http, parseEther } from "viem";
import { AiwrldEvm, EVM_CHAINS } from "@aiwrld/launch/evm";

const walletClient = createWalletClient({ account, chain: EVM_CHAINS.base, transport: http(rpcUrl) });
const evm = await AiwrldEvm.create({ chain: "base", walletClient, rpcUrl }); // contracts read from the API

const { token } = await evm.launch({ name: "My Coin", symbol: "MINE", taxBps: 125, firstBuy: parseEther("0.001") });
await evm.buy({ token, amountIn: parseEther("0.01") });
```

**Your key never leaves your process.** On Solana the API builds each transaction (a launch has to be built there: the coin's escrow comes from a key the server holds), and the SDK refuses one your wallet doesn't pay for before signing it. On EVM everything goes straight to the chain through viem.

**No platform contract address is written into the SDK.** `AiwrldEvm` reads the factory, router, fee vault and hook for its chain from `GET /api/evm/config` on first use, and the locker from the factory. Pass `contracts` (or a `deployment` from `resolveEvmDeployment`) to use addresses of your own choosing.

## API overview

| Import | What it does | Docs |
| --- | --- | --- |
| `@aiwrld/launch` | Every part below as a namespace, plus the main clients flat | |
| `@aiwrld/launch/solana` | Launch and trade on Pump.fun, Raydium LaunchLab and Meteora; Jupiter swaps for any token | [docs/solana.md](docs/solana.md) |
| `@aiwrld/launch/evm` | Launch, trade, claim and read, direct on Robinhood Chain, BNB Chain, HyperEVM, Base, Arc, Ethereum, Arbitrum and Avalanche | [docs/evm.md](docs/evm.md) |
| `@aiwrld/launch/multichain` | One payment from a home chain, a separate coin on each chain | [docs/multichain.md](docs/multichain.md) |
| `@aiwrld/launch/math` | Fees, the anti-sniper line, bonding curves. No network | [docs/math.md](docs/math.md) |
| `@aiwrld/launch/keystore` | Node only: the config directory and AES-256-GCM / scrypt keystore | [docs/keystore.md](docs/keystore.md) |

| Venue | `venue` | Tiers |
| --- | --- | --- |
| Pump.fun | `pump` | Pump sets the fee. 70% of the creator part goes to the coin, 30% to the platform |
| Raydium LaunchLab | `raydium` | `RAYDIUM_TIERS`. The coin gets 0.5% on each tier |
| Meteora | `meteora` | `METEORA_TIERS`. Meteora keeps 20%, and the rest splits 70/30 |

A coin's first 15 seconds on Meteora and every EVM chain cost up to 90%, falling each second to the tier. `buy` and `sell` refuse a trade charged above `maxFeeBps` (default 1,000) with an `AiwrldFeeTooHighError`. `sniperSchedule(tierBps)` shows the whole line.

More in [`examples/`](examples) and at [aiwrld.xyz/docs](https://aiwrld.xyz/docs).

## License

MIT © AIWRLD
