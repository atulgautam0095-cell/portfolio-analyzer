import { Injectable, computed, effect, signal } from '@angular/core';
import {
  Holding,
  InvestmentProfile,
  LiveQuote,
  MarketContext,
  Objective,
  PortfolioConstraints,
  RiskTolerance,
  TimeHorizon,
} from '../models/portfolio.models';

const STORAGE_KEY = 'portfolio-analyzer:v2';

interface PersistedState {
  holdings: Holding[];
  profile: InvestmentProfile;
  constraints: PortfolioConstraints;
  apiKey: string;
}

const DEFAULT_STATE: PersistedState = {
  holdings: [],
  profile: {
    market: 'India (NSE/BSE)',
    horizon: '3-7 yrs',
    riskTolerance: 'Moderate',
    objective: 'Growth',
  },
  constraints: {
    cashAllocationPct: 5,
    benchmark: 'Nifty 50',
    sectorsToAvoid: [],
    sectorsToEmphasize: [],
  },
  apiKey: '',
};

/**
 * Single source of truth for holdings, profile, constraints, live quotes, and the
 * Twelve Data API key. Everything is a signal so components can react without
 * manual subscriptions. State is persisted to localStorage — this is a real,
 * locally-run app (not a sandboxed preview), so browser storage is appropriate
 * here and keeps your portfolio saved between sessions.
 */
@Injectable({ providedIn: 'root' })
export class PortfolioStoreService {
  readonly holdings = signal<Holding[]>([]);
  readonly profile = signal<InvestmentProfile>(DEFAULT_STATE.profile);
  readonly constraints = signal<PortfolioConstraints>(DEFAULT_STATE.constraints);
  readonly apiKey = signal<string>('');

  /** ticker -> latest live quote fetched from Twelve Data */
  readonly liveQuotes = signal<Record<string, LiveQuote | null>>({});

  readonly totalValue = computed(() =>
    this.holdings().reduce((sum, h) => sum + this.marketValue(h), 0)
  );

  constructor() {
    this.loadFromStorage();

    // Persist on any change (debounced via microtask through the effect scheduler).
    effect(() => {
      const state: PersistedState = {
        holdings: this.holdings(),
        profile: this.profile(),
        constraints: this.constraints(),
        apiKey: this.apiKey(),
      };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch {
        // localStorage may be unavailable (private browsing) — fail silently.
      }
    });
  }

  private loadFromStorage(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed: PersistedState = JSON.parse(raw);
      this.holdings.set(parsed.holdings ?? []);
      this.profile.set(parsed.profile ?? DEFAULT_STATE.profile);
      this.constraints.set(parsed.constraints ?? DEFAULT_STATE.constraints);
      this.apiKey.set(parsed.apiKey ?? '');
    } catch {
      // Corrupt/absent storage — start fresh.
    }
  }

  /** Current market value for a holding: live price if we have one, else avg cost. */
  marketValue(h: Holding): number {
    const price = this.liveQuotes()[h.ticker]?.close;
    const p = price ? parseFloat(price) : h.avgCost;
    return h.quantity * (isNaN(p) ? h.avgCost : p);
  }

  addHolding(h: Holding): void {
    this.holdings.update((list) => [...list, h]);
  }

  updateHolding(index: number, h: Holding): void {
    this.holdings.update((list) => list.map((existing, i) => (i === index ? h : existing)));
  }

  removeHolding(index: number): void {
    this.holdings.update((list) => list.filter((_, i) => i !== index));
  }

  replaceHoldings(list: Holding[]): void {
    this.holdings.set(list);
  }

  setProfile(p: Partial<InvestmentProfile>): void {
    this.profile.update((current) => ({ ...current, ...p }));
  }

  setConstraints(c: Partial<PortfolioConstraints>): void {
    this.constraints.update((current) => ({ ...current, ...c }));
  }

  setApiKey(key: string): void {
    this.apiKey.set(key.trim());
  }

  setLiveQuotes(map: Record<string, LiveQuote | null>): void {
    this.liveQuotes.update((current) => ({ ...current, ...map }));
  }
}
