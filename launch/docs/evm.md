# EVM

```ts
import { createAiwrldEvm, EVM_CHAINS } from "@aiwrld/launch/evm";

const aiwrld = createAiwrldEvm({ chain: "base", walletClient, rpcUrl });
```

Launches, trades and claims go straight to the chain through viem. It works in a browser as well. Reads need only `chain`; writes need a `walletClient` with an account. Before any write, the SDK checks that the RPC is on the right chain.

## Where the contract addresses come from

The SDK holds no platform contract address. On first use, a client reads the platform's factory, router, fee vault and hook for its chain from the API (`GET /api/evm/config`) and the locker from the factory, then keeps them:

```ts
const evm = await AiwrldEvm.create({ chain: "base" }); // resolves now, so a switched-off chain fails here
const d = await evm.deployment();                      // { factory, router, feeVault, hook, locker, rules, potModes, … }
```

A chain the API hasn't switched on throws `AiwrldUnsupportedError`. To skip the API, pass the addresses yourself (`contracts: { factory, router, feeVault, hook, locker }`), or a whole `deployment` from `resolveEvmDeployment(chain, opts)`. `EVM_NETWORKS` holds the public facts for each chain: id, a public RPC, and the DEX's own pool manager, settlement and quoter.

| Chain | Key | Id | Gas | DEX | Worth knowing |
| --- | --- | --- | --- | --- | --- |
| Robinhood Chain | `robinhood` | 4663 | ETH | Uniswap v4 | Transactions also pay for L1 data |
| BNB Chain | `bnb` | 56 | BNB | PancakeSwap Infinity | Different pool key, and settlement on a separate Vault |
| HyperEVM | `hyperevm` | 999 | HYPE | Uniswap v4 | |
| Base | `base` | 8453 | ETH | Uniswap v4 | |
| Arc | `arc` | 5042 | USDC | Uniswap v4 | Native USDC has 18 decimals |
| Ethereum | `ethereum` | 1 | ETH | Uniswap v4 | |
| Arbitrum One | `arbitrum` | 42161 | ETH | Uniswap v4 | |
| Avalanche C-Chain | `avalanche` | 43114 | AVAX | Uniswap v4 | |

Which of these are switched on right now is the API's call. X Layer (`xlayer`) is coming soon: `createAiwrldEvm` refuses it with an `AiwrldUnsupportedError` that says so. Aliases such as `bsc` work for the live chains.

## Reads

`getConfig()`, `getQuoteConfig(quote)`, `getCoin(token)` (terms, curve position and current fee), `getBalances(token)`, `claimable(token, wallet)`, `getTeam(token)`, `getPoolKey(token)` and `getLaunches({ fromBlock, toBlock })`. `getLaunches` starts at `contracts.startBlock` when you set one.

## Quotes

`quoteBuy`, `quoteBuyExactOut`, `quoteSell` and `quoteSellExactOut` call the DEX's own quoter. That runs the hook, so the answer includes the tax and any sniper fee. `quoteFirstBuy` previews a launch's first buy.

## Launch

```ts
const prepared = await aiwrld.prepareLaunch({ name: "My Coin", symbol: "MINE", taxBps: 125, firstBuy: parseEther("0.001") });
console.log(prepared.predictedToken, prepared.expectedTokens);
const { token } = await aiwrld.launch(prepared);
```

| Option | Default | Rule |
| --- | --- | --- |
| `taxBps` | `125` | 125, 225, 325, 425 or 575. Locked at launch |
| `launchType` | `creator` | `creator`, `team`, `marketing`, `holders` or `buyback`. Locked |
| `team` | | `team` only: 2 to 10 wallets whose shares sum to 10,000. Fixed for good |
| `quote` | native | An ERC-20 the factory lists. The SDK sends the approval it needs |
| `target` | the factory's | Graduation target in raw quote units |
| `firstBuy` | `0` | Pays the tier, not the sniper fee. Stops at 5% of supply; anything over comes back |
| `maxWalletBps`, `maxBuyBps` | off | 50 to 500 and 10 to 500, for `limitsWindow` seconds, up to an hour |
| `firstBuyLock` | off | Seconds, up to 90 days |
| `creator` | the sender | Who a Creator coin pays |

`checkLaunchInput(input)` runs the contract's rules offline. A prepared launch names the factory's `configVersion`, and reverts with `StaleConfig` if a setting changed since.

**Pot is refused** on a direct launch. It follows a fee plan that only the site can store, so a coin launched directly would keep its fees in the vault with no way out. Wallet, Diamond Hands, Feed a Coin, Auto Liquidity, Mix and Social need that same stored plan, so on EVM they're available only through the site and [multi-chain](multichain.md).

## Trade and claim

```ts
await aiwrld.buy({ token, amountIn: parseEther("0.01"), slippageBps: 300, maxFeeBps: 1_000 });
await aiwrld.sell({ token, amountIn });
await aiwrld.claim(token);              // Creator and Team coins
await aiwrld.claimTo(token, amount, to);
await aiwrld.offerCreator(token, to);   // the new creator then calls acceptCreator(token)
```

## ABIs and addresses

ABIs for both builds are exported as `v4Abis`, `infinityAbis` and `abisFor(dex)` (`factoryAbi`, `routerAbi`, `feeVaultAbi`, `hookAbi`, `lockerAbi`, `tokenAbi`, `tokenDeployerAbi`), and `quoterAbiFor(dex)` gives the quoter's. Addresses: see above.

## Through the API

To read a chain's indexed board, candles, trades and holders, use `createAiwrldClient().evm.chain(key)` from `@aiwrld/data`.
