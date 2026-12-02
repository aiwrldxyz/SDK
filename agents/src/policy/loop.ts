/**
 * A small, provider-neutral agent loop: ask the model, run the tool calls it makes through the policy guard, hand back the
 * results, and stop when it answers without a tool call (or after `maxSteps`). You write one function, `model`, that calls your
 * model API with the conversation and the tools in whatever shape it takes (see `tools/formats.ts`) and returns its text and tool
 * calls. Nothing else here knows about any provider.
 *
 * @module
 */
import type { AnyAgentTool, ToolContext } from "../tools/types.js";
import { PolicyGuard, type ToolRunResult } from "./guard.js";

export interface ToolCall {
  /** The provider's id for the call, echoed back with its result. */
  id: string;
  name: string;
  /** Parsed arguments. A JSON string is parsed for you. */
  input: unknown;
}

/** One turn of the conversation, kept by the loop. */
export type AgentMessage =
  | { role: "user"; content: string }
  | { role: "assistant"; content: string; toolCalls: ToolCall[] }
  | { role: "tool"; callId: string; name: string; result: ToolRunResult };

export interface ModelTurn {
  text?: string;
  toolCalls?: ToolCall[];
}

export interface AgentLoopOptions {
  /** Calls the model with the conversation so far and the tools it may use. */
  model: (messages: readonly AgentMessage[], tools: readonly AnyAgentTool[]) => Promise<ModelTurn>;
  tools: readonly AnyAgentTool[];
  /** Default: a paper-mode guard with no caps, which runs reads and refuses every signature. */
  guard?: PolicyGuard;
  /** The first user message. */
  prompt: string;
  /** Earlier turns to continue from. */
  history?: readonly AgentMessage[];
  /** Model calls before the loop gives up. Default 8. */
  maxSteps?: number;
  signal?: AbortSignal;
  /** Told about each tool result as it lands. */
  onToolResult?: (call: ToolCall, result: ToolRunResult) => void;
}

export interface AgentLoopResult {
  /** The model's last text. */
  text: string;
  messages: AgentMessage[];
  steps: number;
  /** `done`: the model answered without a tool call. `max_steps`: it was still calling tools. */
  stop: "done" | "max_steps";
}

/** Runs one tool call by name through the guard. An unknown name comes back as a refusal, not an exception. */
export async function executeToolCall(tools: readonly AnyAgentTool[], guard: PolicyGuard, call: ToolCall, ctx: ToolContext = {}): Promise<ToolRunResult> {
  const tool = tools.find((t) => t.name === call.name);
  if (!tool) return { ok: false, tool: call.name, code: "not_allowed", error: `There is no tool called ${call.name}.` };
  let input = call.input;
  if (typeof input === "string") {
    try {
      input = input.trim() ? JSON.parse(input) : {};
    } catch {
      return { ok: false, tool: call.name, code: "bad_input", error: "The arguments aren't valid JSON." };
    }
  }
  return guard.run(tool, input ?? {}, ctx);
}

/** Runs the loop. See the module notes. */
export async function runAgentLoop(o: AgentLoopOptions): Promise<AgentLoopResult> {
  const guard = o.guard ?? new PolicyGuard();
  const tools = guard.visible(o.tools);
  const messages: AgentMessage[] = [...(o.history ?? []), { role: "user", content: o.prompt }];
  const max = o.maxSteps ?? 8;
  let text = "";
  for (let step = 1; step <= max; step++) {
    if (o.signal?.aborted) throw o.signal.reason ?? new Error("aborted");
    const turn = await o.model(messages, tools);
    text = turn.text ?? "";
    const calls = turn.toolCalls ?? [];
    messages.push({ role: "assistant", content: text, toolCalls: calls });
    if (!calls.length) return { text, messages, steps: step, stop: "done" };
    for (const call of calls) {
      const result = await executeToolCall(tools, guard, call, o.signal ? { signal: o.signal } : {});
      o.onToolResult?.(call, result);
      messages.push({ role: "tool", callId: call.id, name: call.name, result });
    }
  }
  return { text, messages, steps: max, stop: "max_steps" };
}
