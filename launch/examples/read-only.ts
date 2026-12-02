// Reads only: no wallet, no key, nothing spent.
import { createAiwrldEvm } from "@aiwrld/launch/evm";
import { createAiwrldSolana, METEORA_QUOTES } from "@aiwrld/launch/solana";

const base = createAiwrldEvm({ chain: "base" });
const cfg = await base.getConfig();
console.log("Base: default graduation target", cfg.defaultTarget, "wei, launch fee", cfg.launchFee);

const sol = createAiwrldSolana();
const { items } = await sol.getTokens({ stages: "new,graduating,migrated", sort: "volume" });
for (const coin of items.slice(0, 5)) console.log(coin.symbol, coin.address);
console.log(Object.keys(METEORA_QUOTES).length, "quote coins a Meteora launch can pair with");
