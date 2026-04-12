# Batch 2: Analysis & Valuation — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add analyst ratings, price targets, EPS estimates, earnings, earnings calendar, dividends, and splits capabilities to Finnhub, FMP, TwelveData, and AlphaVantage providers, with 7 new routes.

**Architecture:** Extend `base.ts` with 7 new data types, 7 capability interfaces, and 7 type guards following the Batch 1 pattern. Each provider implements its supported methods. 7 new provider routes, no aggregation endpoints.

**Tech Stack:** TypeScript, Hono, ky, Bottleneck, Zod, Vitest

**Spec:** `docs/superpowers/specs/2026-04-13-batch2-analysis-valuation-design.md`

---

### Task 1: Extend Provider interface with Batch 2 types and capabilities

**Files:**
- Modify: `src/providers/base.ts`

Add 7 data types, 7 capability interfaces, expand Provider type, add 7 type guards. No behavioral changes — existing tests must still pass.

- [ ] **Step 1: Add new data types after the existing EconomicRelease interface**

```typescript
// === Batch 2: Analysis & Valuation types ===

export interface AnalystRating {
  period: string
  buy: number
  hold: number
  sell: number
  strongBuy: number
  strongSell: number
  source: string
}

export interface PriceTarget {
  symbol: string
  targetHigh: number
  targetLow: number
  targetMean: number
  targetMedian: number
  source: string
}

export interface EpsEstimate {
  period: string
  epsAvg: number
  epsHigh: number
  epsLow: number
  numberAnalysts: number
  source: string
}

export interface EarningsResult {
  date: string
  epsActual: number | null
  epsEstimate: number | null
  surprise: number | null
  surprisePercent: number | null
  source: string
}

export interface EarningsEvent {
  symbol: string
  date: string
  epsEstimate: number | null
  revenueEstimate: number | null
  source: string
}

export interface DividendRecord {
  exDate: string
  amount: number
  paymentDate?: string
  declarationDate?: string
  source: string
}

export interface SplitRecord {
  date: string
  fromFactor: number
  toFactor: number
  source: string
}
```

- [ ] **Step 2: Add 7 capability interfaces after EconomicDataCapability**

```typescript
export interface AnalystRatingsCapability {
  fetchAnalystRatings(symbol: string): Promise<AnalystRating[]>
}

export interface PriceTargetCapability {
  fetchPriceTarget(symbol: string): Promise<PriceTarget>
}

export interface EpsEstimatesCapability {
  fetchEpsEstimates(symbol: string): Promise<EpsEstimate[]>
}

export interface EarningsCapability {
  fetchEarnings(symbol: string): Promise<EarningsResult[]>
}

export interface EarningsCalendarCapability {
  fetchEarningsCalendar(from?: string, to?: string, symbol?: string): Promise<EarningsEvent[]>
}

export interface DividendsCapability {
  fetchDividends(symbol: string, from?: string, to?: string): Promise<DividendRecord[]>
}

export interface SplitsCapability {
  fetchSplits(symbol: string, from?: string, to?: string): Promise<SplitRecord[]>
}
```

- [ ] **Step 3: Expand the Provider type to include new capabilities**

```typescript
export type Provider = BaseProvider & Partial<
  QuoteCapability &
  OHLCVCapability &
  NewsCapability &
  GlobalNewsCapability &
  FundamentalsCapability &
  BalanceSheetCapability &
  CashFlowCapability &
  IncomeStatementCapability &
  InsiderTransactionsCapability &
  EconomicDataCapability &
  AnalystRatingsCapability &
  PriceTargetCapability &
  EpsEstimatesCapability &
  EarningsCapability &
  EarningsCalendarCapability &
  DividendsCapability &
  SplitsCapability
>
```

- [ ] **Step 4: Add 7 type guards after existing ones**

```typescript
export function hasAnalystRatings(p: Provider): p is Provider & AnalystRatingsCapability {
  return typeof p.fetchAnalystRatings === 'function'
}
export function hasPriceTarget(p: Provider): p is Provider & PriceTargetCapability {
  return typeof p.fetchPriceTarget === 'function'
}
export function hasEpsEstimates(p: Provider): p is Provider & EpsEstimatesCapability {
  return typeof p.fetchEpsEstimates === 'function'
}
export function hasEarnings(p: Provider): p is Provider & EarningsCapability {
  return typeof p.fetchEarnings === 'function'
}
export function hasEarningsCalendar(p: Provider): p is Provider & EarningsCalendarCapability {
  return typeof p.fetchEarningsCalendar === 'function'
}
export function hasDividends(p: Provider): p is Provider & DividendsCapability {
  return typeof p.fetchDividends === 'function'
}
export function hasSplits(p: Provider): p is Provider & SplitsCapability {
  return typeof p.fetchSplits === 'function'
}
```

- [ ] **Step 5: Run all tests**

Run: `npx vitest run`
Expected: All 91 tests pass (structural compatibility maintained).

- [ ] **Step 6: Commit**

```bash
git add src/providers/base.ts
git commit -m "refactor: add Batch 2 analysis & valuation types, capability interfaces, and type guards"
```

---

### Task 2: Finnhub Batch 2 expansion (+7 methods)

**Files:**
- Modify: `src/providers/finnhub.ts`
- Modify: `tests/providers/finnhub.test.ts`

**Update import** in finnhub.ts to add new types:
```typescript
import type { Provider, QuoteResult, NewsItem, OHLCVBar, FundamentalsResult, FinancialStatement, InsiderTransaction, StatementFrequency, AnalystRating, PriceTarget, EpsEstimate, EarningsResult, EarningsEvent, DividendRecord, SplitRecord } from './base.js'
```

**New Zod schemas:**
```typescript
const FinnhubRecommendationSchema = z.array(z.object({
  period: z.string(), buy: z.number(), hold: z.number(), sell: z.number(),
  strongBuy: z.number(), strongSell: z.number(),
}))
const FinnhubPriceTargetSchema = z.object({
  targetHigh: z.number(), targetLow: z.number(),
  targetMean: z.number(), targetMedian: z.number(),
})
const FinnhubEpsEstimateSchema = z.object({
  data: z.array(z.object({
    period: z.string(), epsAvg: z.number().nullable(),
    epsHigh: z.number().nullable(), epsLow: z.number().nullable(),
    numberAnalysts: z.number(),
  })).default([]),
})
const FinnhubEarningsSchema = z.array(z.object({
  period: z.string(), actual: z.number().nullable(), estimate: z.number().nullable(),
  surprise: z.number().nullable(), surprisePercent: z.number().nullable(),
}))
const FinnhubEarningsCalendarSchema = z.object({
  earningsCalendar: z.array(z.object({
    symbol: z.string(), date: z.string(),
    epsEstimate: z.number().nullable().default(null),
    revenueEstimate: z.number().nullable().default(null),
  })).default([]),
})
const FinnhubDividendSchema = z.array(z.object({
  date: z.string(), amount: z.number(),
  payDate: z.string().default(''), declarationDate: z.string().default(''),
}))
const FinnhubSplitSchema = z.array(z.object({
  date: z.string(), fromFactor: z.number(), toFactor: z.number(),
}))
```

**New methods:**
```typescript
fetchAnalystRatings: (symbol: string): Promise<AnalystRating[]> =>
  limiter.schedule(async () => {
    const raw = await ky.get(`${baseUrl}/stock/recommendation`, { searchParams: { symbol, token: apiKey } }).json()
    const data = FinnhubRecommendationSchema.parse(raw)
    return data.map(r => ({ period: r.period, buy: r.buy, hold: r.hold, sell: r.sell, strongBuy: r.strongBuy, strongSell: r.strongSell, source: 'finnhub' }))
  }),

fetchPriceTarget: (symbol: string): Promise<PriceTarget> =>
  limiter.schedule(async () => {
    const raw = await ky.get(`${baseUrl}/stock/price-target`, { searchParams: { symbol, token: apiKey } }).json()
    const data = FinnhubPriceTargetSchema.parse(raw)
    return { symbol, targetHigh: data.targetHigh, targetLow: data.targetLow, targetMean: data.targetMean, targetMedian: data.targetMedian, source: 'finnhub' }
  }),

fetchEpsEstimates: (symbol: string): Promise<EpsEstimate[]> =>
  limiter.schedule(async () => {
    const raw = await ky.get(`${baseUrl}/stock/eps-estimate`, { searchParams: { symbol, freq: 'quarterly', token: apiKey } }).json()
    const data = FinnhubEpsEstimateSchema.parse(raw)
    return data.data.map(e => ({ period: e.period, epsAvg: e.epsAvg ?? 0, epsHigh: e.epsHigh ?? 0, epsLow: e.epsLow ?? 0, numberAnalysts: e.numberAnalysts, source: 'finnhub' }))
  }),

fetchEarnings: (symbol: string): Promise<EarningsResult[]> =>
  limiter.schedule(async () => {
    const raw = await ky.get(`${baseUrl}/stock/earnings`, { searchParams: { symbol, token: apiKey } }).json()
    const data = FinnhubEarningsSchema.parse(raw)
    return data.map(e => ({ date: e.period, epsActual: e.actual, epsEstimate: e.estimate, surprise: e.surprise, surprisePercent: e.surprisePercent, source: 'finnhub' }))
  }),

fetchEarningsCalendar: (from?: string, to?: string, _symbol?: string): Promise<EarningsEvent[]> =>
  limiter.schedule(async () => {
    const params: Record<string, string> = { token: apiKey }
    if (from) params.from = from
    if (to) params.to = to
    const raw = await ky.get(`${baseUrl}/calendar/earnings`, { searchParams: params }).json()
    const data = FinnhubEarningsCalendarSchema.parse(raw)
    return data.earningsCalendar.map(e => ({ symbol: e.symbol, date: e.date, epsEstimate: e.epsEstimate, revenueEstimate: e.revenueEstimate, source: 'finnhub' }))
  }),

fetchDividends: (symbol: string, from?: string, to?: string): Promise<DividendRecord[]> =>
  limiter.schedule(async () => {
    const raw = await ky.get(`${baseUrl}/stock/dividend`, {
      searchParams: { symbol, from: from ?? '2000-01-01', to: to ?? new Date().toISOString().slice(0, 10), token: apiKey },
    }).json()
    const data = FinnhubDividendSchema.parse(raw)
    return data.map(d => ({ exDate: d.date, amount: d.amount, paymentDate: d.payDate || undefined, declarationDate: d.declarationDate || undefined, source: 'finnhub' }))
  }),

fetchSplits: (symbol: string, from?: string, to?: string): Promise<SplitRecord[]> =>
  limiter.schedule(async () => {
    const raw = await ky.get(`${baseUrl}/stock/split`, {
      searchParams: { symbol, from: from ?? '2000-01-01', to: to ?? new Date().toISOString().slice(0, 10), token: apiKey },
    }).json()
    const data = FinnhubSplitSchema.parse(raw)
    return data.map(s => ({ date: s.date, fromFactor: s.fromFactor, toFactor: s.toFactor, source: 'finnhub' }))
  }),
```

**Tests (7 new):** Each test mocks `ky.get` with the expected API response shape and verifies the mapped output. Follow the exact pattern from existing Finnhub tests (e.g., `vi.mocked(ky.get).mockReturnValue({ json: vi.fn().mockResolvedValue({...}) } as any)`).

- [ ] **Step 1: Write 7 failing tests**
- [ ] **Step 2: Run tests to verify they fail**: `npx vitest run tests/providers/finnhub.test.ts`
- [ ] **Step 3: Add schemas and implement methods**
- [ ] **Step 4: Run tests to verify they pass**: `npx vitest run tests/providers/finnhub.test.ts`
- [ ] **Step 5: Run full suite**: `npx vitest run`
- [ ] **Step 6: Commit**
```bash
git add src/providers/finnhub.ts tests/providers/finnhub.test.ts
git commit -m "feat(finnhub): add analyst ratings, price target, EPS estimates, earnings, dividends, splits"
```

---

### Task 3: FMP Batch 2 expansion (+7 methods)

**Files:**
- Modify: `src/providers/fmp.ts`
- Modify: `tests/providers/fmp.test.ts`

**Update import** in fmp.ts to add new types (same as Finnhub).

**New Zod schemas:**
```typescript
const FmpGradeSchema = z.array(z.object({
  date: z.string(), gradingCompany: z.string(),
  newGrade: z.string(), previousGrade: z.string().default(''),
}))
const FmpPriceTargetSchema = z.array(z.object({
  targetHigh: z.number(), targetLow: z.number(),
  targetMedian: z.number(), targetConsensus: z.number(),
}))
const FmpEpsEstimateSchema = z.array(z.object({
  date: z.string(), estimatedEpsAvg: z.number().nullable(),
  estimatedEpsHigh: z.number().nullable(), estimatedEpsLow: z.number().nullable(),
  numberAnalystsEstimatedEps: z.number(),
}))
const FmpEarningsSurpriseSchema = z.array(z.object({
  date: z.string(), actualEarningResult: z.number().nullable(),
  estimatedEarning: z.number().nullable(),
}))
const FmpEarningsCalendarSchema = z.array(z.object({
  symbol: z.string(), date: z.string(),
  eps: z.number().nullable().default(null),
  revenue: z.number().nullable().default(null),
}))
const FmpDividendHistSchema = z.object({
  historical: z.array(z.object({
    date: z.string(), dividend: z.number(),
    paymentDate: z.string().default(''), declarationDate: z.string().default(''),
  })).default([]),
})
const FmpSplitHistSchema = z.object({
  historical: z.array(z.object({
    date: z.string(), numerator: z.number(), denominator: z.number(),
  })).default([]),
})
```

**New methods:**

- `fetchAnalystRatings`: GET `/grade/{symbol}` → count grades by newGrade values. Map grade strings to buy/hold/sell buckets: "Buy"/"Strong Buy"/"Outperform" → buy, "Hold"/"Neutral"/"Equal-Weight" → hold, "Sell"/"Underperform"/"Underweight" → sell. Group by month (date.slice(0,7)) to produce per-period counts.
- `fetchPriceTarget`: GET `/price-target-consensus/{symbol}` → map targetConsensus→targetMean.
- `fetchEpsEstimates`: GET `/analyst-estimates/{symbol}` → map estimatedEpsAvg→epsAvg, etc.
- `fetchEarnings`: GET `/earnings-surprises/{symbol}` → compute surprise = actual - estimated, surprisePercent = estimate ? (surprise/estimate)*100 : null.
- `fetchEarningsCalendar`: GET `/earning_calendar?from=&to=` → map eps→epsEstimate, revenue→revenueEstimate.
- `fetchDividends`: GET `/historical-price-full/stock_dividend/{symbol}` → map date→exDate, dividend→amount.
- `fetchSplits`: GET `/historical-price-full/stock_split/{symbol}` → map denominator→fromFactor, numerator→toFactor.

- [ ] **Step 1: Write 7 failing tests**
- [ ] **Step 2: Run tests to verify they fail**: `npx vitest run tests/providers/fmp.test.ts`
- [ ] **Step 3: Add schemas and implement methods**
- [ ] **Step 4: Run tests to verify they pass**: `npx vitest run tests/providers/fmp.test.ts`
- [ ] **Step 5: Run full suite**: `npx vitest run`
- [ ] **Step 6: Commit**
```bash
git add src/providers/fmp.ts tests/providers/fmp.test.ts
git commit -m "feat(fmp): add analyst ratings, price target, EPS estimates, earnings, dividends, splits"
```

---

### Task 4: TwelveData Batch 2 expansion (+7 methods)

**Files:**
- Modify: `src/providers/twelvedata.ts`
- Modify: `tests/providers/twelvedata.test.ts`

**Update import** in twelvedata.ts to add new types.

**New Zod schemas:**
```typescript
const TwelveDataRecommendationsSchema = z.object({
  recommendations: z.array(z.object({
    period: z.string(), buy: z.number(), hold: z.number(), sell: z.number(),
    strongBuy: z.number().default(0), strongSell: z.number().default(0),
  })).default([]),
})
const TwelveDataPriceTargetSchema = z.object({
  high: z.number(), low: z.number(), median: z.number(), average: z.number(),
})
const TwelveDataEarningEstimateSchema = z.object({
  earning_estimate: z.array(z.object({
    date: z.string(), epsAvg: z.number().nullable().default(null),
    epsHigh: z.number().nullable().default(null), epsLow: z.number().nullable().default(null),
    numberAnalysts: z.number().default(0),
  })).default([]),
})
const TwelveDataEarningsResultSchema = z.object({
  earnings: z.array(z.object({
    date: z.string(), eps_actual: z.number().nullable().default(null),
    eps_estimate: z.number().nullable().default(null),
  })).default([]),
})
const TwelveDataEarningsCalendarSchema = z.object({
  earnings: z.array(z.object({
    symbol: z.string(), date: z.string(),
    eps_estimate: z.number().nullable().default(null),
    revenue_estimate: z.number().nullable().default(null),
  })).default([]),
})
const TwelveDataDividendsSchema = z.object({
  dividends: z.array(z.object({
    payment_date: z.string(), amount: z.number(),
  })).default([]),
})
const TwelveDataSplitsSchema = z.object({
  splits: z.array(z.object({
    date: z.string(), ratio: z.string(),
  })).default([]),
})
```

**New methods:**

- `fetchAnalystRatings`: GET `/recommendations?symbol=` → map directly.
- `fetchPriceTarget`: GET `/price_target?symbol=` → map average→targetMean, high→targetHigh, etc.
- `fetchEpsEstimates`: GET `/earning_estimate?symbol=` → map from `earning_estimate` array.
- `fetchEarnings`: GET `/earnings?symbol=` → compute surprise = eps_actual - eps_estimate, surprisePercent.
- `fetchEarningsCalendar`: GET `/earnings_calendar?symbol=` → uses symbol param (not from/to). Map eps_estimate→epsEstimate.
- `fetchDividends`: GET `/dividends?symbol=` → map payment_date→exDate (TwelveData provides payment_date, use as exDate proxy).
- `fetchSplits`: GET `/splits?symbol=` → parse ratio string (e.g., "2:1") into fromFactor=1, toFactor=2. Split on ":" or "/".

**TwelveData splits ratio parsing:**
```typescript
const [toStr, fromStr] = s.ratio.split(/[:/]/)
return { date: s.date, fromFactor: parseFloat(fromStr ?? '1'), toFactor: parseFloat(toStr ?? '1'), source: 'twelvedata' }
```

- [ ] **Step 1: Write 7 failing tests**
- [ ] **Step 2: Run tests to verify they fail**: `npx vitest run tests/providers/twelvedata.test.ts`
- [ ] **Step 3: Add schemas and implement methods**
- [ ] **Step 4: Run tests to verify they pass**: `npx vitest run tests/providers/twelvedata.test.ts`
- [ ] **Step 5: Run full suite**: `npx vitest run`
- [ ] **Step 6: Commit**
```bash
git add src/providers/twelvedata.ts tests/providers/twelvedata.test.ts
git commit -m "feat(twelvedata): add analyst ratings, price target, EPS estimates, earnings, dividends, splits"
```

---

### Task 5: AlphaVantage Batch 2 expansion (+5 methods)

**Files:**
- Modify: `src/providers/alphavantage.ts`
- Modify: `tests/providers/alphavantage.test.ts`

**Update import** to add: `EpsEstimate, EarningsResult, EarningsEvent, DividendRecord, SplitRecord`

**New Zod schemas:**
```typescript
const AVEarningsEstimatesSchema = z.object({
  quarterlyEstimates: z.array(z.object({
    fiscalDateEnding: z.string(),
    numberOfAnalysts: z.string(),
    estimatedEPS: z.string().optional(),
    estimatedEPSHigh: z.string().optional(),
    estimatedEPSLow: z.string().optional(),
  })).default([]),
})
const AVEarningsSchema = z.object({
  quarterlyEarnings: z.array(z.object({
    fiscalDateEnding: z.string(),
    reportedEPS: z.string().optional(),
    estimatedEPS: z.string().optional(),
    surprise: z.string().optional(),
    surprisePercentage: z.string().optional(),
  })).default([]),
})
const AVDividendsSchema = z.object({
  data: z.array(z.object({
    ex_dividend_date: z.string(),
    amount: z.string(),
    payment_date: z.string().default(''),
    declaration_date: z.string().default(''),
  })).default([]),
})
const AVSplitsSchema = z.object({
  data: z.array(z.object({
    effective_date: z.string(),
    split_factor: z.string(),
  })).default([]),
})
```

**New methods:**

- `fetchEpsEstimates`: `function=EARNINGS_ESTIMATES&symbol=` → parse string values with parseFloat. Map numberOfAnalysts→numberAnalysts, estimatedEPS→epsAvg.
- `fetchEarnings`: `function=EARNINGS&symbol=` → parse reportedEPS→epsActual, estimatedEPS→epsEstimate, surprise, surprisePercentage→surprisePercent.
- `fetchEarningsCalendar`: `function=EARNINGS_CALENDAR&horizon=3month` → **returns CSV**. Add `datatype: 'json'` to searchParams if AV supports it, otherwise parse CSV. If symbol param is passed, add it to searchParams. Response format to verify during implementation.

  **Important note for implementer:** AlphaVantage EARNINGS_CALENDAR may only return CSV. Try adding `datatype=json` first. If that doesn't work, parse CSV manually with simple line splitting. Mock test should use a JSON-like response. The implementer should verify the actual response format.

- `fetchDividends`: `function=DIVIDENDS&symbol=` → map ex_dividend_date→exDate, parseFloat(amount).
- `fetchSplits`: `function=SPLITS&symbol=` → parse split_factor string (e.g., "4:1") into fromFactor/toFactor. Split on ":".

**AV split_factor parsing:**
```typescript
const [toStr, fromStr] = s.split_factor.split(':')
return { date: s.effective_date, fromFactor: parseFloat(fromStr ?? '1'), toFactor: parseFloat(toStr ?? '1'), source: 'alphavantage' }
```

- [ ] **Step 1: Write 5 failing tests**
- [ ] **Step 2: Run tests to verify they fail**: `npx vitest run tests/providers/alphavantage.test.ts`
- [ ] **Step 3: Add schemas and implement methods**
- [ ] **Step 4: Run tests to verify they pass**: `npx vitest run tests/providers/alphavantage.test.ts`
- [ ] **Step 5: Run full suite**: `npx vitest run`
- [ ] **Step 6: Commit**
```bash
git add src/providers/alphavantage.ts tests/providers/alphavantage.test.ts
git commit -m "feat(alphavantage): add EPS estimates, earnings, earnings calendar, dividends, splits"
```

---

### Task 6: New provider routes (+7 routes)

**Files:**
- Modify: `src/routes/provider.ts`
- Modify: `tests/routes/provider.test.ts`

Add 7 routes following existing pattern. Add them before the `/:source/global-news` route.

**Routes to add:**
```typescript
app.get('/:source/analyst-ratings/:symbol', async c => {
  const source = c.req.param('source')
  const symbol = c.req.param('symbol')
  const provider = registry.get(source)
  if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
  if (!provider.fetchAnalystRatings) return c.json({ error: `Provider '${source}' does not support fetchAnalystRatings` }, 400)
  try {
    return c.json(await provider.fetchAnalystRatings(symbol))
  } catch (err) {
    const { status, message } = errorResponse(err)
    return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
  }
})

app.get('/:source/price-target/:symbol', async c => {
  const source = c.req.param('source')
  const symbol = c.req.param('symbol')
  const provider = registry.get(source)
  if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
  if (!provider.fetchPriceTarget) return c.json({ error: `Provider '${source}' does not support fetchPriceTarget` }, 400)
  try {
    return c.json(await provider.fetchPriceTarget(symbol))
  } catch (err) {
    const { status, message } = errorResponse(err)
    return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
  }
})

app.get('/:source/eps-estimates/:symbol', async c => {
  const source = c.req.param('source')
  const symbol = c.req.param('symbol')
  const provider = registry.get(source)
  if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
  if (!provider.fetchEpsEstimates) return c.json({ error: `Provider '${source}' does not support fetchEpsEstimates` }, 400)
  try {
    return c.json(await provider.fetchEpsEstimates(symbol))
  } catch (err) {
    const { status, message } = errorResponse(err)
    return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
  }
})

app.get('/:source/earnings/:symbol', async c => {
  const source = c.req.param('source')
  const symbol = c.req.param('symbol')
  const provider = registry.get(source)
  if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
  if (!provider.fetchEarnings) return c.json({ error: `Provider '${source}' does not support fetchEarnings` }, 400)
  try {
    return c.json(await provider.fetchEarnings(symbol))
  } catch (err) {
    const { status, message } = errorResponse(err)
    return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
  }
})

app.get('/:source/earnings-calendar', async c => {
  const source = c.req.param('source')
  const from = c.req.query('from')
  const to = c.req.query('to')
  const symbol = c.req.query('symbol')
  const provider = registry.get(source)
  if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
  if (!provider.fetchEarningsCalendar) return c.json({ error: `Provider '${source}' does not support fetchEarningsCalendar` }, 400)
  try {
    return c.json(await provider.fetchEarningsCalendar(from, to, symbol))
  } catch (err) {
    const { status, message } = errorResponse(err)
    return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
  }
})

app.get('/:source/dividends/:symbol', async c => {
  const source = c.req.param('source')
  const symbol = c.req.param('symbol')
  const from = c.req.query('from')
  const to = c.req.query('to')
  const provider = registry.get(source)
  if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
  if (!provider.fetchDividends) return c.json({ error: `Provider '${source}' does not support fetchDividends` }, 400)
  try {
    return c.json(await provider.fetchDividends(symbol, from, to))
  } catch (err) {
    const { status, message } = errorResponse(err)
    return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
  }
})

app.get('/:source/splits/:symbol', async c => {
  const source = c.req.param('source')
  const symbol = c.req.param('symbol')
  const from = c.req.query('from')
  const to = c.req.query('to')
  const provider = registry.get(source)
  if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
  if (!provider.fetchSplits) return c.json({ error: `Provider '${source}' does not support fetchSplits` }, 400)
  try {
    return c.json(await provider.fetchSplits(symbol, from, to))
  } catch (err) {
    const { status, message } = errorResponse(err)
    return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
  }
})
```

**Tests (7 new):** Follow the existing pattern — create mock providers with the relevant methods, build Hono app, make request, verify status 200 and response body. Also test 400 when provider doesn't support the method.

- [ ] **Step 1: Write 7+ failing tests**
- [ ] **Step 2: Run tests to verify they fail**: `npx vitest run tests/routes/provider.test.ts`
- [ ] **Step 3: Add routes to provider.ts**
- [ ] **Step 4: Run tests to verify they pass**: `npx vitest run tests/routes/provider.test.ts`
- [ ] **Step 5: Run full suite**: `npx vitest run`
- [ ] **Step 6: Commit**
```bash
git add src/routes/provider.ts tests/routes/provider.test.ts
git commit -m "feat(routes): add analyst-ratings, price-target, eps-estimates, earnings, earnings-calendar, dividends, splits routes"
```

---

### Task 7: Final verification

- [ ] **Step 1: Run complete test suite**

Run: `npx vitest run --reporter=verbose`
Expected: All tests pass (91 original + ~33 new ≈ 124 tests).

- [ ] **Step 2: Run TypeScript compilation check**

Run: `npx tsc --noEmit`
Expected: No type errors.

---

## File Map Summary

| File | Action | What Changes |
|---|---|---|
| `src/providers/base.ts` | Modify | Add 7 types, 7 interfaces, expand Provider, add 7 guards |
| `src/providers/finnhub.ts` | Modify | Add 7 methods + schemas |
| `src/providers/fmp.ts` | Modify | Add 7 methods + schemas |
| `src/providers/twelvedata.ts` | Modify | Add 7 methods + schemas |
| `src/providers/alphavantage.ts` | Modify | Add 5 methods + schemas |
| `src/routes/provider.ts` | Modify | Add 7 routes |
| `tests/providers/finnhub.test.ts` | Modify | Add 7 tests |
| `tests/providers/fmp.test.ts` | Modify | Add 7 tests |
| `tests/providers/twelvedata.test.ts` | Modify | Add 7 tests |
| `tests/providers/alphavantage.test.ts` | Modify | Add 5 tests |
| `tests/routes/provider.test.ts` | Modify | Add 7+ tests |
