/**
 * `@aiwrld/launch`: launching and trading on AIWRLD. Each part is a namespace here; import a part directly to load only what it
 * needs:
 *
 *   @aiwrld/launch/solana      launch and trade on Solana through the API, checked and signed by your wallet
 *   @aiwrld/launch/evm         direct on chain on the live EVM chains, contracts resolved at runtime
 *   @aiwrld/launch/multichain  one payment, a coin on each chain
 *   @aiwrld/launch/math        fees, the anti-sniper line, bonding curves. No network
 *   @aiwrld/launch/keystore    Node only: the encrypted keystore and config directory
 *
 * Reads live in `@aiwrld/data`.
 *
 * @module
 */
export * as evm from "./evm/index.js";
export * as solana from "./solana/index.js";
export * as multichain from "./multichain/index.js";
export * as math from "./math/index.js";

export { AiwrldSolana, createAiwrldSolana, type AiwrldSolanaOptions } from "./solana/client.js";
export { AiwrldEvm, createAiwrldEvm, type AiwrldEvmOptions } from "./evm/client.js";
export { resolveEvmDeployment, EVM_NETWORKS, type EvmDeployment, type EvmNetwork, type EvmContracts } from "./evm/networks.js";
export { AiwrldMultichain, createAiwrldMultichain } from "./multichain/index.js";
export { keypairSigner, type SolanaSigner } from "./solana/signer.js";
export * from "@aiwrld/data/errors";
