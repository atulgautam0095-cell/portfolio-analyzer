# Portfolio Risk & Allocation Analyzer (Angular 18)

A complete, routed Angular app implementing a five-dimension portfolio review:
concentration risk, fundamental quality, risk/return profile, macro/cyclical
exposure, and strategic rebalancing — with **real market data** pulled live
from [Twelve Data](https://twelvedata.com)'s free API.

Verified: `npm install` + `ng build` compile clean, and `ng serve` boots and
serves the app on this project as-is.

## Pages (routed, lazy-loaded)

| Route | What it does |
|---|---|
| `/dashboard` | At-a-glance summary cards (value, P&L, risk score, flags) + sector allocation bar chart |
| `/holdings` | Editable holdings table (quantity + avg cost), CSV import/export, live/EOD price refresh |
| `/analysis` | Full five-dimension report: allocation, valuation, holding buckets, rebalancing actions |
| `/settings` | Market context, investment profile, constraints, and your Twelve Data API key |

## Real-time / EOD data

- Uses **Twelve Data's free REST API** (`/quote` endpoint), called directly
  from the browser — no backend needed.
- Sign up free (no card) at https://twelvedata.com/register, grab a key from
  the dashboard, and paste it into **Settings**.
- **US tickers** (AAPL, MSFT, etc.) get real-time quotes on the free tier.
  **Most other exchanges** (NSE, BSE, LSE, etc.) return end-of-day prices on
  the free plan — set the `exchange` field per holding (e.g. `NSE`) so the
  symbol resolves correctly.
- Free tier limits: 800 calls/day, 8/minute — the app batches one call per
  holding when you click "Refresh Prices," so keep portfolios under ~8
  positions per refresh on the free plan, or space refreshes out.
- The key lives only in your browser's `localStorage` and is sent directly to
  Twelve Data; nothing passes through any server of ours.

## Design references

The dashboard/holdings layout (value hierarchy, gain/loss color + arrow
indicators, card-based summary, sector allocation bars) draws on patterns
common to retail portfolio tools like Zerodha Console and Groww, and general
investment-dashboard UX guidance (clarity over density, always show total
value first, pair color with a directional icon rather than color alone).

## Architecture

```
src/app/
  core/
    models/portfolio.models.ts        — Holding, Profile, Constraints, AnalysisResult types
    services/
      portfolio-store.service.ts      — signals-based state, persisted to localStorage
      market-data.service.ts          — Twelve Data API wrapper
      portfolio-analysis.service.ts   — five-dimension calculation engine
  features/
    dashboard/   holdings/   analysis/   settings/   — one routed component each
  shell/nav/                          — top navigation bar
  app.routes.ts, app.config.ts        — router + HttpClient providers
```

State is centralized in `PortfolioStoreService` using Angular signals, so
every page reacts to the same holdings/profile/constraints/live-quotes
without manual subscriptions or prop drilling.

## Run it

```bash
npm install
npm start          # ng serve → http://localhost:4200
```

Production build:

```bash
npm run build       # outputs to dist/portfolio-analyzer
```

## CSV format

```
ticker,symbol,exchange,sector,marketCap,quantity,avgCost,peRatio,dividendYieldPct,beta
RELIANCE,RELIANCE,NSE,Energy,Large,50,2450,24.1,0.35,0.9
AAPL,AAPL,,Technology,Large,10,175.20,29.4,0.5,1.2
```

`symbol` and `exchange` are what gets sent to Twelve Data — leave `exchange`
blank for US tickers.

## Notes

- Risk score and bucket heuristics are transparent and tunable — see
  `portfolio-analysis.service.ts` to adjust thresholds (e.g. the 15%
  single-stock concentration flag, or the beta cutoffs used for bucketing).
- Educational/strategic-planning tool only — not individualized investment
  advice.
