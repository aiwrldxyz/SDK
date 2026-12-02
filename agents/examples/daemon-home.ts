// Reads the AIWRLD Agent OS desktop app's Home screen and Activity over its local socket. The app must be running on this Mac.
import { connectAgentOs } from "@aiwrld/agents/daemon";

const os = await connectAgentOs(); // reads the socket and token from ~/Library/Application Support/AIWRLD
try {
  const home = await os.homeSummary();
  console.log(`${home.mode} mode on ${home.chain}: today ${home.pnl.today.sol} ${home.unit}, ${home.positions.open} open`);

  const status = await os.engineStatus();
  console.log("engine", status.running ? "running" : "stopped", "with", status.strategy);

  const { items } = await os.activity({ limit: 5 });
  for (const a of items) console.log(new Date(a.at).toISOString(), a.kind, a.title);

  const token = await os.officialToken();
  console.log("$AIWRLD", token.priceUsd ?? "n/a", token.error ?? "");

  const off = await os.subscribe(["activity."], (e) => console.log("event", e.event));
  setTimeout(() => {
    off();
    os.close();
  }, 10_000);
} catch (error) {
  os.close();
  throw error;
}
