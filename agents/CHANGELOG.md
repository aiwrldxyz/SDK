# Changelog

All notable changes to `@aiwrld/agents` are listed here. The format follows [Keep a Changelog](https://keepachangelog.com), and versions follow [Semantic Versioning](https://semver.org).

## 0.1.0

First release.

- Tools: `createDataTools` (11 reads), `createLaunchTools` (Solana and EVM quotes, buys, sells and Solana launches), `createMarketTools` (the agent market routes) and `createDaemonTools` (the Agent OS daemon's reads and paper trades). Each has a name, a description for the model, a JSON Schema and a kind: `read`, `paper` or `sign`.
- Converters to function-calling tools (`toFunctionTools`, `toResponsesTools`), `input_schema` tools (`toToolUseFormat`) and AI SDK tool records (`toVercelAiTools`), as plain objects.
- `validateInput` and `lintSchema` for tool schemas.
- `PolicyGuard`: paper mode by default, allow and deny lists, spend caps per unit (per call and in total, held while a call runs), and a required confirm hook before any signature.
- `runAgentLoop` and `executeToolCall`: a provider-neutral loop that runs each tool call through the guard.
- `AgentOsClient` / `connectAgentOs`: newline-delimited JSON-RPC over the AIWRLD Agent OS daemon's Unix socket, with token auth, events, timeouts, and a method allow list limited to reads and paper trading.
- `AgentMarketClient`: the site's `/api/market/*` routes (trending, lanes, coin pages, candles, holders, traders, search, the official token, overview).
