export type MarketCapTier = 'Large' | 'Mid' | 'Small';
export type HoldingBucket = 'Core Anchor' | 'Growth Driver' | 'Defensive/Income' | 'High-Risk/Speculative';

export interface Holding {
  ticker: string;          // display ticker, e.g. RELIANCE, AAPL
  symbol?: string;         // symbol to query the market-data API with, defaults to ticker
  exchange?: string;       // e.g. NSE, BSE, NASDAQ — required for non-US symbols on Twelve Data
  sector: string;
  marketCap: MarketCapTier;
  quantity: number;
  avgCost: number;         // average cost per share, in portfolio currency
  peRatio?: number;
  dividendYieldPct?: number;
  beta?: number;

  // derived / live fields (not persisted from form, computed at runtime)
  livePrice?: number;
  dayChangePct?: number;
  value?: number;          // quantity * (livePrice ?? avgCost)
  weightPct?: number;
  unrealizedPnl?: number;
  unrealizedPnlPct?: number;
}

export type MarketContext = 'India (NSE/BSE)' | 'US (S&P/Nasdaq)' | 'Global/Mixed';
export type RiskTolerance = 'Conservative' | 'Moderate' | 'Aggressive';
export type TimeHorizon = '<3 yrs' | '3-7 yrs' | '7+ yrs';
export type Objective = 'Growth' | 'Income/Dividends' | 'Capital Preservation' | 'Blend';

export interface InvestmentProfile {
  market: MarketContext;
  horizon: TimeHorizon;
  riskTolerance: RiskTolerance;
  objective: Objective;
}

export interface PortfolioConstraints {
  cashAllocationPct: number;
  benchmark: string;
  sectorsToAvoid: string[];
  sectorsToEmphasize: string[];
}

export interface ConcentrationFlag {
  type: 'Single Stock' | 'Sector' | 'Market Cap Tier';
  label: string;
  weightPct: number;
  severity: 'Warning' | 'High';
}

export interface RebalanceAction {
  ticker: string;
  action: 'Trim' | 'Add' | 'Hold' | 'Diversify Away';
  reason: string;
}

export interface AnalysisResult {
  totalValue: number;
  holdingsWithWeights: Holding[];
  sectorBreakdown: { sector: string; weightPct: number }[];
  marketCapBreakdown: { tier: MarketCapTier; weightPct: number }[];
  concentrationFlags: ConcentrationFlag[];
  bucketed: Record<HoldingBucket, Holding[]>;
  riskScore: number;
  avgPE: number | null;
  avgDividendYield: number | null;
  rebalanceActions: RebalanceAction[];
  totalUnrealizedPnl: number;
  totalUnrealizedPnlPct: number;
}

/** Shape returned by Twelve Data's /quote endpoint (fields we actually use). */
export interface LiveQuote {
  symbol: string;
  close: string;
  percent_change: string;
  is_market_open: boolean;
  currency?: string;
  name?: string;
}
