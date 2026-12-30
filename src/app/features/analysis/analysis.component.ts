import { Component, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { PortfolioStoreService } from '../../core/services/portfolio-store.service';
import { PortfolioAnalysisService } from '../../core/services/portfolio-analysis.service';
import { HoldingBucket } from '../../core/models/portfolio.models';

@Component({
  selector: 'app-analysis',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './analysis.component.html',
  styleUrls: ['./analysis.component.scss'],
})
export class AnalysisComponent {
  bucketOrder: HoldingBucket[] = [
    'Core Anchor',
    'Growth Driver',
    'Defensive/Income',
    'High-Risk/Speculative',
  ];

  result = computed(() =>
    this.analysisSvc.analyze(
      this.store.holdings(),
      this.store.liveQuotes(),
      this.store.profile(),
      this.store.constraints()
    )
  );

  constructor(public store: PortfolioStoreService, private analysisSvc: PortfolioAnalysisService) {}

  riskLabel(score: number): string {
    if (score < 35) return 'Conservative / Low Volatility';
    if (score < 60) return 'Moderate';
    if (score < 80) return 'Aggressive';
    return 'Highly Aggressive / Speculative';
  }

  printReport(): void {
    window.print();
  }

  actionClass(action: string): string {
    return 'action-' + action.toLowerCase().split(' ').join('-');
  }
}
