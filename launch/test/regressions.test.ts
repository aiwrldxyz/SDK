import { Keypair } from "@solana/web3.js";
import { describe, expect, it } from "vitest";

import { AiwrldApiError } from "@aiwrld/data/api";
import { LIVE_EVM_CHAIN_KEYS } from "@aiwrld/data/utils";
import { EVM_CHAINS } from "../src/evm/chains.js";
import { EVM_NETWORKS } from "../src/evm/networks.js";
import { MULTICHAIN_CHAINS } from "../src/multichain/index.js";
import { createAiwrldSolana, keypairSigner } from "../src/solana/index.js";
import { fakeApi, reply } from "./helpers.js";

const MINT = "So11111111111111111111111111111111111111112";

describe("chain lists", () => {
  it("follow the registry", () => {
    expect(Object.keys(EVM_NETWORKS)).toEqual(LIVE_EVM_CHAIN_KEYS);
    expect(Object.keys(EVM_CHAINS)).toEqual(LIVE_EVM_CHAIN_KEYS);
    expect(MULTICHAIN_CHAINS).toEqual(["solana", ...LIVE_EVM_CHAIN_KEYS]);
  });
});

describe("Solana client fixes", () => {
  const setup = (routes: Parameters<typeof fakeApi>[0]) => {
    const api = fakeApi(routes);
    return { ...api, sol: createAiwrldSolana({ signer: keypairSigner(Keypair.generate()), fetch: api.fetch, pollMs: 1, confirmTimeoutMs: 5_000, bundleTimeoutMs: 5_000, retry: false, cache: true }) };
  };

  it("stops waiting on a signature the API refuses", async () => {
    const { sol, calls } = setup({ "GET /sol/tx/BAD": reply(400, { error: "bad_signature" }) });
    await expect(sol.confirm("BAD")).rejects.toBeInstanceOf(AiwrldApiError);
    expect(calls).toHaveLength(1);
  });

  it("doesn't resend a bundle to a server without bundles", async () => {
    const { sol, calls } = setup({ "POST /sol/send-bundle": reply(503, { error: "not_configured" }) });
    await expect((sol as unknown as { sendBundle(x: string[]): Promise<string[]> }).sendBundle(["x"])).rejects.toMatchObject({ code: "not_configured" });
    expect(calls).toHaveLength(1);
  });

  it("never serves a price or a status from the cache", async () => {
    let n = 0;
    const { sol } = setup({ [`GET /sol/tokens/${MINT}/price`]: () => ({ priceSol: ++n }) });
    expect((await sol.getPrice(MINT)).priceSol).toBe(1);
    expect((await sol.getPrice(MINT)).priceSol).toBe(2);
  });
});
