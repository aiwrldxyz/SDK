// The launchpad's board across every chain: counts per stage, the top coins by volume, and a walk over every new coin.
import { createAiwrldClient, tokenChain } from "@aiwrld/data";
import { formatPercent, formatUsd } from "@aiwrld/data/utils";

const aiwrld = createAiwrldClient();

const counts = await aiwrld.market.counts();
console.log(`new ${counts.new} · graduating ${counts.graduating} · migrated ${counts.migrated}`, counts.chains);

const { items } = await aiwrld.market.list({ stages: ["new", "graduating", "migrated"], sort: "volume" });
for (const coin of items.slice(0, 10)) {
  const chain = tokenChain(coin);
  console.log(chain.padEnd(10), coin.symbol.padEnd(10), formatUsd(coin.marketCapUsd).padStart(8), formatPercent(coin.change.h24).padStart(8));
}

// every coin launched in the last hour, page by page
const hourAgo = Date.now() - 3_600_000;
let fresh = 0;
for await (const coin of aiwrld.market.iterate({ stages: ["new"], sort: "age" })) {
  if (coin.createdAt < hourAgo) break;
  fresh++;
}
console.log(fresh, "coins launched in the last hour");
