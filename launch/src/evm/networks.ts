/**
 * The live EVM chains as networks, and the platform's contracts on them, resolved at runtime.
 *
 * Nothing here hardcodes an AIWRLD contract address. `EVM_NETWORKS` holds only public facts about each chain: its id, a public RPC
 * and the DEX's own contracts (Uniswap v4's PoolManager and Quoter, PancakeSwap Infinity's Vault and Quoter). The platform's
 * factory, router, fee vault and hook come from the API's `GET /evm/config`, and the locker is read from the factory on chain.
 * Pass `contracts` to use addresses of your own choosing instead, with no API call.
 *
 * @module
 */
import { getAddress, isAddress, type Address, type PublicClient } from "viem";

import { ApiClient, EvmApi, AiwrldInputError, AiwrldUnsupportedError, type ApiOptions, type EvmConfigChain } from "@aiwrld/data/api";
import type { LiveEvmChainKey } from "@aiwrld/data/utils";

/** The live EVM chains. Whether each is switched on right now is the API's call. */
export type EvmChainKey = LiveEvmChainKey;
export type EvmDex = "v4" | "infinity";

/** Public facts about a chain: no platform addresses. */
export interface EvmNetwork {
  key: EvmChainKey;
  chainId: number;
  name: string;
  /** The gas coin. On Arc that is USDC with 18 decimals. */
  native: string;
  dex: EvmDex;
  /** A public RPC. Bring your own for anything serious. */
  rpcUrl: string;
  confirmations: number;
  /** The DEX's pool manager. */
  poolManager: Address;
  /** Where funds and claims live. On Uniswap v4 that is the pool manager; on Infinity the Vault. */
  settlement: Address;
  /** The DEX's quoter. */
  quoter: Address;
}

/** The platform's contracts on one chain. */
export interface EvmContracts {
  factory: Address;
  router: Address;
  feeVault: Address;
  hook: Address;
  locker: Address;
}

/** A chain and the platform's contracts on it: what `AiwrldEvm` works with. */
export interface EvmDeployment extends EvmNetwork, EvmContracts {
  /** Earliest block to read launches from. 0 unless you pass one. */
  startBlock: bigint;
  /** The contracts' rule set, as `GET /evm/config` reports it (1 or 2). */
  rules: number;
  /** Pot-run launch types the site offers on this chain. Empty for a direct launch. */
  potModes: string[];
}

const network = (n: EvmNetwork): EvmNetwork => n;
const V4 = (key: EvmChainKey, chainId: number, name: string, native: string, rpcUrl: string, confirmations: number, poolManager: Address, quoter: Address) =>
  network({ key, chainId, name, native, dex: "v4", rpcUrl, confirmations, poolManager, settlement: poolManager, quoter });

/** Public chain facts for every live EVM chain. */
export const EVM_NETWORKS: Record<EvmChainKey, EvmNetwork> = {
  robinhood: V4("robinhood", 4663, "Robinhood Chain", "ETH", "https://rpc.mainnet.chain.robinhood.com", 20, "0x8366a39CC670B4001A1121B8F6A443A643e40951", "0x8Dc178eFB8111BB0973Dd9d722ebeFF267c98F94"),
  bnb: network({
    key: "bnb",
    chainId: 56,
    name: "BNB Chain",
    native: "BNB",
    dex: "infinity",
    rpcUrl: "https://bsc-dataseed.bnbchain.org",
    confirmations: 5,
    poolManager: "0xa0FfB9c1CE1Fe56963B0321B32E7A0302114058b",
    settlement: "0x238a358808379702088667322f80aC48bAd5e6c4",
    quoter: "0xd0737C9762912dD34c3271197E362Aa736Df0926",
  }),
  hyperevm: V4("hyperevm", 999, "HyperEVM", "HYPE", "https://rpc.hyperliquid.xyz/evm", 2, "0x12D4Fd9C5DeDd00ab8a0bCe2CF0167bbf94b6B1F", "0x108Bfe38532C98f8Cd8D7Ab49c9dDAa3675a1c5e"),
  base: V4("base", 8453, "Base", "ETH", "https://mainnet.base.org", 5, "0x498581fF718922c3f8e6A244956aF099B2652b2b", "0x0d5e0F971ED27FBfF6c2837bf31316121532048D"),
  arc: V4("arc", 5042, "Arc", "USDC", "https://rpc.mainnet.arc.io", 2, "0x8366a39CC670B4001A1121B8F6A443A643e40951", "0x8Dc178eFB8111BB0973Dd9d722ebeFF267c98F94"),
  ethereum: V4("ethereum", 1, "Ethereum", "ETH", "https://ethereum-rpc.publicnode.com", 3, "0x000000000004444c5dc75cB358380D2e3dE08A90", "0x52F0E24D1c21C8A0cB1e5a5dD6198556BD9E1203"),
  arbitrum: V4("arbitrum", 42161, "Arbitrum One", "ETH", "https://arb1.arbitrum.io/rpc", 20, "0x360E68faCcca8cA495c1B759Fd9EEe466db9FB32", "0x3972C00f7ed4885e145823eb7C655375d275A1C5"),
  avalanche: V4("avalanche", 43114, "Avalanche C-Chain", "AVAX", "https://api.avax.network/ext/bc/C/rpc", 2, "0x06380C0e0912312B5150364B9DC4542BA0DbBc85", "0xbE40675BB704506a3c2Ccfb762DCFd1e979845C2"),
};

/** The ABI fragment `resolveEvmDeployment` needs to read the locker from the factory. */
const FACTORY_LOCKER_ABI = [{ type: "function", name: "locker", stateMutability: "view", inputs: [], outputs: [{ name: "", type: "address" }] }] as const;

export interface ResolveEvmOptions {
  /** Where `GET /evm/config` is read. An `ApiClient`, or options for one. Default: the public API. */
  api?: ApiClient | ApiOptions;
  /** Reads the locker from the factory when it isn't given. */
  publicClient?: PublicClient;
  /** Addresses (or any field) of your own. With all four of factory, router, feeVault and hook set, the API isn't asked. */
  contracts?: Partial<EvmContracts> & { startBlock?: bigint };
}

const addr = (label: string, v: unknown): Address => {
  if (typeof v !== "string" || !isAddress(v, { strict: false })) throw new AiwrldInputError(`${label} isn't an EVM address: ${String(v)}.`);
  return getAddress(v);
};

/**
 * The platform's contracts on `chain`, from `GET /evm/config` (read fresh, never cached), merged over the
 * chain's public network facts. A chain the API hasn't switched on throws an {@link AiwrldUnsupportedError}.
 *
 * ```ts
 * const d = await resolveEvmDeployment("base", { publicClient });
 * console.log(d.factory, d.locker);
 * ```
 */
export async function resolveEvmDeployment(chain: EvmChainKey, opts: ResolveEvmOptions = {}): Promise<EvmDeployment> {
  const net = Object.prototype.hasOwnProperty.call(EVM_NETWORKS, chain) ? EVM_NETWORKS[chain] : undefined;
  if (!net) throw new AiwrldInputError(`Unknown EVM chain ${String(chain)}.`);
  const own = opts.contracts ?? {};
  let fromApi: EvmConfigChain | undefined;
  if (!(own.factory && own.router && own.feeVault && own.hook)) {
    const api = opts.api instanceof ApiClient ? opts.api : new ApiClient(opts.api ?? {});
    const cfg = await new EvmApi(api).config();
    fromApi = cfg.chains.find((c) => c.id === chain || c.chainId === net.chainId);
    if (!fromApi) {
      throw new AiwrldUnsupportedError(
        `${net.name} isn't switched on in the API's EVM config right now${cfg.enabled ? "" : " (EVM launches are off)"}. Pass \`contracts\` to use addresses of your own.`,
      );
    }
    if (fromApi.chainId !== net.chainId) throw new AiwrldInputError(`The API's ${chain} config is for chain ${fromApi.chainId}, not ${net.chainId}.`);
  }
  const factory = addr("factory", own.factory ?? fromApi?.factory);
  let locker = own.locker;
  if (!locker) {
    if (!opts.publicClient) throw new AiwrldInputError("Pass a publicClient to read the locker from the factory, or give contracts.locker.");
    locker = await opts.publicClient.readContract({ address: factory, abi: FACTORY_LOCKER_ABI, functionName: "locker" });
  }
  const dex = (fromApi?.dex ?? net.dex) as EvmDex;
  return {
    ...net,
    dex,
    factory,
    router: addr("router", own.router ?? fromApi?.router),
    feeVault: addr("feeVault", own.feeVault ?? fromApi?.feeVault),
    hook: addr("hook", own.hook ?? fromApi?.hook),
    locker: addr("locker", locker),
    startBlock: own.startBlock ?? 0n,
    rules: fromApi?.rules ?? 1,
    potModes: fromApi?.potModes ?? [],
  };
}
