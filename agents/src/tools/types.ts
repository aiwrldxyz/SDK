/**
 * The shape every AIWRLD agent tool has: a name, a description written for a model, a JSON Schema for its input and a handler.
 * Plain objects, no model provider's library needed: `formats.ts` turns a list of them into each provider's shape.
 *
 * @module
 */

/** The JSON Schema subset the tools use, and that `validateInput` checks. */
export interface JsonSchema {
  type?: "object" | "string" | "number" | "integer" | "boolean" | "array" | "null";
  description?: string;
  properties?: Record<string, JsonSchema>;
  required?: string[];
  additionalProperties?: boolean;
  items?: JsonSchema;
  enum?: readonly (string | number | boolean | null)[];
  minimum?: number;
  maximum?: number;
  exclusiveMinimum?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  minItems?: number;
  maxItems?: number;
  default?: unknown;
}

/** A JSON Schema whose top level is an object, as every function-calling API wants. */
export interface ObjectSchema extends JsonSchema {
  type: "object";
  properties: Record<string, JsonSchema>;
}

/**
 * What a tool can do, which decides how the policy guard treats it:
 *
 * - `read`: reads only. Always allowed once listed.
 * - `paper`: changes a paper account and nothing else. Allowed in paper mode and live mode.
 * - `sign`: signs and sends a transaction with real money. In paper mode it never runs; in live mode it needs the confirm hook.
 */
export type ToolKind = "read" | "paper" | "sign";

/** What a `sign` tool would spend, for the guard's caps. `unit` is a coin symbol (`SOL`, `ETH`, `BNB`, …) or `USD`. */
export interface Spend {
  amount: number;
  unit: string;
}

export interface ToolContext {
  /** Aborts a long read. */
  signal?: AbortSignal;
}

export interface AgentTool<I = Record<string, unknown>, O = unknown> {
  /** `snake_case`, at most 64 characters: every provider accepts that. */
  name: string;
  /** Written for the model: what the tool does, when to use it, and what comes back. */
  description: string;
  inputSchema: ObjectSchema;
  kind: ToolKind;
  /** For `sign` tools: what a call would spend, read from its input. */
  spend?: (input: I) => Spend | null;
  handler: (input: I, ctx: ToolContext) => Promise<O>;
}

/** A tool with its input and output types erased, for lists of mixed tools. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyAgentTool = AgentTool<any, unknown>;

/** Defines a tool, keeping its types. */
export const defineTool = <I, O>(tool: AgentTool<I, O>): AgentTool<I, O> => tool;
