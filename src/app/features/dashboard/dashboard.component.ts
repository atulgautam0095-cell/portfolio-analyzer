import { Component, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { PortfolioStoreService } from '../../core/services/portfolio-store.service';
import { PortfolioAnalysisService } from '../../core/services/portfolio-analysis.service';
import { MarketDataService } from '../../core/services/market-data.service';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.scss'],
})
export class DashboardComponent {
  result = computed(() =>
    this.analysisSvc.analyze(
      this.store.holdings(),
      this.store.liveQuotes(),
      this.store.profile(),
      this.store.constraints()
    )
  );

  // A handful of visually distinct colors cycled across sector bars.
  private palette = ['#2563eb', '#7c3aed', '#047857', '#b45309', '#b91c1c', '#0891b2', '#4338ca', '#c026d3'];

  constructor(
    public store: PortfolioStoreService,
    private analysisSvc: PortfolioAnalysisService,
    public marketData: MarketDataService
  ) {}

  colorFor(i: number): string {
    return this.palette[i % this.palette.length];
  }

  refreshPrices(): void {
    this.marketData.fetchAll(this.store.holdings(), this.store.apiKey()).subscribe((map) => {
      this.store.setLiveQuotes(map);
    });
  }
}
