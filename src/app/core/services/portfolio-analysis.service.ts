import { Injectable } from '@angular/core';
import {
  AnalysisResult,
  ConcentrationFlag,
  Holding,
  HoldingBucket,
  InvestmentProfile,
  LiveQuote,
  MarketCapTier,
  PortfolioConstraints,
  RebalanceAction,
} from '../models/portfolio.models';

@Injectable({ providedIn: 'root' })
export class PortfolioAnalysisService {
  analyze(
    rawHoldings: Holding[],
    liveQuotes: Record<string, LiveQuote | null>,
    profile: InvestmentProfile,
    constraints: PortfolioConstraints
  ): AnalysisResult {
    const enriched = rawHoldings.map((h) => this.enrich(h, liveQuotes[h.ticker]));
    const totalValue = enriched.reduce((sum, h) => sum + (h.value || 0), 0) || 1;

    const holdingsWithWeights: Holding[] = enriched.map((h) => ({
      ...h,
      weightPct: +(((h.value || 0) / totalValue) * 100).toFixed(2),
    }));

    const sectorBreakdown = this.groupWeights(holdingsWithWeights, (h) => h.sector);
    const marketCapBreakdown = this.groupWeights(holdingsWithWeights, (h) => h.marketCap).map(
      (r) => ({ tier: r.sector as MarketCapTier, weightPct: r.weightPct })
    );

    const concentrationFlags = this.detectConcentrationRisk(
      holdingsWithWeights,
      sectorBreakdown,
      marketCapBreakdown
    );

    const bucketed = this.bucketHoldings(holdingsWithWeights);
    const riskScore = this.computeRiskScore(holdingsWithWeights, profile);

    const pes = holdingsWithWeights.filter((h) => h.peRatio && h.peRatio > 0).map((h) => h.peRatio!);
    const avgPE = pes.length ? +(pes.reduce((a, b) => a + b, 0) / pes.length).toFixed(1) : null;

    const divs = holdingsWithWeights
      .filter((h) => h.dividendYieldPct !== undefined)
      .map((h) => h.dividendYieldPct!);
    const avgDividendYield = divs.length
      ? +(divs.reduce((a, b) => a + b, 0) / divs.length).toFixed(2)
      : null;

    const rebalanceActions = this.buildRebalanceActions(
      holdingsWithWeights,
      concentrationFlags,
      profile,
      constraints
    );

    const totalCost = holdingsWithWeights.reduce((s, h) => s + h.quantity * h.avgCost, 0) || 1;
    const totalUnrealizedPnl = totalValue - totalCost;
    const totalUnrealizedPnlPct = +((totalUnrealizedPnl / totalCost) * 100).toFixed(2);

    return {
      totalValue,
      holdingsWithWeights,
      sectorBreakdown,
      marketCapBreakdown,
      concentrationFlags,
      bucketed,
      riskScore,
      avgPE,
      avgDividendYield,
      rebalanceActions,
      totalUnrealizedPnl,
      totalUnrealizedPnlPct,
    };
  }

  /** Attach live price / value / P&L to a holding, falling back to avg cost. */
  private enrich(h: Holding, quote: LiveQuote | null | undefined): Holding {
    const livePrice = quote?.close ? parseFloat(quote.close) : undefined;
    const dayChangePct = quote?.percent_change ? parseFloat(quote.percent_change) : undefined;
    const price = livePrice && !isNaN(livePrice) ? livePrice : h.avgCost;
    const value = h.quantity * price;
    const cost = h.quantity * h.avgCost;
    const unrealizedPnl = value - cost;
    const unrealizedPnlPct = cost ? +((unrealizedPnl / cost) * 100).toFixed(2) : 0;

    return { ...h, livePrice, dayChangePct, value, unrealizedPnl, unrealizedPnlPct };
  }

  private groupWeights(
    holdings: Holding[],
    keyFn: (h: Holding) => string
  ): { sector: string; weightPct: number }[] {
    const map = new Map<string, number>();
    for (const h of holdings) {
      const key = keyFn(h) || 'Unclassified';
      map.set(key, (map.get(key) || 0) + (h.weightPct || 0));
    }
    return Array.from(map.entries())
      .map(([sector, weightPct]) => ({ sector, weightPct: +weightPct.toFixed(2) }))
      .sort((a, b) => b.weightPct - a.weightPct);
  }

  private detectConcentrationRisk(
    holdings: Holding[],
    sectorBreakdown: { sector: string; weightPct: number }[],
    marketCapBreakdown: { tier: MarketCapTier; weightPct: number }[]
  ): ConcentrationFlag[] {
    const flags: ConcentrationFlag[] = [];

    for (const h of holdings) {
      if ((h.weightPct || 0) > 15) {
        flags.push({
          type: 'Single Stock',
          label: h.ticker,
          weightPct: h.weightPct!,
          severity: h.weightPct! > 25 ? 'High' : 'Warning',
        });
      }
    }
    for (const s of sectorBreakdown) {
      if (s.weightPct > 30) {
        flags.push({
          type: 'Sector',
          label: s.sector,
          weightPct: s.weightPct,
          severity: s.weightPct > 45 ? 'High' : 'Warning',
        });
      }
    }
    for (const m of marketCapBreakdown) {
      if (m.tier === 'Small' && m.weightPct > 25) {
        flags.push({
          type: 'Market Cap Tier',
          label: 'Small-Cap',
          weightPct: m.weightPct,
          severity: m.weightPct > 40 ? 'High' : 'Warning',
        });
      }
    }
    return flags;
  }

  private bucketHoldings(holdings: Holding[]): Record<HoldingBucket, Holding[]> {
    const result: Record<HoldingBucket, Holding[]> = {
      'Core Anchor': [],
      'Growth Driver': [],
      'Defensive/Income': [],
      'High-Risk/Speculative': [],
    };
    for (const h of holdings) {
      const beta = h.beta ?? 1;
      const div = h.dividendYieldPct ?? 0;
      if (h.marketCap === 'Small' && (beta > 1.3 || div === 0)) {
        result['High-Risk/Speculative'].push(h);
      } else if (div >= 2) {
        result['Defensive/Income'].push(h);
      } else if (h.marketCap === 'Large' && beta <= 1.1) {
        result['Core Anchor'].push(h);
      } else {
        result['Growth Driver'].push(h);
      }
    }
    return result;
  }

  private computeRiskScore(holdings: Holding[], profile: InvestmentProfile): number {
    const avgBeta =
      holdings.reduce((sum, h) => sum + (h.beta ?? 1) * (h.weightPct ?? 0), 0) / 100 || 1;
    const smallCapWeight = holdings
      .filter((h) => h.marketCap === 'Small')
      .reduce((s, h) => s + (h.weightPct ?? 0), 0);
    const maxSingle = Math.max(0, ...holdings.map((h) => h.weightPct ?? 0));

    let score = avgBeta * 35 + smallCapWeight * 0.5 + maxSingle * 0.6;
    if (profile.riskTolerance === 'Aggressive') score *= 0.95;
    return Math.max(0, Math.min(100, +score.toFixed(1)));
  }

  private buildRebalanceActions(
    holdings: Holding[],
    flags: ConcentrationFlag[],
    profile: InvestmentProfile,
    constraints: PortfolioConstraints
  ): RebalanceAction[] {
    const actions: RebalanceAction[] = [];

    for (const f of flags.filter((x) => x.type === 'Single Stock')) {
      actions.push({
        ticker: f.label,
        action: 'Trim',
        reason: `Position is ${f.weightPct}% of portfolio, above the 15% single-stock concentration threshold.`,
      });
    }
    for (const h of holdings) {
      if (constraints.sectorsToAvoid?.includes(h.sector)) {
        actions.push({
          ticker: h.ticker,
          action: 'Diversify Away',
          reason: `Held in "${h.sector}", a sector you flagged to avoid.`,
        });
      }
    }
    if (profile.riskTolerance === 'Conservative') {
      for (const h of holdings) {
        if (h.marketCap === 'Small' && (h.weightPct ?? 0) > 5) {
          actions.push({
            ticker: h.ticker,
            action: 'Trim',
            reason: 'Small-cap exposure exceeds a conservative risk profile at this position size.',
          });
        }
      }
    }
    if (profile.objective === 'Income/Dividends') {
      for (const h of holdings) {
        if ((h.dividendYieldPct ?? 0) === 0 && (h.weightPct ?? 0) > 10) {
          actions.push({
            ticker: h.ticker,
            action: 'Hold',
            reason: 'Non-dividend payer at meaningful weight — fine for total return, but contributes nothing to income objective.',
          });
        }
      }
    }
    if (actions.length === 0) {
      actions.push({
        ticker: '—',
        action: 'Hold',
        reason: 'No material concentration or profile-mismatch flags detected at current weights.',
      });
    }
    return actions;
  }

  parseCsv(csvText: string): Holding[] {
    const lines = csvText.trim().split('\n').filter((l) => l.trim().length);
    const [, ...rows] = lines;
    return rows.map((row) => {
      const [ticker, symbol, exchange, sector, marketCap, quantity, avgCost, peRatio, dividendYieldPct, beta] =
        row.split(',').map((c) => c.trim());
      return {
        ticker,
        symbol: symbol || ticker,
        exchange: exchange || undefined,
        sector: sector || 'Unclassified',
        marketCap: (marketCap as MarketCapTier) || 'Large',
        quantity: parseFloat(quantity) || 0,
        avgCost: parseFloat(avgCost) || 0,
        peRatio: peRatio ? parseFloat(peRatio) : undefined,
        dividendYieldPct: dividendYieldPct ? parseFloat(dividendYieldPct) : undefined,
        beta: beta ? parseFloat(beta) : undefined,
      };
    });
  }

  toCsv(holdings: Holding[]): string {
    const header = 'ticker,symbol,exchange,sector,marketCap,quantity,avgCost,peRatio,dividendYieldPct,beta';
    const rows = holdings.map((h) =>
      [
        h.ticker,
        h.symbol ?? h.ticker,
        h.exchange ?? '',
        h.sector,
        h.marketCap,
        h.quantity,
        h.avgCost,
        h.peRatio ?? '',
        h.dividendYieldPct ?? '',
        h.beta ?? '',
      ].join(',')
    );
    return [header, ...rows].join('\n');
  }
}
