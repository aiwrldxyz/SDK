// The HTTP knobs: retries with backoff, a cache, request ids and logging hooks, timeouts, cancellation and typed errors.
import { createAiwrldClient, isAiwrldError, MemoryCache, AiwrldApiError, AiwrldTimeoutError } from "@aiwrld/data";

const aiwrld = createAiwrldClient({
  retry: { retries: 3, minDelayMs: 300, maxDelayMs: 5_000 },
  cache: new MemoryCache({ ttlMs: 10_000, maxEntries: 500 }),
  timeoutMs: 10_000,
  onResponse: (e) => console.log(`${e.method} ${e.url} → ${e.status ?? "error"} in ${e.durationMs} ms${e.cached ? " (cache)" : ""} [${e.requestId}]`),
});

await aiwrld.sol.config();
await aiwrld.sol.config(); // served from the cache

// cancel a slow request
const ctrl = new AbortController();
setTimeout(() => ctrl.abort(), 50);
await aiwrld.market.stats({ signal: ctrl.signal }).catch((e) => console.log("aborted:", isAiwrldError(e, "aborted")));

try {
  await aiwrld.sol.tokens.get("11111111111111111111111111111111");
} catch (error) {
  if (error instanceof AiwrldApiError) console.log(`API said ${error.status} ${error.code}, request ${error.requestId}`);
  else if (error instanceof AiwrldTimeoutError) console.log("timed out");
  else throw error;
}

// or for "maybe there's nothing": find() returns null on a 404
console.log(await aiwrld.sol.tokens.find("11111111111111111111111111111111"));
