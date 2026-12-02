# Tools

```ts
import { createDataTools, createLaunchTools, createMarketTools, createDaemonTools } from "@aiwrld/agents/tools";
```

A tool is a plain object:

```ts
interface AgentTool<I, O> {
  name: string;                 // snake_case, at most 64 characters
  description: string;          // written for the model
  inputSchema: ObjectSchema;    // JSON Schema, an object at the top
  kind: "read" | "paper" | "sign";
  spend?: (input: I) => Spend | null; // sign tools: what a call would spend, { amount, unit }
  handler: (input: I, ctx: { signal?: AbortSignal }) => Promise<O>;
}
```

`defineTool({ … })` keeps the input and output types. Run tools through the [policy guard](policy.md), not by calling `handler` yourself: the guard checks the input against the schema, the allow list, the mode and the caps first.

## The ready-made tools

| Factory | Tools | Kind |
| --- | --- | --- |
| `createDataTools({ client? })` | `aiwrld_list_coins`, `aiwrld_search_coins`, `aiwrld_trending`, `aiwrld_coin`, `aiwrld_coin_risk`, `aiwrld_coin_trades`, `aiwrld_coin_holders`, `aiwrld_feed`, `aiwrld_wallet_portfolio`, `aiwrld_platform_stats`, `aiwrld_official_token` | read |
| `createLaunchTools({ solana?, evm? })` | `aiwrld_solana_quote`, `aiwrld_evm_quote` | read |
| | `aiwrld_solana_buy`, `aiwrld_solana_sell`, `aiwrld_solana_launch`, `aiwrld_evm_buy`, `aiwrld_evm_sell` | sign |
| `createMarketTools(client?)` | `aiwrld_market_trending`, `aiwrld_market_lanes`, `aiwrld_market_coin`, `aiwrld_market_candles`, `aiwrld_market_search` | read |
| `createDaemonTools(os)` | `aiwrld_os_home`, `aiwrld_os_engine_status`, `aiwrld_os_feed`, `aiwrld_os_positions`, `aiwrld_os_activity`, `aiwrld_os_official_token`, `aiwrld_os_paper_account` | read |
| | `aiwrld_os_paper_buy`, `aiwrld_os_paper_sell` | paper |

Launch tools take whole units (`amountSol: 0.1`, `amountTokens: "15000"`), never base units, so a model can't slip a decimal place. A client you don't pass leaves its tools out: `createLaunchTools({ solana })` has no EVM tools, and the EVM tools' `chain` enum lists only the chains you gave a client for. Data tools trim coin rows to the fields a model reads.

## Formats

Every converter returns plain objects and deep-copies the schemas. No provider library is imported.

| Converter | Shape | For |
| --- | --- | --- |
| `toFunctionTools(tools)` | `{ type: "function", function: { name, description, parameters } }` | Function calling in chat-completions style APIs |
| `toResponsesTools(tools)` | `{ type: "function", name, description, parameters }` | Responses-style APIs |
| `toToolUseFormat(tools)` | `{ name, description, input_schema }` | APIs that take an `input_schema` per tool |
| `toVercelAiTools(tools, { wrapSchema?, run? })` | `{ [name]: { description, inputSchema, parameters, execute } }` | The AI SDK. Pass its `jsonSchema` helper as `wrapSchema`, and `run: (t, i) => guard.run(t, i)` to keep calls behind the guard |

## Schemas

`validateInput(schema, value)` returns every problem as `{ path, message }`, in words a model can act on. `lintSchema(schema)` checks a schema of your own the way the tests check the built-in ones: an object at the top, every property described, `required` naming real properties, and only these keywords: `type`, `description`, `properties`, `required`, `additionalProperties`, `items`, `enum`, `minimum`, `maximum`, `exclusiveMinimum`, `minLength`, `maxLength`, `pattern`, `minItems`, `maxItems`, `default`.
