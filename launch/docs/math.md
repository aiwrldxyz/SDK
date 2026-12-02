# Maths

```ts
import { sniperFeeBps, splitEvmFee, quoteCurveBuy } from "@aiwrld/launch/math";
```

Pure functions, with no network. They follow the public docs and the contracts. The chain's state at the moment you trade, and the server's figures, have the last word.

## Fees and the anti-sniper line

| Function | What it gives |
| --- | --- |
| `sniperFeePips(tierBps, seconds)` | The rate in pips (1/1,000,000), exactly as the EVM hook computes it |
| `sniperFeeBps(tierBps, seconds)` | The same in bps. `sniperFeeBps(125, 14)` is 716.67 (7.17%) |
| `sniperSchedule(tierBps)` | One row per second, 0 to 15 |
| `sniperSecondsLeft(launchTimeSec, nowSec?)` | Time left in the window |
| `hasSniperWindow(venue)` | `true` on Meteora and EVM; Pump.fun and Raydium LaunchLab have no window |
| `splitEvmFee(amount, tierBps, chargedBps?)` | The coin gets 70% of the tier, and the platform gets the rest, including any surplus above the tier |
| `splitTierFee(amount, tier, chargedBps?)` | A Raydium or Meteora tier's split, with the venue's cut first |
| `splitPumpCreatorFee(fee)` | 70% to the coin's escrow, 30% to the platform |
| `coinRateBps(venue, tierBps)`, `feeTable()` | What a coin earns of each trade, per venue and tier |
| `minOut(amount, slippageBps)`, `maxIn(amount, slippageBps)` | Slippage bounds |

The line: `rate = 90% − (90% − tier) × floor(seconds) / 15`, then the tier from 15 seconds on.

## Bonding curves

A constant-product curve with virtual reserves: the model Pump.fun and Raydium LaunchLab curves follow. Meteora's curve is piecewise concentrated liquidity, so use the API's quote there.

| Function | What it gives |
| --- | --- |
| `initCurve({ supply, totalSell, raise, locked?, migrateFee? })` | Virtual reserves for a curve that sells `totalSell` for `raise` |
| `quoteCurveBuy(state, quoteIn, feeBps)` | Tokens out, fee, price after, price impact and the new state. Caps at what's left |
| `quoteCurveSell(state, tokensIn, feeBps)` | Quote out after the fee |
| `quoteCurveBuyExactOut(state, tokensOut, feeBps)` | What exactly `tokensOut` costs |
| `quoteToGraduate(state, feeBps)` | What it takes to sell out the curve |
| `curvePrice`, `curvePriceUnits`, `curveProgress`, `curveMarketCap` | Spot figures |
| `priceFromSqrtPriceX96(sqrt)`, `evmMarketCap(sqrt)` | An EVM pool's price. The quote is currency0 |
