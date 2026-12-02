/**
 * The platform's official token, $AIWRLD: a Token-2022 coin on Solana, launched on Pump.fun and trading on PumpSwap.
 *
 * @module
 */

export const AIWRLD_TOKEN = {
  symbol: "AIWRLD",
  name: "AIWRLD",
  chain: "solana",
  mint: "EWmfdf4YPREJufPnxydUeYQMLiHW7NwX3EFd2xE5nSrP",
  decimals: 6,
  standard: "token-2022",
  launchedOn: "pump",
  tradesOn: "pumpswap",
} as const;

/** $AIWRLD's mint on Solana. */
export const AIWRLD_MINT = AIWRLD_TOKEN.mint;
