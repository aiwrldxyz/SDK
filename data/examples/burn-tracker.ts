// The $AIWRLD buy back and burn: supply burned, the next run, and the latest burns.
import { createAiwrldClient } from "@aiwrld/data";
import { formatDuration, formatTokens } from "@aiwrld/data/utils";

const aiwrld = createAiwrldClient();
const [overview, next] = await Promise.all([aiwrld.sol.burn.overview(), aiwrld.sol.burn.next()]);

if (overview.status === "not_configured") {
  console.log("The burn isn't running yet.");
  process.exit(0);
}
console.log(`${overview.symbol}: ${formatTokens(overview.burned)} burned (${overview.burnedPct?.toFixed(3)}% of supply), status ${overview.status}`);
if (next.nextAt) console.log("Next burn in", formatDuration((next.nextAt - next.now) / 1000));

for (const e of await aiwrld.sol.burn.iterateEvents(25).take(10)) console.log(new Date(e.time).toISOString(), formatTokens(e.amount), e.solscan);
