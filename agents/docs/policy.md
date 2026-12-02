# Policy guard and agent loop

```ts
import { createPolicyGuard, runAgentLoop } from "@aiwrld/agents/policy";
```

## The guard

```ts
const guard = createPolicyGuard({
  mode: "live",                                   // default "paper"
  allowTools: ["aiwrld_trending", "aiwrld_solana_buy"],
  denyTools: ["aiwrld_solana_launch"],
  caps: { SOL: { perCall: 0.1, total: 1 } },
  confirm: async (req) => askTheOwner(req),        // { tool, input, spend, spentSoFar, description }
  onDecision: (d) => log(d),
});

const result = await guard.run(tool, input);       // never throws for a refusal
```

`guard.run` checks, in order:

1. the tool is allowed (`allowTools`, default all) and not denied (`denyTools`);
2. the input fits the tool's JSON Schema;
3. a `sign` tool runs only in `live` mode. In `paper` mode, the default, it never runs: the result is `{ ok: false, code: "paper", paper: { wouldRun, input, spend } }`;
4. the spend fits the unit's `perCall` cap and its `total` cap. A unit with no cap is refused unless `allowUncappedUnits: true`;
5. the `confirm` hook answers `true`. There is no default hook: without one, a `sign` tool never runs (`no_confirm`). A hook that throws counts as no.

The caps are checked again after the hook answers, since another call may have spent in the meantime. A call's spend counts from the moment it starts and is given back if the tool fails. `read` and `paper` tools skip steps 3 to 5.

| `code` | Meaning |
| --- | --- |
| `paper` | Paper mode: a signing tool was described, not run |
| `not_allowed` | Not on the allow list, on the deny list, or no such tool |
| `bad_input` | The input broke the schema. `issues` lists each problem |
| `over_cap` | Over the per-call or total cap |
| `no_cap` | The unit has no cap |
| `no_confirm` | No confirm hook is set |
| `declined` | The hook said no, or threw |
| `tool_error` | The tool ran and failed. `error` has its message |

`guard.visible(tools)` filters a list to what the agent may see: hand only that to the model. `guard.check(tool, input)` decides without running, `guard.assert(tool, input)` throws a `PolicyError` instead, `guard.spentByUnit()` shows the running totals and `guard.resetSpend()` starts them again.

## The loop

```ts
const { text, messages, stop } = await runAgentLoop({
  prompt: "What is trending on Base?",
  tools,
  guard,                       // default: a paper-mode guard
  maxSteps: 8,
  model: async (messages, tools) => {
    // call your model API with the conversation and toFunctionTools(tools), then return:
    return { text: "…", toolCalls: [{ id: "call_1", name: "aiwrld_trending", input: { chains: ["base"] } }] };
  },
});
```

The loop asks the model, runs each tool call through the guard, appends the results as `{ role: "tool", callId, name, result }` messages, and stops when the model answers without a tool call (`stop: "done"`) or after `maxSteps` (`stop: "max_steps"`). Arguments may be an object or a JSON string. An unknown tool name comes back to the model as `not_allowed`. `executeToolCall(tools, guard, call)` runs a single call the same way, for a loop of your own.
