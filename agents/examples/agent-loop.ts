// The agent loop with a scripted stand-in for a model, so it runs without any provider. Swap `model` for a call to your model API:
// send `messages` and `toFunctionTools(tools)` (or another format), and return its text and tool calls.
import { createDataTools, createLaunchTools, createPolicyGuard, runAgentLoop, type AgentMessage, type ModelTurn } from "@aiwrld/agents";
import { createAiwrldSolana } from "@aiwrld/launch";

const tools = [...createDataTools(), ...createLaunchTools({ solana: createAiwrldSolana() })];

const guard = createPolicyGuard({
  mode: "paper", // the default: buys are refused with what they would have done
  allowTools: ["aiwrld_trending", "aiwrld_coin", "aiwrld_solana_quote", "aiwrld_solana_buy"],
  caps: { SOL: { perCall: 0.1, total: 0.5 } },
  confirm: async (req) => {
    console.log("would ask the owner:", req.tool, req.spend);
    return false;
  },
  onDecision: (d) => console.log("policy:", d.tool, d.code),
});

let turn = 0;
async function model(messages: readonly AgentMessage[]): Promise<ModelTurn> {
  turn++;
  if (turn === 1) return { text: "Looking at what's trending.", toolCalls: [{ id: "1", name: "aiwrld_trending", input: { chains: ["solana"], limit: 3 } }] };
  if (turn === 2) {
    const last = messages.at(-1);
    const coins = last?.role === "tool" && last.result.ok ? (last.result.output as { coins: { address: string; chain: string }[] }).coins : [];
    const sol = coins.find((c) => c.chain === "solana");
    if (sol) return { text: "Trying a small buy.", toolCalls: [{ id: "2", name: "aiwrld_solana_buy", input: { mint: sol.address, amountSol: 0.05 } }] };
  }
  return { text: "Done: in paper mode the buy was only described, not sent." };
}

const out = await runAgentLoop({ model, tools, guard, prompt: "Find a trending Solana coin and buy a little." });
console.log(out.stop, out.text);
