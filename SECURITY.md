# Security

## Reporting a vulnerability

Please don't open a public issue. Report it privately through the contacts on [aiwrld.xyz](https://aiwrld.xyz), with the package and version, what an attacker could do, and steps to reproduce. We aim to answer within three working days.

## Supported versions

The latest minor version of each package (`@aiwrld/data`, `@aiwrld/launch`, `@aiwrld/agents`) gets security fixes.

## What the SDK does to keep you safe

- **Keys never leave your process.** No package sends, logs or stores a private key. The keystore in `@aiwrld/launch/keystore` writes owner-only files, seals keys with scrypt and AES-256-GCM, and checks every decrypted key against its address.
- **API-built transactions are checked before signing.** A Solana transaction your wallet doesn't pay for, a swap that would accept nothing back, or a multi-chain payment that isn't the one quoted is refused, not signed.
- **Contract addresses come from the platform at runtime**, over HTTPS, and are checked as addresses. Pass `contracts` to pin addresses you have verified yourself.
- **Agents start in paper mode.** The policy guard in `@aiwrld/agents` never runs a signing tool in paper mode, refuses spend over the caps or in a unit without a cap, and needs your confirm hook to say yes before each signature.
- **The Agent OS daemon client stays local.** It speaks only over the app's owner-only Unix socket, reads the access token from the app's folder, and sends only read and paper-trading methods unless you add others.

## Your part

- Use a throwaway wallet with a small balance for anything automated.
- Bring your own RPC for anything serious, and set `maxFeeBps` and slippage deliberately.
- Keep the confirm hook a real human decision for real-money agents.
