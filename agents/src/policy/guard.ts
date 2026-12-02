/**
 * The policy guard: what an agent may run, and how much it may spend. Every tool call goes through {@link PolicyGuard.run}, which
 * checks, in order:
 *
 *  1. the tool is on the allow list (and not on the deny list);
 *  2. its input fits its JSON Schema;
 *  3. for a `sign` tool: the mode is `live` (paper mode, the default, never signs: it answers with what would have happened);
 *  4. the spend fits every cap: per call, and in total since the guard was made (or last reset);
 *  5. the confirm hook says yes. There is no default hook: without one, nothing is ever signed.
 *
 * Only then does the handler run. Its spend counts against the caps from the moment it starts, and is given back if it fails.
 *
 * @module
 */
import { validateInput, type SchemaIssue } from "../tools/schema.js";
import type { AnyAgentTool, Spend, ToolContext } from "../tools/types.js";

export type AgentMode = "paper" | "live";

/** Caps for one unit (`SOL`, `ETH`, `USD`, …). */
export interface SpendCap {
  /** The most one call may spend. */
  perCall?: number;
  /** The most every call together may spend while the guard lives. */
  total?: number;
}

/** What the confirm hook is asked. */
export interface ConfirmRequest {
  tool: string;
  description: string;
  input: unknown;
  spend: Spend | null;
  /** What this unit has spent so far, before this call. */
  spentSoFar: number;
}

export interface PolicyOptions {
  /** `paper` (default) never runs a `sign` tool. `live` runs them after the caps and the confirm hook. */
  mode?: AgentMode;
  /** Tool names the agent may call. Default: every tool it is given. */
  allowTools?: readonly string[];
  /** Tool names it may never call, even if allowed. */
  denyTools?: readonly string[];
  /** Spend caps by unit. A `sign` tool that spends in a unit with no cap is refused unless `allowUncappedUnits` is set. */
  caps?: Readonly<Record<string, SpendCap>>;
  /** Lets a `sign` tool spend in a unit without a cap. Default false. */
  allowUncappedUnits?: boolean;
  /** Asked before every `sign` call in live mode. Return true to go ahead. Without it, nothing signs. */
  confirm?: (req: ConfirmRequest) => boolean | Promise<boolean>;
  /** Told about every decision, for a log. */
  onDecision?: (d: PolicyDecision) => void;
}

export type PolicyCode = "ok" | "paper" | "not_allowed" | "bad_input" | "over_cap" | "no_cap" | "no_confirm" | "declined";

export interface PolicyDecision {
  tool: string;
  allowed: boolean;
  code: PolicyCode;
  reason: string;
  spend: Spend | null;
  issues?: SchemaIssue[];
}

/** What {@link PolicyGuard.run} answers: the tool's output, or why it didn't run. Shaped to go back to a model as a tool result. */
export type ToolRunResult =
  | { ok: true; tool: string; output: unknown }
  | { ok: false; tool: string; code: Exclude<PolicyCode, "ok">; error: string; paper?: { wouldRun: string; input: unknown; spend: Spend | null }; issues?: SchemaIssue[] }
  | { ok: false; tool: string; code: "tool_error"; error: string };

/** Thrown by {@link PolicyGuard.assert}. */
export class PolicyError extends Error {
  constructor(readonly decision: PolicyDecision) {
    super(decision.reason);
    this.name = "PolicyError";
  }
}

export class PolicyGuard {
  readonly mode: AgentMode;
  private readonly allow: Set<string> | null;
  private readonly deny: Set<string>;
  private readonly caps: Readonly<Record<string, SpendCap>>;
  private readonly spent = new Map<string, number>();

  constructor(private readonly opts: PolicyOptions = {}) {
    this.mode = opts.mode ?? "paper";
    this.allow = opts.allowTools ? new Set(opts.allowTools) : null;
    this.deny = new Set(opts.denyTools ?? []);
    this.caps = opts.caps ?? {};
    for (const [unit, cap] of Object.entries(this.caps)) {
      for (const k of ["perCall", "total"] as const) {
        const v = cap[k];
        if (v !== undefined && !(Number.isFinite(v) && v >= 0)) throw new RangeError(`caps.${unit}.${k} must be a number of 0 or more.`);
      }
    }
  }

  /** What each unit has spent so far. */
  spentByUnit(): Record<string, number> {
    return Object.fromEntries(this.spent);
  }

  /** Forgets what has been spent, for a new session. */
  resetSpend(): void {
    this.spent.clear();
  }

  /** The tools of `tools` this guard lets the agent see: the allow list minus the deny list. Hand only these to the model. */
  visible<T extends AnyAgentTool>(tools: readonly T[]): T[] {
    return tools.filter((t) => this.listed(t.name));
  }

  /** Decides on a call without the confirm hook or running anything. */
  check(tool: AnyAgentTool, input: unknown): PolicyDecision {
    const d = this.decide(tool, input);
    return d;
  }

  /** Like {@link check}, but throws a {@link PolicyError} unless the call may go ahead (paper mode's refusal included). */
  assert(tool: AnyAgentTool, input: unknown): void {
    const d = this.decide(tool, input);
    if (!d.allowed) throw new PolicyError(d);
  }

  /** Checks, confirms, runs and records one call. Never throws for a refusal or a failing tool: the result says what happened. */
  async run(tool: AnyAgentTool, input: unknown, ctx: ToolContext = {}): Promise<ToolRunResult> {
    const d = this.decide(tool, input);
    if (!d.allowed) {
      this.opts.onDecision?.(d);
      const base = { ok: false as const, tool: tool.name, code: d.code as Exclude<PolicyCode, "ok">, error: d.reason };
      if (d.code === "paper") return { ...base, paper: { wouldRun: tool.name, input, spend: d.spend } };
      if (d.issues) return { ...base, issues: d.issues };
      return base;
    }
    if (tool.kind === "sign") {
      const confirm = this.opts.confirm;
      const unit = d.spend?.unit;
      const req: ConfirmRequest = { tool: tool.name, description: tool.description, input, spend: d.spend, spentSoFar: unit ? (this.spent.get(unit) ?? 0) : 0 };
      if (!confirm) {
        const no: PolicyDecision = { ...d, allowed: false, code: "no_confirm", reason: `${tool.name} signs a transaction, and no confirm hook is set, so it never runs.` };
        this.opts.onDecision?.(no);
        return { ok: false, tool: tool.name, code: "no_confirm", error: no.reason };
      }
      let yes = false;
      try {
        yes = (await confirm(req)) === true;
      } catch {
        yes = false;
      }
      if (!yes) {
        const no: PolicyDecision = { ...d, allowed: false, code: "declined", reason: `The owner declined ${tool.name}.` };
        this.opts.onDecision?.(no);
        return { ok: false, tool: tool.name, code: "declined", error: no.reason };
      }
      // the caps are checked again: another call may have spent while the owner was deciding
      const again = this.decide(tool, input);
      if (!again.allowed) {
        this.opts.onDecision?.(again);
        return { ok: false, tool: tool.name, code: again.code as Exclude<PolicyCode, "ok">, error: again.reason };
      }
    }
    this.opts.onDecision?.(d);
    // the spend is held while the call runs, so a call alongside it sees it; a call that fails gives it back
    const held = d.spend && d.spend.amount > 0 ? d.spend : null;
    if (held) this.spent.set(held.unit, (this.spent.get(held.unit) ?? 0) + held.amount);
    try {
      const output = await tool.handler(input as never, ctx);
      return { ok: true, tool: tool.name, output };
    } catch (error) {
      if (held) this.spent.set(held.unit, (this.spent.get(held.unit) ?? 0) - held.amount);
      return { ok: false, tool: tool.name, code: "tool_error", error: error instanceof Error ? error.message : String(error) };
    }
  }

  private listed(name: string): boolean {
    return !this.deny.has(name) && (this.allow === null || this.allow.has(name));
  }

  private decide(tool: AnyAgentTool, input: unknown): PolicyDecision {
    const base = { tool: tool.name, spend: null as Spend | null };
    if (!this.listed(tool.name)) return { ...base, allowed: false, code: "not_allowed", reason: `${tool.name} isn't on this agent's allow list.` };
    const issues = validateInput(tool.inputSchema, input);
    if (issues.length) return { ...base, allowed: false, code: "bad_input", reason: issues.map((i) => i.message).join(" "), issues };
    if (tool.kind !== "sign") return { ...base, allowed: true, code: "ok", reason: tool.kind === "paper" ? "A paper trade." : "A read." };

    let spend: Spend | null = null;
    try {
      spend = tool.spend ? tool.spend(input as never) : null;
    } catch (error) {
      return { ...base, allowed: false, code: "bad_input", reason: error instanceof Error ? error.message : String(error) };
    }
    if (spend && !(Number.isFinite(spend.amount) && spend.amount >= 0)) return { ...base, spend, allowed: false, code: "bad_input", reason: `${tool.name} reports an odd spend: ${spend.amount}.` };
    if (this.mode === "paper") {
      return { ...base, spend, allowed: false, code: "paper", reason: `Paper mode: ${tool.name} would sign a real transaction, so it didn't run.` };
    }
    if (spend && spend.amount > 0) {
      const cap = this.caps[spend.unit];
      if (!cap) {
        if (!this.opts.allowUncappedUnits) return { ...base, spend, allowed: false, code: "no_cap", reason: `No spend cap is set for ${spend.unit}, so ${tool.name} can't spend it.` };
      } else {
        const so = this.spent.get(spend.unit) ?? 0;
        if (cap.perCall !== undefined && spend.amount > cap.perCall) return { ...base, spend, allowed: false, code: "over_cap", reason: `${spend.amount} ${spend.unit} is over the ${cap.perCall} ${spend.unit} cap per call.` };
        if (cap.total !== undefined && so + spend.amount > cap.total) {
          return { ...base, spend, allowed: false, code: "over_cap", reason: `${spend.amount} ${spend.unit} would take the total to ${so + spend.amount}, over the ${cap.total} ${spend.unit} cap (${so} spent).` };
        }
      }
    }
    return { ...base, spend, allowed: true, code: "ok", reason: "Within the caps; waits for confirmation." };
  }
}

export const createPolicyGuard = (opts: PolicyOptions = {}) => new PolicyGuard(opts);
