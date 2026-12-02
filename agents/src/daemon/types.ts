/**
 * Shapes the AIWRLD Agent OS daemon answers with, for the methods this client wraps. Times are Unix milliseconds; amounts are in
 * the trading chain's coin (SOL, or BNB on BNB Chain) unless the name says USD. Fields the daemon may add later are kept, so every
 * shape allows more keys.
 *
 * @module
 */

export type Mode = "paper" | "live";
export type Lane = "fresh" | "momentum" | "bonding" | "copy" | "watch";

/** A coin the engine watches. */
export interface TokenSnap {
  mint: string;
  symbol: string;
  name: string;
  image?: string;
  creator: string;
  createdAt: number;
  ageSec: number;
  pool: string;
  bonded: boolean;
  /** 0 to 100: progress to migration. */
  bondingPct: number;
  priceSol: number;
  mcapSol: number;
  mcapUsd: number;
  vol: { m1: number; m5: number; total: number };
  txns: { buysM1: number; sellsM1: number; buysM5: number; sellsM5: number; total: number };
  fees: { totalSol: number; m1: number; m5: number; ratePct: number; growth: number };
  devPct?: number;
  top10Pct?: number;
  bundlePct?: number;
  sniperPct?: number;
  socials: { twitter?: string; telegram?: string; website?: string };
  segments: string[];
  /** 0 to 100. */
  hype: number;
  /** 0 to 100: the engine's entry score. */
  score: number;
  lane: Lane;
  flags: string[];
  stage?: "new" | "bonding" | "migrated";
  updatedAt: number;
  [key: string]: unknown;
}

/** Why the engine acted. */
export interface Decision {
  id: string;
  at: number;
  mint: string;
  symbol: string;
  action: "enter" | "skip" | "clip" | "exit" | "rotate" | "hold" | "extend";
  lane: Lane;
  score: number;
  reasons: string[];
  signals: Record<string, number | string | boolean>;
  ms: number;
  [key: string]: unknown;
}

export interface Fill {
  id: string;
  at: number;
  side: "buy" | "sell";
  sol: number;
  tokens: number;
  priceSol: number;
  feeSol: number;
  slipPct: number;
  reason: string;
  /** Live fills only. */
  sig?: string;
  [key: string]: unknown;
}

export interface Position {
  id: string;
  mint: string;
  symbol: string;
  name: string;
  mode: Mode;
  lane: Lane;
  status: "open" | "closed";
  openedAt: number;
  closedAt?: number;
  sizeSol: number;
  tokens: number;
  avgEntry: number;
  priceSol: number;
  valueSol: number;
  realizedSol: number;
  pnlSol: number;
  pnlPct: number;
  peakPct: number;
  state: string;
  fills: Fill[];
  exitReason?: string;
  [key: string]: unknown;
}

export interface Portfolio {
  mode: Mode;
  startSol: number;
  cashSol: number;
  equitySol: number;
  equityUsd: number;
  solUsd: number;
  open: number;
  trades: number;
  wins: number;
  losses: number;
  winRate: number;
  realizedSol: number;
  feesSol: number;
  updatedAt: number;
  [key: string]: unknown;
}

export interface EquityPoint {
  at: number;
  equitySol: number;
}

export interface EngineStatus {
  running: boolean;
  mode: Mode;
  strategy: string;
  tracked: number;
  [key: string]: unknown;
}

export interface Strategy {
  id: string;
  name: string;
  description: string;
  params: Record<string, number | string | boolean>;
}

export type ActivityKind = "trade" | "launch" | "approval" | "vault" | "agent" | "alert";

export interface ActivityItem {
  id: string;
  at: number;
  kind: ActivityKind;
  title: string;
  body: string;
  ref: { type: string; id: string } | null;
  data: Record<string, unknown>;
}

export interface ActivityPage {
  items: ActivityItem[];
  /** Pass back as `before` for the next, older page. `null` at the end. */
  next: string | null;
}

export interface PnlWindow {
  sol: number;
  usd: number | null;
  trades: number;
  wins: number;
  since: number;
}

export interface HomeSummary {
  at: number;
  mode: Mode;
  chain: string;
  unit: string;
  solUsd: number | null;
  pnl: { today: PnlWindow; d7: PnlWindow };
  positions: { open: number; valueSol: number; valueUsd: number | null; unrealizedSol: number };
  agent: { state: string; detail: string; trader: "running" | "stopped" | "off"; strategy: string | null; llm: boolean; pendingApprovals: number };
  wallet: { role: string; address: string; sol: number; balanceAt: number } | null;
  [key: string]: unknown;
}

/** The $AIWRLD widget. It never fails: a problem is in `error`. */
export interface OfficialTokenView {
  chain: string;
  mint: string;
  symbol: string;
  name: string;
  image: string | null;
  priceUsd: number | null;
  mcapUsd: number | null;
  liquidityUsd: number | null;
  change24hPct: number | null;
  volume24hUsd: number | null;
  holders: number | null;
  source: "relay" | "engine" | "none";
  stale: boolean;
  error: string | null;
  links: { explorer: string; chart: string };
  ts: number;
}

/** A relay-priced paper account on one chain. */
export interface PaperAccount {
  chain: string;
  [key: string]: unknown;
}

export interface PaperPosition {
  id: string;
  chain: string;
  mint: string;
  status?: string;
  [key: string]: unknown;
}

/** A pushed event, after `subscribe`. */
export interface DaemonEvent<T = unknown> {
  event: string;
  data: T;
  ts: number;
  seq: number;
}
