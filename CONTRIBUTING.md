# Contributing

Thanks for helping. Issues and pull requests are welcome at [github.com/aiwrldxyz/SDK](https://github.com/aiwrldxyz/SDK).

## Setup

```bash
npm install
npm run typecheck
npm test
npm run build
```

Node 20 or newer. The repo is an npm workspace with three packages: `data` (the base), `launch` and `agents`. Tests run against every package's sources, so nothing has to be built first; the build runs in that order, since `launch` and `agents` compile against `data`'s types.

| Script (root or package) | What it runs |
| --- | --- |
| `npm test` | Unit tests with vitest. No network and no keys: a fake `fetch`, a fake WebSocket and a fake daemon socket |
| `npm run typecheck` | `tsc` over `src`, `test` and `examples` |
| `npm run build` | Compiles each package to `dist/` |

Run one package's scripts with `npm run test -w agents`, and so on.

## Guidelines

- **Use only public routes.** The SDK wraps the API's public reads and public write flows. Nothing internal or privileged belongs here.
- **No platform contract addresses in code.** EVM contracts are read at runtime from `GET /api/evm/config` and the factory. Third-party addresses (DEX pool managers and quoters, venue programs, well-known mints) are fine.
- **Keys stay with the caller.** The SDK never holds, derives or sends a private key. A transaction built by the API is checked before it's signed (at least its fee payer), and anything unexpected is refused with `AiwrldTransactionMismatchError`.
- **Agents are safe by default.** New `sign` tools must report their spend; the guard's paper mode and confirm hook must stay in front of every signature. The daemon client only sends read and paper methods unless the caller opts in.
- **Assume no server limits.** Don't hard-code rate limits; honour `Retry-After`.
- **Keep it lean.** `@aiwrld/data` depends on `viem` only; `@aiwrld/launch` adds `@solana/web3.js` and `@noble/curves`; `@aiwrld/agents` imports no model provider's library. A new dependency needs a strong reason.
- **Test every module with a mocked `fetch`** (`test/helpers.ts`: `fakeApi`, `reply`) and assert on the exact path and body sent.
- **Write JSDoc** on everything exported, with units (base units or whole units, seconds or milliseconds).
- **Stay compatible.** Don't break an exported name or signature in a minor version: deprecate it, and list it in the package's `CHANGELOG.md`.
- **Make no promises.** Docs and examples must never suggest returns or price outcomes.

## Pull requests

1. Branch from `main`.
2. Add or update tests and docs alongside the code.
3. Run `npm run typecheck && npm test && npm run build` at the root.
4. Describe the change in the package's `CHANGELOG.md`.

## Security

Please don't open a public issue for a vulnerability. See [SECURITY.md](SECURITY.md).
