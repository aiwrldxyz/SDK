/**
 * Trading and launching tools over `@aiwrld/launch`. Quotes are `read`; buys, sells and launches are `sign`: they move real money,
 * so the policy guard never runs them in paper mode and asks your confirm hook first in live mode. Each `sign` tool reports what it
 * would spend, for the guard's caps.
 *
 * Amounts are whole units (0.5 SOL, 1,000 tokens) so a model can't slip a decimal place on base units.
 *
 * @module
 */
import type { AiwrldEvm, AiwrldSolana } from "@aiwrld/launch";
import { parseUnits } from "@aiwrld/data/utils";
import { AiwrldInputError } from "@aiwrld/data/errors";
import { SOLANA_TOKEN_DECIMALS } from "@aiwrld/launch/solana";

import { defineTool, type AnyAgentTool } from "./types.js";

const SOL_ADDRESS = "^[1-9A-HJ-NP-Za-km-z]{32,44}$";
const EVM_ADDRESS = "^0x[0-9a-fA-F]{40}$";
const DECIMAL = "^[0-9]+(\\.[0-9]+)?$";

const json = <T>(v: T): T => JSON.parse(JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? x.toString() : x))) as T;

export interface LaunchToolsOptions {
  /** Solana launches and trades, signed by its signer. */
  solana?: AiwrldSolana;
  /** Direct EVM trading, one client per chain, each with a wallet client. */
  evm?: Partial<Record<string, AiwrldEvm>>;
  /** Default slippage in bps when the model gives none. Default 300. */
  defaultSlippageBps?: number;
}

/** Quote, buy, sell and launch tools for the clients you pass. A client left out leaves its tools out. */
export function createLaunchTools(opts: LaunchToolsOptions): AnyAgentTool[] {
  const tools: AnyAgentTool[] = [];
  const slip = opts.defaultSlippageBps ?? 300;
  const sol = opts.solana;

  if (sol) {
    tools.push(
      defineTool({
        name: "aiwrld_solana_quote",
        kind: "read",
        description: "Quote a Solana buy or sell on any coin, launched on AIWRLD or not, without trading. Buy: amount is SOL in. Sell: amount is whole tokens in.",
        inputSchema: {
          type: "object",
          additionalProperties: false,
          required: ["mint", "side", "amount"],
          properties: {
            mint: { type: "string", description: "The coin's Solana mint.", pattern: SOL_ADDRESS },
            side: { type: "string", description: "buy or sell.", enum: ["buy", "sell"] },
            amount: { type: "string", description: "Buy: SOL in, like \"0.25\". Sell: whole tokens in, like \"15000\".", pattern: DECIMAL },
            slippageBps: { type: "integer", description: "10 to 5,000. Default 300.", minimum: 10, maximum: 5000 },
          },
        },
        handler: async (i: { mint: string; side: "buy" | "sell"; amount: string; slippageBps?: number }) =>
          json(await sol.marketQuote(i.mint, i.side, parseUnits(i.amount, i.side === "buy" ? 9 : SOLANA_TOKEN_DECIMALS), i.slippageBps ?? slip)),
      }),
      defineTool({
        name: "aiwrld_solana_buy",
        kind: "sign",
        description:
          "Buy a Solana coin with SOL from the agent's wallet. It routes through the coin's own venue while it is on the AIWRLD curve, else through Jupiter. Spends real SOL; needs the owner's confirmation.",
        inputSchema: {
          type: "object",
          additionalProperties: false,
          required: ["mint", "amountSol"],
          properties: {
            mint: { type: "string", description: "The coin's Solana mint.", pattern: SOL_ADDRESS },
            amountSol: { type: "number", description: "SOL to spend, like 0.1.", exclusiveMinimum: 0, maximum: 1000 },
            slippageBps: { type: "integer", description: "10 to 5,000. Default 300.", minimum: 10, maximum: 5000 },
          },
        },
        spend: (i: { amountSol: number }) => ({ amount: i.amountSol, unit: "SOL" }),
        handler: async (i: { mint: string; amountSol: number; slippageBps?: number }) =>
          json(await sol.swap({ mint: i.mint, side: "buy", amount: parseUnits(i.amountSol, 9), slippageBps: i.slippageBps ?? slip })),
      }),
      defineTool({
        name: "aiwrld_solana_sell",
        kind: "sign",
        description: "Sell a Solana coin for SOL from the agent's wallet. Amount is whole tokens. Signs a real transaction; needs the owner's confirmation.",
        inputSchema: {
          type: "object",
          additionalProperties: false,
          required: ["mint", "amountTokens"],
          properties: {
            mint: { type: "string", description: "The coin's Solana mint.", pattern: SOL_ADDRESS },
            amountTokens: { type: "string", description: "Whole tokens to sell, like \"15000\".", pattern: DECIMAL },
            slippageBps: { type: "integer", description: "10 to 5,000. Default 300.", minimum: 10, maximum: 5000 },
          },
        },
        spend: () => null,
        handler: async (i: { mint: string; amountTokens: string; slippageBps?: number }) =>
          json(await sol.swap({ mint: i.mint, side: "sell", amount: parseUnits(i.amountTokens, SOLANA_TOKEN_DECIMALS), slippageBps: i.slippageBps ?? slip })),
      }),
      defineTool({
        name: "aiwrld_solana_launch",
        kind: "sign",
        description:
          "Launch a new coin on Solana through AIWRLD (Pump.fun by default, or Raydium LaunchLab or Meteora), with an optional dev buy in the same transaction. Fees go to the launcher. Spends real SOL; needs the owner's confirmation.",
        inputSchema: {
          type: "object",
          additionalProperties: false,
          required: ["name", "symbol"],
          properties: {
            name: { type: "string", description: "The coin's name.", minLength: 1, maxLength: 32 },
            symbol: { type: "string", description: "The ticker, without $.", minLength: 1, maxLength: 10, pattern: "^[A-Za-z0-9]+$" },
            description: { type: "string", description: "A short description.", maxLength: 500 },
            logo: { type: "string", description: "An https or ipfs:// image URL.", pattern: "^(https|ipfs)://" },
            venue: { type: "string", description: "pump (default), raydium or meteora.", enum: ["pump", "raydium", "meteora"] },
            devBuySol: { type: "number", description: "SOL for the dev buy in the launch. Default none.", minimum: 0, maximum: 1000 },
            website: { type: "string", description: "The coin's website.", pattern: "^https://" },
            twitter: { type: "string", description: "The coin's X account or post link.", maxLength: 200 },
            telegram: { type: "string", description: "The coin's Telegram link.", pattern: "^https://" },
          },
        },
        spend: (i: { devBuySol?: number }) => ({ amount: i.devBuySol ?? 0, unit: "SOL" }),
        handler: async (i: { name: string; symbol: string; description?: string; logo?: string; venue?: "pump" | "raydium" | "meteora"; devBuySol?: number; website?: string; twitter?: string; telegram?: string }) => {
          const out = await sol.launch({
            name: i.name,
            symbol: i.symbol,
            description: i.description,
            logo: i.logo,
            venue: i.venue,
            firstBuyLamports: i.devBuySol ? parseUnits(i.devBuySol, 9) : undefined,
            socials: { website: i.website, twitter: i.twitter, telegram: i.telegram },
          });
          return { mint: out.mint, pool: out.pool, signatures: out.signatures };
        },
      }),
    );
  }

  const evm = Object.entries(opts.evm ?? {}).filter((e): e is [string, AiwrldEvm] => !!e[1]);
  if (evm.length) {
    const chains = evm.map(([k]) => k);
    const pick = (chain: string) => {
      const c = opts.evm?.[chain];
      if (!c) throw new AiwrldInputError(`No EVM client for ${chain}. Use one of ${chains.join(", ")}.`);
      return c;
    };
    tools.push(
      defineTool({
        name: "aiwrld_evm_quote",
        kind: "read",
        description: "Quote a buy or sell of an AIWRLD coin on an EVM chain, tax and any anti-sniper fee included. Buy: amount is the native coin in. Sell: amount is whole tokens in.",
        inputSchema: {
          type: "object",
          additionalProperties: false,
          required: ["chain", "token", "side", "amount"],
          properties: {
            chain: { type: "string", description: "The chain key.", enum: chains },
            token: { type: "string", description: "The coin's 0x address.", pattern: EVM_ADDRESS },
            side: { type: "string", description: "buy or sell.", enum: ["buy", "sell"] },
            amount: { type: "string", description: "Buy: native coin in, like \"0.05\". Sell: whole tokens in.", pattern: DECIMAL },
          },
        },
        handler: async (i: { chain: string; token: `0x${string}`; side: "buy" | "sell"; amount: string }) => {
          const c = pick(i.chain);
          const raw = parseUnits(i.amount, 18);
          return json(i.side === "buy" ? await c.quoteBuy(i.token, raw) : await c.quoteSell(i.token, raw));
        },
      }),
      defineTool({
        name: "aiwrld_evm_buy",
        kind: "sign",
        description: "Buy an AIWRLD coin on an EVM chain with the native coin, through the platform's router. Spends real money; needs the owner's confirmation.",
        inputSchema: {
          type: "object",
          additionalProperties: false,
          required: ["chain", "token", "amount"],
          properties: {
            chain: { type: "string", description: "The chain key.", enum: chains },
            token: { type: "string", description: "The coin's 0x address.", pattern: EVM_ADDRESS },
            amount: { type: "string", description: "Native coin to spend, like \"0.05\".", pattern: DECIMAL },
            slippageBps: { type: "integer", description: "Default 300.", minimum: 10, maximum: 5000 },
          },
        },
        spend: (i: { chain: string; amount: string }) => ({ amount: Number(i.amount), unit: opts.evm?.[i.chain]?.network.native ?? "ETH" }),
        handler: async (i: { chain: string; token: `0x${string}`; amount: string; slippageBps?: number }) => {
          const r = await pick(i.chain).buy({ token: i.token, amountIn: parseUnits(i.amount, 18), slippageBps: i.slippageBps ?? slip });
          return json({ hash: r.hash, amountIn: r.amountIn, amountOut: r.amountOut });
        },
      }),
      defineTool({
        name: "aiwrld_evm_sell",
        kind: "sign",
        description: "Sell an AIWRLD coin on an EVM chain for the native coin. Amount is whole tokens. Signs a real transaction; needs the owner's confirmation.",
        inputSchema: {
          type: "object",
          additionalProperties: false,
          required: ["chain", "token", "amountTokens"],
          properties: {
            chain: { type: "string", description: "The chain key.", enum: chains },
            token: { type: "string", description: "The coin's 0x address.", pattern: EVM_ADDRESS },
            amountTokens: { type: "string", description: "Whole tokens to sell.", pattern: DECIMAL },
            slippageBps: { type: "integer", description: "Default 300.", minimum: 10, maximum: 5000 },
          },
        },
        spend: () => null,
        handler: async (i: { chain: string; token: `0x${string}`; amountTokens: string; slippageBps?: number }) => {
          const r = await pick(i.chain).sell({ token: i.token, amountIn: parseUnits(i.amountTokens, 18), slippageBps: i.slippageBps ?? slip });
          return json({ hash: r.hash, amountIn: r.amountIn, amountOut: r.amountOut });
        },
      }),
    );
  }
  return tools;
}
