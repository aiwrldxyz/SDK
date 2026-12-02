# @aiwrld/agents

Build AI agents on [AIWRLD](https://aiwrld.xyz):

- **Ready-made tools**: name, description, JSON Schema input and handler, over the AIWRLD reads, trades and launches. Export them for function calling, the `input_schema` style or the AI SDK, as plain objects with no provider library.
- **A policy guard**: paper mode by default, allow-listed tools, spend caps per call and in total, and a confirm hook that must say yes before anything is signed.
- **A small agent loop** that runs every tool call through the guard, with any model you plug in.
- **A client for the AIWRLD Agent OS desktop app's daemon**, over its local Unix socket: Home, Activity, the engine's view, positions, $AIWRLD and paper trades.
- **A client for the site's agent market routes**, `/api/market/*`: one coin shape for every chain.

```bash
npm install @aiwrld/agents
```

Node 20 or newer. ESM only, with full types. Depends on [`@aiwrld/data`](../data) and [`@aiwrld/launch`](../launch).

## Quick start

```ts
import { createDataTools, createLaunchTools, createPolicyGuard, runAgentLoop, toFunctionTools } from "@aiwrld/agents";
import { createAiwrldSolana, keypairSigner } from "@aiwrld/launch";

const tools = [...createDataTools(), ...createLaunchTools({ solana: createAiwrldSolana({ signer: keypairSigner(keypair) }) })];

const guard = createPolicyGuard({
  mode: "paper",                              // the default: signing tools describe what they'd do, and stop
  caps: { SOL: { perCall: 0.1, total: 1 } },  // used once you switch to mode: "live"
  confirm: async (req) => askTheOwner(req),   // no hook, no signature
});

const { text } = await runAgentLoop({
  prompt: "What is trending on Solana right now?",
  tools,
  guard,
  model: async (messages, visible) => callYourModel(messages, toFunctionTools(visible)), // returns { text, toolCalls }
});
```

```ts
import { connectAgentOs } from "@aiwrld/agents/daemon";

const os = await connectAgentOs(); // the AIWRLD app's socket and token, from ~/Library/Application Support/AIWRLD
console.log(await os.homeSummary(), await os.officialToken());
```

## API overview

| Import | What it does | Docs |
| --- | --- | --- |
| `@aiwrld/agents` | Everything below | |
| `@aiwrld/agents/tools` | `createDataTools`, `createLaunchTools`, `createMarketTools`, `createDaemonTools`, `defineTool`, `validateInput`, `lintSchema`, `toFunctionTools`, `toResponsesTools`, `toToolUseFormat`, `toVercelAiTools` | [docs/tools.md](docs/tools.md) |
| `@aiwrld/agents/policy` | `PolicyGuard` / `createPolicyGuard`, `runAgentLoop`, `executeToolCall` | [docs/policy.md](docs/policy.md) |
| `@aiwrld/agents/daemon` | `connectAgentOs`, `AgentOsClient`, `daemonPaths` (Node only) | [docs/daemon.md](docs/daemon.md) |
| `@aiwrld/agents/market` | `AgentMarketClient` / `createAgentMarketClient` | [docs/market.md](docs/market.md) |

Each tool has a `kind`: `read` tools only read; `paper` tools change a paper account and nothing else; `sign` tools sign real transactions and report what they'd spend. The guard runs `sign` tools only in live mode, within the caps, after the confirm hook says yes.

More in [`examples/`](examples) and at [aiwrld.xyz/docs](https://aiwrld.xyz/docs).

## License

MIT © AIWRLD
