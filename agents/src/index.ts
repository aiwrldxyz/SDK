/**
 * `@aiwrld/agents`: build AI agents on AIWRLD.
 *
 *   @aiwrld/agents/tools    ready-made tools (name, description, JSON Schema, handler) and converters to each model API's format
 *   @aiwrld/agents/policy   the policy guard and a provider-neutral agent loop
 *   @aiwrld/agents/daemon   a client for the AIWRLD Agent OS desktop app's local daemon (Node only)
 *   @aiwrld/agents/market   the site's agent market routes
 *
 * ```ts
 * import { createDataTools, createPolicyGuard, runAgentLoop, toFunctionTools } from "@aiwrld/agents";
 *
 * const tools = createDataTools();
 * const guard = createPolicyGuard(); // paper mode: reads run, nothing signs
 * const result = await runAgentLoop({ prompt: "What is trending on Base?", tools, guard, model: myModel });
 * ```
 *
 * @module
 */
export * from "./tools/index.js";
export * from "./policy/index.js";
export * from "./market/index.js";
export { AgentOsClient, AgentOsError, connectAgentOs, DAEMON_PAPER_METHODS, DAEMON_READ_METHODS, type AgentOsOptions } from "./daemon/client.js";
export { daemonHome, daemonPaths, type DaemonPaths } from "./daemon/paths.js";
