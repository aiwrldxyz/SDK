/**
 * Tool lists in the shapes the common model APIs take, as plain objects. No provider's library is imported: pass the result
 * straight into your client's request.
 *
 * - {@link toFunctionTools}: function calling, `{ type: "function", function: { name, description, parameters } }`.
 * - {@link toToolUseFormat}: the `input_schema` style, `{ name, description, input_schema }`.
 * - {@link toVercelAiTools}: a record of `{ description, inputSchema, parameters, execute }` keyed by name, the AI SDK's shape.
 *
 * @module
 */
import type { AnyAgentTool, JsonSchema, ToolContext } from "./types.js";

/** One tool in function-calling form. */
export interface FunctionTool {
  type: "function";
  function: { name: string; description: string; parameters: JsonSchema; strict?: boolean };
}

/** One tool in `input_schema` form. */
export interface InputSchemaTool {
  name: string;
  description: string;
  input_schema: JsonSchema;
}

/** One tool in the AI SDK's shape. */
export interface VercelAiTool {
  description: string;
  /** The JSON Schema, or whatever `wrapSchema` made of it. */
  inputSchema: unknown;
  /** The same schema under the older key, for AI SDK versions that read `parameters`. */
  parameters: unknown;
  execute: (input: unknown, options?: { abortSignal?: AbortSignal }) => Promise<unknown>;
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** Function-calling tools (`tools` in a chat completions or responses request). */
export function toFunctionTools(tools: readonly AnyAgentTool[]): FunctionTool[] {
  return tools.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: clone(t.inputSchema) } }));
}

/** Function-calling tools in the flatter responses-API form: `{ type: "function", name, description, parameters }`. */
export function toResponsesTools(tools: readonly AnyAgentTool[]): { type: "function"; name: string; description: string; parameters: JsonSchema }[] {
  return tools.map((t) => ({ type: "function", name: t.name, description: t.description, parameters: clone(t.inputSchema) }));
}

/** Tools in the `input_schema` style (a `tools` array of `{ name, description, input_schema }`). */
export function toToolUseFormat(tools: readonly AnyAgentTool[]): InputSchemaTool[] {
  return tools.map((t) => ({ name: t.name, description: t.description, input_schema: clone(t.inputSchema) }));
}

export interface VercelAiOptions {
  /** Wraps each JSON Schema, for example with the AI SDK's `jsonSchema` helper. Default: the plain schema. */
  wrapSchema?: (schema: JsonSchema) => unknown;
  /**
   * Runs each call. Default: the tool's own handler, which skips the policy guard. Pass `(tool, input) => guard.run(tool, input)` to
   * keep every call behind your guard.
   */
  run?: (tool: AnyAgentTool, input: unknown, ctx: ToolContext) => Promise<unknown>;
}

/** A record of tools keyed by name, in the AI SDK's shape. */
export function toVercelAiTools(tools: readonly AnyAgentTool[], opts: VercelAiOptions = {}): Record<string, VercelAiTool> {
  const wrap = opts.wrapSchema ?? ((s: JsonSchema) => s);
  const out: Record<string, VercelAiTool> = {};
  for (const t of tools) {
    const schema = wrap(clone(t.inputSchema));
    out[t.name] = {
      description: t.description,
      inputSchema: schema,
      parameters: schema,
      execute: (input, o) => {
        const ctx: ToolContext = o?.abortSignal ? { signal: o.abortSignal } : {};
        return opts.run ? opts.run(t, input, ctx) : t.handler(input as never, ctx);
      },
    };
  }
  return out;
}
