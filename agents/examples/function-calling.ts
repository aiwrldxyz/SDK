// The read tools in function-calling form, run by hand against one tool call: no model, no key, nothing spent.
import { createDataTools, createPolicyGuard, executeToolCall, toFunctionTools, toToolUseFormat } from "@aiwrld/agents";

const tools = createDataTools();
const guard = createPolicyGuard(); // paper mode: reads run, nothing signs

// what you'd put in a request's `tools`
console.log(JSON.stringify(toFunctionTools(tools).slice(0, 2), null, 2));
console.log(toToolUseFormat(tools).map((t) => t.name).join(", "));

// what you'd do with the tool call a model sends back
const result = await executeToolCall(tools, guard, { id: "call_1", name: "aiwrld_list_coins", input: '{"sort":"volume","limit":5}' });
console.log(JSON.stringify(result, null, 2));
