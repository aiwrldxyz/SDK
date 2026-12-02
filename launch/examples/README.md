# Examples

Each file runs with `npx tsx examples/<file>.ts` from this folder, after `npm install` and `npm run build` at the repo root. Anything that writes needs a key in the environment and spends real money on mainnet: start with a small amount and a throwaway wallet.

| File | What it shows | Needs |
| --- | --- | --- |
| [read-only.ts](read-only.ts) | An EVM chain's factory config, and the Solana board | nothing |
| [fees-math.ts](fees-math.ts) | The anti-sniper line, fee table and a curve preview, offline | nothing |
| [solana-launch.ts](solana-launch.ts) | A Pump.fun launch | `SOLANA_KEY` |
| [solana-mix.ts](solana-mix.ts) | A Mix on Meteora: buy back and burn plus holders | `SOLANA_KEY` |
| [solana-trade.ts](solana-trade.ts) | Buy a launchpad coin | `SOLANA_KEY`, `MINT` |
| [jupiter-swap.ts](jupiter-swap.ts) | Buy and sell any Solana token through Jupiter, and auto-routing | `SOLANA_KEY` |
| [evm-launch.ts](evm-launch.ts) | A direct launch on Base | `PRIVATE_KEY` |
| [evm-trade.ts](evm-trade.ts) | Buy, sell and claim on any EVM chain | `PRIVATE_KEY` |
| [multichain.ts](multichain.ts) | One payment, a coin on each chain | `SOLANA_KEY` |
