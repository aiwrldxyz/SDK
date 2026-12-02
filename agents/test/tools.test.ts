import { describe, expect, it } from "vitest";

import { createAiwrldClient } from "@aiwrld/data";
import type { AiwrldEvm, AiwrldSolana } from "@aiwrld/launch";

import type { AgentOsClient } from "../src/daemon/client.js";
import { AgentMarketClient } from "../src/market/client.js";
import {
  createDaemonTools,
  createDataTools,
  createLaunchTools,
  createMarketTools,
  lintSchema,
  toFunctionTools,
  toResponsesTools,
  toToolUseFormat,
  toVercelAiTools,
  validateInput,
  type AnyAgentTool,
  type ObjectSchema,
} from "../src/tools/index.js";
import { fakeApi } from "./helpers.js";

const MINT = "So11111111111111111111111111111111111111112";

/** Stand-ins: the tool lists are built from them, and no handler runs here except where a test says so. */
const fakeSolana = {} as AiwrldSolana;
const fakeEvm = { network: { native: "ETH" } } as unknown as AiwrldEvm;
const fakeOs = {} as AgentOsClient;

const everyTool = (): AnyAgentTool[] => [
  ...createDataTools(),
  ...createLaunchTools({ solana: fakeSolana, evm: { base: fakeEvm } }),
  ...createMarketTools(new AgentMarketClient()),
  ...createDaemonTools(fakeOs),
];

describe("tool definitions", () => {
  it("have unique, provider-safe names, descriptions and a kind", () => {
    const tools = everyTool();
    expect(tools.length).toBeGreaterThanOrEqual(30);
    expect(new Set(tools.map((t) => t.name)).size).toBe(tools.length);
    for (const t of tools) {
      expect(t.name).toMatch(/^[a-z0-9_]{1,64}$/);
      expect(t.description.length).toBeGreaterThan(20);
      expect(["read", "paper", "sign"]).toContain(t.kind);
      if (t.kind === "sign") expect(typeof t.spend).toBe("function");
    }
  });

  it("have schemas every provider takes: object at the top, every field described, known keywords only", () => {
    for (const t of everyTool()) {
      expect(t.inputSchema.type).toBe("object");
      expect(lintSchema(t.inputSchema), t.name).toEqual([]);
      // a schema must survive JSON, as every provider sends it
      expect(JSON.parse(JSON.stringify(t.inputSchema))).toEqual(t.inputSchema);
    }
  });

  it("accept an empty input wherever nothing is required", () => {
    for (const t of everyTool()) if (!t.inputSchema.required?.length) expect(validateInput(t.inputSchema, {}), t.name).toEqual([]);
  });

  it("leave a client's tools out when it isn't given", () => {
    expect(createLaunchTools({})).toEqual([]);
    expect(createLaunchTools({ solana: fakeSolana }).every((t) => t.name.startsWith("aiwrld_solana_"))).toBe(true);
    const evmOnly = createLaunchTools({ evm: { base: fakeEvm, bnb: undefined } });
    expect(evmOnly.map((t) => t.name)).toEqual(["aiwrld_evm_quote", "aiwrld_evm_buy", "aiwrld_evm_sell"]);
    expect(evmOnly[1]!.inputSchema.properties.chain!.enum).toEqual(["base"]);
  });

  it("mark trades and launches as signing, with what they spend", () => {
    const byName = Object.fromEntries(createLaunchTools({ solana: fakeSolana, evm: { base: fakeEvm } }).map((t) => [t.name, t]));
    expect(byName.aiwrld_solana_buy!.kind).toBe("sign");
    expect(byName.aiwrld_solana_buy!.spend!({ amountSol: 0.5 })).toEqual({ amount: 0.5, unit: "SOL" });
    expect(byName.aiwrld_solana_launch!.spend!({})).toEqual({ amount: 0, unit: "SOL" });
    expect(byName.aiwrld_evm_buy!.spend!({ chain: "base", amount: "0.02" })).toEqual({ amount: 0.02, unit: "ETH" });
    expect(byName.aiwrld_solana_quote!.kind).toBe("read");
    expect(createDaemonTools(fakeOs).filter((t) => t.kind === "paper").map((t) => t.name)).toEqual(["aiwrld_os_paper_buy", "aiwrld_os_paper_sell"]);
  });
});

describe("input validation", () => {
  const schema: ObjectSchema = {
    type: "object",
    additionalProperties: false,
    required: ["mint", "amountSol"],
    properties: {
      mint: { type: "string", description: "m", pattern: "^[1-9A-HJ-NP-Za-km-z]{32,44}$" },
      amountSol: { type: "number", description: "a", exclusiveMinimum: 0, maximum: 10 },
      side: { type: "string", description: "s", enum: ["buy", "sell"] },
      n: { type: "integer", description: "n", minimum: 1 },
      tags: { type: "array", description: "t", items: { type: "string", description: "x", maxLength: 3 }, maxItems: 2 },
      flag: { type: "boolean", description: "f" },
    },
  };

  it("passes a good input", () => {
    expect(validateInput(schema, { mint: MINT, amountSol: 1, side: "buy", n: 2, tags: ["a"], flag: true })).toEqual([]);
  });

  it("names every problem", () => {
    const issues = validateInput(schema, { mint: "0x12", amountSol: 0, side: "hold", n: 1.5, tags: ["long", "b", "c"], flag: "yes", extra: 1 });
    const paths = issues.map((i) => i.path).sort();
    expect(paths).toEqual(["amountSol", "extra", "flag", "mint", "n", "side", "tags", "tags[0]"]);
    expect(validateInput(schema, {}).map((i) => i.message)).toEqual(["mint is required.", "amountSol is required."]);
    expect(validateInput(schema, null)[0]!.message).toBe("input must be an object.");
    expect(validateInput(schema, { mint: MINT, amountSol: Number.NaN })[0]!.message).toBe("amountSol must be a number.");
  });

  it("lints a schema that would trip a provider", () => {
    expect(lintSchema({ type: "object", properties: { a: { type: "string" } }, required: ["b"] })).toEqual(["schema: required b has no property", "a: no description"]);
    expect(lintSchema({ type: "object", properties: {}, oneOf: [] } as never)).toEqual(["schema: unsupported keyword oneOf"]);
  });
});

describe("formats", () => {
  const tools = createMarketTools(new AgentMarketClient());

  it("makes function-calling tools", () => {
    const out = toFunctionTools(tools);
    expect(out[0]).toEqual({ type: "function", function: { name: "aiwrld_market_trending", description: tools[0]!.description, parameters: tools[0]!.inputSchema } });
    expect(out[0]!.function.parameters).not.toBe(tools[0]!.inputSchema);
    expect(toResponsesTools(tools)[1]).toMatchObject({ type: "function", name: "aiwrld_market_lanes" });
  });

  it("makes input_schema tools", () => {
    const out = toToolUseFormat(tools);
    expect(Object.keys(out[0]!).sort()).toEqual(["description", "input_schema", "name"]);
    expect(out[0]!.input_schema).toEqual(tools[0]!.inputSchema);
  });

  it("makes an AI SDK tool record whose execute runs the handler, or your runner", async () => {
    const api = fakeApi({ "GET /market/overview": { solUsd: 150, live: true, ts: 1 }, "GET /market/search": { coins: [] } });
    const market = new AgentMarketClient({ fetch: api.fetch, retry: false });
    const wrapped = toVercelAiTools(createMarketTools(market), { wrapSchema: (s) => ({ jsonSchema: s }) });
    expect(Object.keys(wrapped)).toContain("aiwrld_market_search");
    expect(wrapped.aiwrld_market_search!.inputSchema).toEqual({ jsonSchema: tools[4]!.inputSchema });
    expect(await wrapped.aiwrld_market_search!.execute({ query: "dog" })).toEqual({ coins: [] });
    expect(api.calls[0]!.path).toBe("/market/search?q=dog");
    const seen: string[] = [];
    const guarded = toVercelAiTools(tools, { run: async (t) => (seen.push(t.name), "ran") });
    expect(await guarded.aiwrld_market_lanes!.execute({})).toBe("ran");
    expect(seen).toEqual(["aiwrld_market_lanes"]);
  });
});

describe("data tools", () => {
  it("read through the client and trim coin rows", async () => {
    const row = { address: MINT, symbol: "DOG", name: "Dog", status: "new", priceUsd: 1, marketCapUsd: 2, liquidityUsd: 3, volume24hUsd: 4, change: { m5: 0, h1: 1, h24: 2 }, holders: 5, taxBps: 125, createdAt: 6, sol: {}, description: "long text" };
    const api = fakeApi({ "GET /market/tokens": { items: [row, row], nextCursor: "c", total: 2 } });
    const tools = createDataTools({ client: createAiwrldClient({ fetch: api.fetch, retry: false }) });
    const list = tools.find((t) => t.name === "aiwrld_list_coins")!;
    const out = (await list.handler({ limit: 1 }, {})) as { coins: Record<string, unknown>[]; more: boolean };
    expect(out.more).toBe(true);
    expect(out.coins).toHaveLength(1);
    expect(out.coins[0]).toMatchObject({ chain: "solana", address: MINT, symbol: "DOG", launchedHere: true });
    expect(out.coins[0]).not.toHaveProperty("description");
  });

  it("answers the official token even when the API has no config", async () => {
    const api = fakeApi({ "GET /token-config": { tokens: [] } });
    const tool = createDataTools({ client: createAiwrldClient({ fetch: api.fetch, retry: false }) }).find((t) => t.name === "aiwrld_official_token")!;
    expect(await tool.handler({}, {})).toMatchObject({ token: { mint: "EWmfdf4YPREJufPnxydUeYQMLiHW7NwX3EFd2xE5nSrP", symbol: "AIWRLD" }, config: null });
  });
});
