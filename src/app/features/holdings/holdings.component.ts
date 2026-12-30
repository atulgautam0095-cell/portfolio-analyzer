import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { PortfolioStoreService } from '../../core/services/portfolio-store.service';
import { MarketDataService } from '../../core/services/market-data.service';
import { PortfolioAnalysisService } from '../../core/services/portfolio-analysis.service';
import { Holding } from '../../core/models/portfolio.models';

@Component({
  selector: 'app-holdings',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './holdings.component.html',
  styleUrls: ['./holdings.component.scss'],
})
export class HoldingsComponent {
  form: FormGroup;
  csvError = '';

  constructor(
    private fb: FormBuilder,
    public store: PortfolioStoreService,
    public marketData: MarketDataService,
    private analysisSvc: PortfolioAnalysisService
  ) {
    this.form = this.fb.group({
      holdings: this.fb.array(
        this.store.holdings().length
          ? this.store.holdings().map((h) => this.newHoldingGroup(h))
          : [this.newHoldingGroup()]
      ),
    });
  }

  get holdingsArray(): FormArray {
    return this.form.get('holdings') as FormArray;
  }

  newHoldingGroup(h?: Partial<Holding>): FormGroup {
    return this.fb.group({
      ticker: [h?.ticker ?? '', Validators.required],
      symbol: [h?.symbol ?? ''],
      exchange: [h?.exchange ?? ''],
      sector: [h?.sector ?? '', Validators.required],
      marketCap: [h?.marketCap ?? 'Large', Validators.required],
      quantity: [h?.quantity ?? 0, [Validators.required, Validators.min(0.0001)]],
      avgCost: [h?.avgCost ?? 0, [Validators.required, Validators.min(0)]],
      peRatio: [h?.peRatio ?? null],
      dividendYieldPct: [h?.dividendYieldPct ?? null],
      beta: [h?.beta ?? 1],
    });
  }

  addHolding(): void {
    this.holdingsArray.push(this.newHoldingGroup());
  }

  removeHolding(i: number): void {
    if (this.holdingsArray.length > 1) this.holdingsArray.removeAt(i);
  }

  /** Persist the form's current values into the shared store. */
  saveToStore(): void {
    const holdings: Holding[] = this.holdingsArray.value.map((h: any) => ({
      ...h,
      symbol: h.symbol || h.ticker,
      exchange: h.exchange || undefined,
      peRatio: h.peRatio ?? undefined,
      dividendYieldPct: h.dividendYieldPct ?? undefined,
      beta: h.beta ?? undefined,
    }));
    this.store.replaceHoldings(holdings);
  }

  refreshPrices(): void {
    this.saveToStore();
    this.marketData.fetchAll(this.store.holdings(), this.store.apiKey()).subscribe((map) => {
      this.store.setLiveQuotes(map);
    });
  }

  onCsvSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = this.analysisSvc.parseCsv(reader.result as string);
        if (!parsed.length) throw new Error('No rows found');
        this.holdingsArray.clear();
        parsed.forEach((h) => this.holdingsArray.push(this.newHoldingGroup(h)));
        this.saveToStore();
        this.csvError = '';
      } catch {
        this.csvError =
          'Could not parse CSV. Expected header: ticker,symbol,exchange,sector,marketCap,quantity,avgCost,peRatio,dividendYieldPct,beta';
      }
    };
    reader.readAsText(file);
    input.value = '';
  }

  downloadCsv(): void {
    this.saveToStore();
    const csv = this.analysisSvc.toCsv(this.store.holdings());
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'holdings.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  marketValue(h: Holding): number {
    return this.store.marketValue(h);
  }

  liveQuoteFor(ticker: string) {
    return this.store.liveQuotes()[ticker];
  }

  dayChangePct(ticker: string): number | null {
    const raw = this.liveQuoteFor(ticker)?.percent_change;
    if (raw === undefined || raw === null) return null;
    const n = parseFloat(raw);
    return isNaN(n) ? null : n;
  }

  pnl(h: Holding): number {
    return this.marketValue(h) - h.quantity * h.avgCost;
  }

  trackByIndex(i: number): number {
    return i;
  }
}
