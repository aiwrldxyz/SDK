# Changelog

All notable changes to `@aiwrld/launch` are listed here. The format follows [Keep a Changelog](https://keepachangelog.com), and versions follow [Semantic Versioning](https://semver.org).

## 0.1.0

First release.

- `createAiwrldSolana`: launches on Pump.fun, Raydium LaunchLab and Meteora with every launch type, trades on a coin's own venue, and Jupiter swaps for any Solana token. The API builds each transaction; the SDK checks the fee payer, signs with your signer (a wallet adapter or `keypairSigner`) and sends, as one transaction or a Jito bundle.
- `AiwrldEvm`: launches, trades, claims and reads direct on Robinhood Chain, BNB Chain (PancakeSwap Infinity), HyperEVM, Base, Arc, Ethereum, Arbitrum One and Avalanche C-Chain (Uniswap v4). The platform's contracts are read at runtime from `GET /api/evm/config` and the factory; `EVM_NETWORKS` holds only public chain facts. `resolveEvmDeployment` and the `contracts` option take addresses of your own.
- ABIs for both DEX builds (`factoryAbi`, `routerAbi`, `feeVaultAbi`, `hookAbi`, `lockerAbi`, `tokenAbi`, `tokenDeployerAbi`), and the DEX quoters'.
- `createAiwrldMultichain`: one payment from a home chain, a separate coin on each chain, with the payment transaction checked before it's signed.
- Maths: fee splits per venue, the anti-sniper line, constant-product curve quotes and EVM pool prices.
- The keystore (Node): `~/.config/aiwrld` (or `%APPDATA%\aiwrld`), scrypt and AES-256-GCM, every decrypted key checked against its address.
