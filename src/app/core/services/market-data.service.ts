import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, of, forkJoin } from 'rxjs';
import { Holding, LiveQuote } from '../models/portfolio.models';

/**
 * Wraps Twelve Data's REST API (https://twelvedata.com) for real-time / EOD quotes.
 *
 * Free tier notes (as of the docs at twelvedata.com/pricing):
 * - No credit card required, 800 requests/day, 8/min.
 * - Real-time data is free for US exchanges (NASDAQ/NYSE). Most other exchanges
 *   (e.g. NSE/BSE) return end-of-day data on the free plan rather than live ticks.
 * - The API key is passed as a query param and calls are made directly from the
 *   browser (CORS-enabled) — fine for a personal tool, but never ship a paid key
 *   in a public-facing app; each user should supply their own free key.
 */
@Injectable({ providedIn: 'root' })
export class MarketDataService {
  private readonly baseUrl = 'https://api.twelvedata.com';

  /** Live status flags surfaced to the UI. */
  readonly isFetching = signal(false);
  readonly lastError = signal<string | null>(null);
  readonly lastUpdated = signal<Date | null>(null);

  constructor(private http: HttpClient) {}

  private quoteUrl(symbol: string, exchange: string | undefined, apiKey: string): string {
    const params = new URLSearchParams({ symbol, apikey: apiKey });
    if (exchange) params.set('exchange', exchange);
    return `${this.baseUrl}/quote?${params.toString()}`;
  }

  fetchQuote(symbol: string, exchange: string | undefined, apiKey: string): Observable<LiveQuote | null> {
    return this.http.get<any>(this.quoteUrl(symbol, exchange, apiKey)).pipe(
      catchError(() => of(null))
    );
  }

  /**
   * Fetches quotes for every holding (keyed by the symbol used to query the API)
   * and returns a map of ticker -> LiveQuote. Failures for individual symbols
   * resolve to null rather than failing the whole batch.
   */
  fetchAll(holdings: Holding[], apiKey: string): Observable<Record<string, LiveQuote | null>> {
    if (!apiKey) {
      this.lastError.set('Add a free Twelve Data API key in Settings to pull live prices.');
      return of({});
    }
    if (!holdings.length) return of({});

    this.isFetching.set(true);
    this.lastError.set(null);

    const calls = holdings.map((h) =>
      this.fetchQuote(h.symbol || h.ticker, h.exchange, apiKey)
    );

    return new Observable((subscriber) => {
      forkJoin(calls).subscribe({
        next: (results) => {
          const map: Record<string, LiveQuote | null> = {};
          results.forEach((quote, i) => {
            const h = holdings[i];
            if (quote && !(quote as any).code) {
              map[h.ticker] = quote as LiveQuote;
            } else {
              map[h.ticker] = null;
            }
          });
          this.isFetching.set(false);
          this.lastUpdated.set(new Date());
          const anyFailed = Object.values(map).some((v) => v === null);
          if (anyFailed) {
            this.lastError.set(
              'Some symbols could not be resolved — check ticker/exchange, or you may have hit the free-tier rate limit (8 requests/min).'
            );
          }
          subscriber.next(map);
          subscriber.complete();
        },
        error: () => {
          this.isFetching.set(false);
          this.lastError.set('Could not reach Twelve Data. Check your connection or API key.');
          subscriber.next({});
          subscriber.complete();
        },
      });
    });
  }
}
