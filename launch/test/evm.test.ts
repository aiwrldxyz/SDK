import { describe, expect, it } from "vitest";
import { getAddress, type Address, type PublicClient } from "viem";

import { getChain } from "@aiwrld/data/utils";

import {
  abisFor,
  checkLaunchInput,
  createAiwrldEvm,
  EVM_CHAINS,
  EVM_COIN_SHARE_BPS,
  EVM_NETWORKS,
  resolveEvmDeployment,
  EVM_LAUNCH_TYPES,
  EVM_TAX_TIERS,
  firstBuyAllowance,
  infinityAbis,
  quoterAbiFor,
  AiwrldInputError,
  AiwrldUnsupportedError,
  v4Abis,
  type EvmChainKey,
} from "../src/evm/index.js";
import { fakeApi, reply } from "./helpers.js";

const ok = { name: "AIWRLD", symbol: "AIW" };
const A = "0x0000000000000000000000000000000000000001" as Address;
const B = "0x0000000000000000000000000000000000000002" as Address;

// Stand-in addresses: the SDK holds none of the platform's own, so the tests make some up.
const FACTORY = getAddress("0x00000000000000000000000000000000000000f1");
const ROUTER = getAddress("0x00000000000000000000000000000000000000f2");
const VAULT = getAddress("0x00000000000000000000000000000000000000f3");
const HOOK = getAddress("0x00000000000000000000000000000000000000f4");
const LOCKER = getAddress("0x00000000000000000000000000000000000000f5");

const evmConfig = (chains: object[]) => ({ enabled: true, allowed: true, session: false, limits: null, chains });
const baseRow = { id: "base", chainId: 8453, name: "Base", native: "ETH", dex: "v4", factory: FACTORY.toLowerCase(), router: ROUTER, feeVault: VAULT, hook: HOOK, rules: 2, potModes: ["holders"] };
/** A public client that only knows the factory's `locker()`. */
const lockerReader = () => {
  const reads: { address: string; functionName: string }[] = [];
  const client = { readContract: async (r: { address: string; functionName: string }) => (reads.push(r), LOCKER) } as unknown as PublicClient;
  return { client, reads };
};

describe("networks and runtime deployments", () => {
  it("covers every live EVM chain with public facts only", () => {
    expect(Object.keys(EVM_NETWORKS).sort()).toEqual(["arbitrum", "arc", "avalanche", "base", "bnb", "ethereum", "hyperevm", "robinhood"]);
    for (const n of Object.values(EVM_NETWORKS)) {
      for (const k of ["poolManager", "settlement", "quoter"] as const) expect(getAddress(n[k])).toBe(n[k]);
      expect(Object.keys(n)).not.toContain("factory");
      expect(EVM_CHAINS[n.key].id).toBe(n.chainId);
      expect(n.rpcUrl.startsWith("https://")).toBe(true);
      expect(getChain(n.key)?.chainId).toBe(n.chainId);
    }
  });

  it("knows the chains that differ", () => {
    const { bnb, base, arc } = EVM_NETWORKS;
    expect(bnb.dex).toBe("infinity");
    expect(bnb.settlement).not.toBe(bnb.poolManager);
    expect(base.settlement).toBe(base.poolManager);
    expect(arc.native).toBe("USDC");
    expect(EVM_CHAINS.arc.nativeCurrency.decimals).toBe(18);
  });

  it("reads the platform's contracts from GET /evm/config and the locker from the factory", async () => {
    const api = fakeApi({ "GET /evm/config": evmConfig([baseRow]) });
    const { client, reads } = lockerReader();
    const d = await resolveEvmDeployment("base", { api: { fetch: api.fetch, retry: false }, publicClient: client });
    expect(d).toMatchObject({ key: "base", chainId: 8453, dex: "v4", factory: FACTORY, router: ROUTER, feeVault: VAULT, hook: HOOK, locker: LOCKER, rules: 2, potModes: ["holders"], startBlock: 0n });
    expect(d.quoter).toBe(EVM_NETWORKS.base.quoter);
    expect(reads).toEqual([expect.objectContaining({ address: FACTORY, functionName: "locker" })]);
    expect(api.calls.map((c) => c.path)).toEqual(["/evm/config"]);
  });

  it("asks no API when every address is given", async () => {
    const api = fakeApi({});
    const d = await resolveEvmDeployment("bnb", { api: { fetch: api.fetch, retry: false }, contracts: { factory: FACTORY, router: ROUTER, feeVault: VAULT, hook: HOOK, locker: LOCKER, startBlock: 5n } });
    expect(api.calls).toHaveLength(0);
    expect(d).toMatchObject({ dex: "infinity", locker: LOCKER, startBlock: 5n });
  });

  it("refuses a chain the API hasn't switched on, and a row for the wrong chain id", async () => {
    const off = fakeApi({ "GET /evm/config": evmConfig([baseRow]) });
    await expect(resolveEvmDeployment("arc", { api: { fetch: off.fetch, retry: false } })).rejects.toBeInstanceOf(AiwrldUnsupportedError);
    const wrong = fakeApi({ "GET /evm/config": evmConfig([{ ...baseRow, chainId: 1 }]) });
    await expect(resolveEvmDeployment("base", { api: { fetch: wrong.fetch, retry: false } })).rejects.toBeInstanceOf(AiwrldInputError);
    const bad = fakeApi({ "GET /evm/config": evmConfig([{ ...baseRow, router: "0x12" }]) });
    await expect(resolveEvmDeployment("base", { api: { fetch: bad.fetch, retry: false }, contracts: { locker: LOCKER } })).rejects.toThrow(/router isn't an EVM address/);
  });

  it("resolves once per client, and tries again after a failure", async () => {
    let n = 0;
    const api = fakeApi({ "GET /evm/config": () => (++n === 1 ? reply(503, { error: "down" }) : evmConfig([baseRow])) });
    const evm = createAiwrldEvm({ chain: "base", api: { fetch: api.fetch, retry: false }, contracts: { locker: LOCKER } });
    await expect(evm.deployment()).rejects.toBeTruthy();
    const d = await evm.deployment();
    expect(await evm.deployment()).toBe(d);
    expect(n).toBe(2);
  });

  it("picks ABIs by build: the pool keys have different fields", () => {
    expect(abisFor("v4")).toBe(v4Abis);
    expect(abisFor("infinity")).toBe(infinityAbis);
    const keyOf = (abi: readonly { type: string; name?: string }[]) => JSON.stringify(abi.find((f) => f.name === "swap"));
    expect(keyOf(v4Abis.routerAbi)).toContain("tickSpacing");
    expect(keyOf(infinityAbis.routerAbi)).toContain("parameters");
    expect(JSON.stringify(quoterAbiFor("v4"))).toContain("tickSpacing");
    expect(JSON.stringify(quoterAbiFor("infinity"))).toContain("parameters");
  });

  it("refuses a chain it doesn't know, and says a coming-soon chain is coming soon", () => {
    expect(() => createAiwrldEvm({ chain: "polygon" as EvmChainKey })).toThrow(/Unknown EVM chain/);
    expect(() => createAiwrldEvm({ chain: "xlayer" as EvmChainKey })).toThrow(AiwrldUnsupportedError);
    expect(() => createAiwrldEvm({ chain: "xlayer" as EvmChainKey })).toThrow(/X Layer is coming soon\. /);
    expect(createAiwrldEvm({ chain: "bsc" as EvmChainKey }).network.key).toBe("bnb");
  });

  it("needs a wallet to write, not to read", async () => {
    await expect(createAiwrldEvm({ chain: "base", contracts: { factory: A, router: A, feeVault: A, hook: A, locker: A } }).claim(A)).rejects.toThrow(/walletClient/);
  });
});

describe("fee model", () => {
  it("has the five tiers, and 70% of each to the coin", () => {
    expect(EVM_TAX_TIERS).toEqual([125, 225, 325, 425, 575]);
    expect(EVM_TAX_TIERS.map((t) => (t * EVM_COIN_SHARE_BPS) / 10_000)).toEqual([87.5, 157.5, 227.5, 297.5, 402.5]);
  });

  it("keeps the on-chain order of launch types", () => {
    expect(EVM_LAUNCH_TYPES).toEqual(["creator", "team", "marketing", "holders", "buyback", "pot"]);
  });
});

describe("first buy cap", () => {
  const M = 10n ** 24n;
  it("is 5% of supply by default", () => expect(firstBuyAllowance()).toBe(50n * M));
  it("drops to a max wallet", () => expect(firstBuyAllowance(100)).toBe(10n * M));
  it("drops to a max buy", () => expect(firstBuyAllowance(100, 50)).toBe(5n * M));
  it("isn't raised by a limit above 5%", () => expect(firstBuyAllowance(500, 500)).toBe(50n * M));
});

describe("launch input", () => {
  it.each([
    ["no name", { name: "", symbol: "A" }, /name/],
    ["a name over 64 bytes, in bytes", { name: "é".repeat(33), symbol: "A" }, /name/],
    ["a long symbol", { name: "A", symbol: "x".repeat(33) }, /symbol/],
    ["a long logo", { ...ok, logo: "x".repeat(513) }, /logo/],
    ["a long description", { ...ok, description: "x".repeat(1025) }, /description/],
    ["a long social", { ...ok, socials: { twitter: "x".repeat(257) } }, /twitter/],
    ["another tax", { ...ok, taxBps: 300 as never }, /taxBps/],
    ["the Pot type", { ...ok, launchType: "pot" as never }, /Pot/],
    ["a type that doesn't exist", { ...ok, launchType: "jackpot" as never }, /Unknown/],
    ["a team of one", { ...ok, launchType: "team" as const, team: [{ wallet: A, bps: 10_000 }] }, /team/i],
    ["a team of eleven", { ...ok, launchType: "team" as const, team: Array.from({ length: 11 }, () => ({ wallet: A, bps: 909 })) }, /team/i],
    ["a repeated wallet", { ...ok, launchType: "team" as const, team: [{ wallet: A, bps: 5_000 }, { wallet: A, bps: 5_000 }] }, /once/],
    ["shares that don't add up", { ...ok, launchType: "team" as const, team: [{ wallet: A, bps: 5_000 }, { wallet: B, bps: 4_000 }] }, /10,000/],
    ["a team on another type", { ...ok, team: [{ wallet: A, bps: 10_000 }] }, /team/i],
    ["a max wallet below 0.5%", { ...ok, maxWalletBps: 49, limitsWindow: 60 }, /maxWalletBps/],
    ["a max buy above 5%", { ...ok, maxBuyBps: 501, limitsWindow: 60 }, /maxBuyBps/],
    ["a limit with no window", { ...ok, maxWalletBps: 100 }, /limitsWindow/],
    ["a window past an hour", { ...ok, maxWalletBps: 100, limitsWindow: 3_601 }, /limitsWindow/],
    ["a window with no limit", { ...ok, limitsWindow: 60 }, /limitsWindow/],
    ["a lock past 90 days", { ...ok, firstBuyLock: 90 * 86_400 + 1 }, /firstBuyLock/],
    ["silly slippage", { ...ok, slippageBps: 10_001 }, /slippage/],
    ["a negative first buy", { ...ok, firstBuy: -1n }, /firstBuy/],
  ])("refuses %s", (_name, input, match) => {
    expect(() => checkLaunchInput(input)).toThrow(AiwrldInputError);
    expect(() => checkLaunchInput(input)).toThrow(match);
  });

  it("takes the limits at their edges", () => {
    expect(() => checkLaunchInput({ ...ok, maxWalletBps: 50, maxBuyBps: 500, limitsWindow: 3_600, firstBuyLock: 90 * 86_400 })).not.toThrow();
    expect(() => checkLaunchInput({ ...ok, launchType: "team", team: [{ wallet: A, bps: 1 }, { wallet: B, bps: 9_999 }] })).not.toThrow();
  });
});
