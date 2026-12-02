// The site's agent market routes: one coin shape on every chain.
import { createAgentMarketClient } from "@aiwrld/agents/market";

const market = createAgentMarketClient();

const { coins } = await market.trending({ chain: "base", window: "1h", limit: 5 });
for (const c of coins) console.log(c.symbol.padEnd(10), c.priceUsd, c.mcapUsd, c.venue);

const lanes = await market.lanes({ chain: "sol" });
console.log("fresh", lanes.fresh.length, "soon", lanes.soon.length, "graduated", lanes.graduated.length);

const first = coins[0];
if (first) {
  const { candles } = await market.candles(first.mint, { chain: "base", res: "5m", limit: 12 });
  console.log("last hour, 5m closes:", candles.map((k) => k.c).join(" "));
}

const official = await market.official();
console.log(official.symbol, official.mint);
