import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

// Tests run against the sources of every package in the repo, so nothing has to be built first.
const alias = [
  { find: /^@aiwrld\/data\/errors$/, replacement: here("../data/src/errors.ts") },
  { find: /^@aiwrld\/data\/perps$/, replacement: here("../data/src/perps/index.ts") },
  { find: /^@aiwrld\/data\/utils$/, replacement: here("../data/src/utils/index.ts") },
  { find: /^@aiwrld\/data\/live$/, replacement: here("../data/src/live/index.ts") },
  { find: /^@aiwrld\/data\/api$/, replacement: here("../data/src/api/index.ts") },
  { find: /^@aiwrld\/data$/, replacement: here("../data/src/index.ts") },
  { find: /^@aiwrld\/launch\/multichain$/, replacement: here("../launch/src/multichain/index.ts") },
  { find: /^@aiwrld\/launch\/keystore$/, replacement: here("../launch/src/keystore/index.ts") },
  { find: /^@aiwrld\/launch\/solana$/, replacement: here("../launch/src/solana/index.ts") },
  { find: /^@aiwrld\/launch\/math$/, replacement: here("../launch/src/math/index.ts") },
  { find: /^@aiwrld\/launch\/evm$/, replacement: here("../launch/src/evm/index.ts") },
  { find: /^@aiwrld\/launch$/, replacement: here("../launch/src/index.ts") },
  { find: /^@aiwrld\/agents\/policy$/, replacement: here("../agents/src/policy/index.ts") },
  { find: /^@aiwrld\/agents\/daemon$/, replacement: here("../agents/src/daemon/index.ts") },
  { find: /^@aiwrld\/agents\/market$/, replacement: here("../agents/src/market/index.ts") },
  { find: /^@aiwrld\/agents\/tools$/, replacement: here("../agents/src/tools/index.ts") },
  { find: /^@aiwrld\/agents$/, replacement: here("../agents/src/index.ts") },
];

export default defineConfig({
  resolve: { alias },
  test: {
    include: ["test/**/*.test.ts"],
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
