import { describe, expect, it, vi } from "vitest";

import { createPolicyGuard, executeToolCall, PolicyError, PolicyGuard, runAgentLoop, type AgentMessage } from "../src/policy/index.js";
import { defineTool, type AnyAgentTool } from "../src/tools/index.js";

const MINT = "So11111111111111111111111111111111111111112";

/** A signing tool that records each run instead of touching a chain. */
function signTool(runs: unknown[]): AnyAgentTool {
  return defineTool({
    name: "buy",
    kind: "sign",
    description: "Buys a coin with SOL. Test double.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["mint", "amountSol"],
      properties: { mint: { type: "string", description: "mint", pattern: "^[1-9A-HJ-NP-Za-km-z]{32,44}$" }, amountSol: { type: "number", description: "SOL", exclusiveMinimum: 0 } },
    },
    spend: (i: { amountSol: number }) => ({ amount: i.amountSol, unit: "SOL" }),
    handler: async (i: { mint: string; amountSol: number }) => (runs.push(i), { signature: `sig${runs.length}` }),
  });
}

const readTool = defineTool({
  name: "price",
  kind: "read",
  description: "Reads a price. Test double.",
  inputSchema: { type: "object", additionalProperties: false, properties: { mint: { type: "string", description: "mint" } } },
  handler: async () => ({ priceUsd: 1 }),
});

const paperTool = defineTool({
  name: "paper_buy",
  kind: "paper",
  description: "A paper buy. Test double.",
  inputSchema: { type: "object", additionalProperties: false, properties: {} },
  handler: async () => ({ paper: true }),
});

describe("policy guard", () => {
  it("is in paper mode by default: reads and paper trades run, signing never does", async () => {
    const runs: unknown[] = [];
    const guard = createPolicyGuard({ confirm: () => true, caps: { SOL: { perCall: 100 } } });
    expect(guard.mode).toBe("paper");
    expect(await guard.run(readTool, {})).toEqual({ ok: true, tool: "price", output: { priceUsd: 1 } });
    expect(await guard.run(paperTool, {})).toMatchObject({ ok: true });
    const r = await guard.run(signTool(runs), { mint: MINT, amountSol: 1 });
    expect(r).toMatchObject({ ok: false, code: "paper", paper: { wouldRun: "buy", spend: { amount: 1, unit: "SOL" } } });
    expect(runs).toEqual([]);
  });

  it("never signs without a confirm hook, even in live mode", async () => {
    const runs: unknown[] = [];
    const guard = createPolicyGuard({ mode: "live", caps: { SOL: { perCall: 5 } } });
    expect(await guard.run(signTool(runs), { mint: MINT, amountSol: 1 })).toMatchObject({ ok: false, code: "no_confirm" });
    expect(runs).toEqual([]);
  });

  it("asks the confirm hook with the spend, and stops on no or on a throw", async () => {
    const runs: unknown[] = [];
    const confirm = vi.fn().mockResolvedValueOnce(false).mockRejectedValueOnce(new Error("closed")).mockResolvedValueOnce(true);
    const guard = createPolicyGuard({ mode: "live", caps: { SOL: { perCall: 5 } }, confirm });
    const tool = signTool(runs);
    expect(await guard.run(tool, { mint: MINT, amountSol: 1 })).toMatchObject({ ok: false, code: "declined" });
    expect(await guard.run(tool, { mint: MINT, amountSol: 1 })).toMatchObject({ ok: false, code: "declined" });
    expect(await guard.run(tool, { mint: MINT, amountSol: 1 })).toEqual({ ok: true, tool: "buy", output: { signature: "sig1" } });
    expect(confirm).toHaveBeenLastCalledWith(expect.objectContaining({ tool: "buy", spend: { amount: 1, unit: "SOL" }, spentSoFar: 0, input: { mint: MINT, amountSol: 1 } }));
    expect(runs).toHaveLength(1);
  });

  it("blocks a call over the per-call cap before asking anyone", async () => {
    const runs: unknown[] = [];
    const confirm = vi.fn(() => true);
    const guard = createPolicyGuard({ mode: "live", caps: { SOL: { perCall: 0.5 } }, confirm });
    const r = await guard.run(signTool(runs), { mint: MINT, amountSol: 0.6 });
    expect(r).toMatchObject({ ok: false, code: "over_cap" });
    expect(confirm).not.toHaveBeenCalled();
    expect(runs).toEqual([]);
  });

  it("counts spend across calls against the total cap, and only spend that went through", async () => {
    const runs: unknown[] = [];
    const guard = createPolicyGuard({ mode: "live", caps: { SOL: { perCall: 1, total: 2 } }, confirm: () => true });
    const tool = signTool(runs);
    expect((await guard.run(tool, { mint: MINT, amountSol: 1 })).ok).toBe(true);
    expect((await guard.run(tool, { mint: MINT, amountSol: 0.75 })).ok).toBe(true);
    expect(guard.spentByUnit()).toEqual({ SOL: 1.75 });
    const over = await guard.run(tool, { mint: MINT, amountSol: 0.5 });
    expect(over).toMatchObject({ ok: false, code: "over_cap" });
    expect(runs).toHaveLength(2);
    // a failing tool spends nothing
    const failing = { ...tool, handler: async () => Promise.reject(new Error("rpc down")) };
    expect(await guard.run(failing, { mint: MINT, amountSol: 0.25 })).toEqual({ ok: false, tool: "buy", code: "tool_error", error: "rpc down" });
    expect(guard.spentByUnit()).toEqual({ SOL: 1.75 });
    guard.resetSpend();
    expect((await guard.run(tool, { mint: MINT, amountSol: 1 })).ok).toBe(true);
  });

  it("checks the caps again after a slow confirmation", async () => {
    const runs: unknown[] = [];
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const guard = createPolicyGuard({ mode: "live", caps: { SOL: { total: 1 } }, confirm: async () => (await gate, true) });
    const tool = signTool(runs);
    const a = guard.run(tool, { mint: MINT, amountSol: 1 });
    const b = guard.run(tool, { mint: MINT, amountSol: 1 });
    release();
    const results = await Promise.all([a, b]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toMatchObject({ code: "over_cap" });
  });

  it("refuses to spend a unit with no cap, unless told to", async () => {
    const runs: unknown[] = [];
    expect(await createPolicyGuard({ mode: "live", confirm: () => true }).run(signTool(runs), { mint: MINT, amountSol: 1 })).toMatchObject({ code: "no_cap" });
    expect((await createPolicyGuard({ mode: "live", confirm: () => true, allowUncappedUnits: true }).run(signTool(runs), { mint: MINT, amountSol: 1 })).ok).toBe(true);
  });

  it("only runs allow-listed tools, and never denied ones", async () => {
    const guard = createPolicyGuard({ allowTools: ["price", "paper_buy"], denyTools: ["paper_buy"] });
    expect(guard.visible([readTool, paperTool, signTool([])]).map((t) => t.name)).toEqual(["price"]);
    expect(await guard.run(paperTool, {})).toMatchObject({ ok: false, code: "not_allowed" });
    expect(() => guard.assert(paperTool, {})).toThrow(PolicyError);
    expect(() => guard.assert(readTool, {})).not.toThrow();
  });

  it("refuses bad input with the schema's issues", async () => {
    const r = await createPolicyGuard({ mode: "live", confirm: () => true, caps: { SOL: { perCall: 1 } } }).run(signTool([]), { mint: "nope", amountSol: -1, extra: true });
    expect(r).toMatchObject({ ok: false, code: "bad_input" });
    expect((r as { issues: unknown[] }).issues).toHaveLength(3);
  });

  it("rejects caps that aren't numbers, and reports each decision", async () => {
    expect(() => new PolicyGuard({ caps: { SOL: { perCall: -1 } } })).toThrow(RangeError);
    const seen: string[] = [];
    const guard = createPolicyGuard({ onDecision: (d) => seen.push(`${d.tool}:${d.code}`) });
    await guard.run(readTool, {});
    await guard.run(signTool([]), { mint: MINT, amountSol: 1 });
    expect(seen).toEqual(["price:ok", "buy:paper"]);
  });
});

describe("agent loop", () => {
  it("runs the model's tool calls through the guard until it answers", async () => {
    const runs: unknown[] = [];
    const tools = [readTool, signTool(runs)];
    const seenTools: string[][] = [];
    const model = vi.fn(async (messages: readonly AgentMessage[], visible: readonly AnyAgentTool[]) => {
      seenTools.push(visible.map((t) => t.name));
      if (messages.length === 1) {
        return {
          text: "checking",
          toolCalls: [
            { id: "1", name: "price", input: "{}" },
            { id: "2", name: "buy", input: { mint: MINT, amountSol: 1 } },
            { id: "3", name: "nope", input: {} },
          ],
        };
      }
      return { text: "done" };
    });
    const results: string[] = [];
    const out = await runAgentLoop({ model, tools, prompt: "buy the dip", onToolResult: (c, r) => results.push(`${c.name}:${r.ok ? "ok" : r.code}`) });
    expect(out).toMatchObject({ text: "done", steps: 2, stop: "done" });
    expect(results).toEqual(["price:ok", "buy:paper", "nope:not_allowed"]);
    expect(runs).toEqual([]);
    expect(out.messages.map((m) => m.role)).toEqual(["user", "assistant", "tool", "tool", "tool", "assistant"]);
    expect(seenTools[0]).toEqual(["price", "buy"]);
  });

  it("stops after maxSteps", async () => {
    const out = await runAgentLoop({ model: async () => ({ toolCalls: [{ id: "x", name: "price", input: {} }] }), tools: [readTool], prompt: "loop", maxSteps: 3 });
    expect(out).toMatchObject({ stop: "max_steps", steps: 3 });
  });

  it("reports arguments that aren't JSON", async () => {
    expect(await executeToolCall([readTool], new PolicyGuard(), { id: "1", name: "price", input: "{oops" })).toMatchObject({ ok: false, code: "bad_input" });
  });
});
