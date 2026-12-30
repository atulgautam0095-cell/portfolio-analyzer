import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { PortfolioStoreService } from '../../core/services/portfolio-store.service';
import { InvestmentProfile } from '../../core/models/portfolio.models';

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './settings.component.html',
  styleUrls: ['./settings.component.scss'],
})
export class SettingsComponent {
  form;
  saved = false;

  constructor(private fb: FormBuilder, public store: PortfolioStoreService) {
    const profile = this.store.profile();
    const constraints = this.store.constraints();

    this.form = this.fb.group({
      market: [profile.market, Validators.required],
      horizon: [profile.horizon, Validators.required],
      riskTolerance: [profile.riskTolerance, Validators.required],
      objective: [profile.objective, Validators.required],
      cashAllocationPct: [constraints.cashAllocationPct, [Validators.min(0), Validators.max(100)]],
      benchmark: [constraints.benchmark],
      sectorsToAvoid: [constraints.sectorsToAvoid.join(', ')],
      sectorsToEmphasize: [constraints.sectorsToEmphasize.join(', ')],
      apiKey: [this.store.apiKey()],
    });
  }

  save(): void {
    const v = this.form.getRawValue();
    this.store.setProfile({
      market: v.market as InvestmentProfile['market'],
      horizon: v.horizon as InvestmentProfile['horizon'],
      riskTolerance: v.riskTolerance as InvestmentProfile['riskTolerance'],
      objective: v.objective as InvestmentProfile['objective'],
    });
    this.store.setConstraints({
      cashAllocationPct: v.cashAllocationPct ?? 0,
      benchmark: v.benchmark ?? '',
      sectorsToAvoid: this.splitCsv(v.sectorsToAvoid),
      sectorsToEmphasize: this.splitCsv(v.sectorsToEmphasize),
    });
    this.store.setApiKey(v.apiKey ?? '');
    this.saved = true;
    setTimeout(() => (this.saved = false), 2500);
  }

  private splitCsv(val: string | null | undefined): string[] {
    return (val || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
}
