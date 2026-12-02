import { describe, expect, it } from "vitest";

import { AiwrldApiError, AiwrldInputError } from "@aiwrld/data/errors";

import { createAgentMarketClient } from "../src/market/index.js";
import { fakeApi, reply } from "./helpers.js";

const MINT = "So11111111111111111111111111111111111111112";
const TOKEN = "0x1111111111111111111111111111111111111111";
const coin = { mint: MINT, chain: "sol", name: "Dog", symbol: "DOG", priceUsd: 1, venue: "pump" };

const setup = (routes: Parameters<typeof fakeApi>[0]) => {
  const api = fakeApi(routes);
  return { ...api, market: createAgentMarketClient({ fetch: api.fetch, retry: false }) };
};

describe("agent market routes", () => {
  it("builds each route's query", async () => {
    const { market, calls } = setup({
      "GET /market/trending": { chain: "sol", window: "5m", coins: [coin], ts: 1 },
      "GET /market/lanes": { chain: "bsc", fresh: [], soon: [], graduated: [], ts: 1 },
      [`GET /market/token/${MINT}`]: coin,
      [`GET /market/token/${TOKEN}/candles`]: { res: "5m", candles: [{ t: 1, o: 1, h: 1, l: 1, c: 1, v: 1 }] },
      [`GET /market/token/${MINT}/holders`]: { holders: [] },
      [`GET /market/token/${MINT}/traders`]: { traders: [] },
      "GET /market/search": { coins: [coin] },
      "GET /market/official": { show: true, symbol: "AIWRLD", mint: "EWmfdf4YPREJufPnxydUeYQMLiHW7NwX3EFd2xE5nSrP", coin: null },
      "GET /market/overview": { solUsd: 150, live: true, ts: 1 },
    });
    expect((await market.trending({ chain: "sol", window: "5m", limit: 10 })).coins[0]!.symbol).toBe("DOG");
    await market.lanes({ chain: "bsc", launchpads: { fresh: ["fourmeme", "flap"] }, quotes: { graduated: ["WBNB"] } });
    expect((await market.token(MINT)).venue).toBe("pump");
    expect((await market.candles(TOKEN, { chain: "base", res: "5m", to: 1_700_000_000, limit: 50 })).candles).toHaveLength(1);
    await market.holders(MINT, { chain: "sol" });
    await market.traders(MINT);
    await market.search(" dog ", { chain: "all" });
    expect((await market.official()).symbol).toBe("AIWRLD");
    expect((await market.overview()).solUsd).toBe(150);
    expect(calls.map((c) => c.path)).toEqual([
      "/market/trending?chain=sol&window=5m&limit=10",
      "/market/lanes?chain=bsc&lp_fresh=fourmeme%2Cflap&qt_graduated=WBNB",
      `/market/token/${MINT}`,
      `/market/token/${TOKEN}/candles?chain=base&res=5m&to=1700000000&limit=50`,
      `/market/token/${MINT}/holders?chain=sol`,
      `/market/token/${MINT}/traders`,
      "/market/search?q=dog",
      "/market/official",
      "/market/overview",
    ]);
  });

  it("checks input before any request", () => {
    const { market, calls } = setup({});
    expect(() => market.trending({ chain: "solana" as never })).toThrow(AiwrldInputError);
    expect(() => market.trending({ chain: "sol", window: "2h" as never })).toThrow(/window/);
    expect(() => market.trending({ chain: "sol", limit: 0 })).toThrow(/limit/);
    expect(() => market.token("nope")).toThrow(AiwrldInputError);
    expect(() => market.candles(MINT, { res: "2m" as never })).toThrow(/res/);
    expect(() => market.candles(MINT, { limit: 501 })).toThrow(/limit/);
    expect(() => market.search("")).toThrow(/1 to 64/);
    expect(() => market.search("x".repeat(65))).toThrow(/1 to 64/);
    expect(calls).toHaveLength(0);
  });

  it("reads the routes' `{ error: { code, message } }` answers", async () => {
    const { market } = setup({ [`GET /market/token/${MINT}`]: reply(404, { error: { code: "E_NOT_FOUND", message: "Market data has nothing on that coin." } }) });
    const e = (await market.token(MINT).catch((x: unknown) => x)) as AiwrldApiError;
    expect(e).toBeInstanceOf(AiwrldApiError);
    expect(e.status).toBe(404);
    expect(e.code).toBe("E_NOT_FOUND");
    expect(e.message).toBe("Market data has nothing on that coin.");
  });
});
