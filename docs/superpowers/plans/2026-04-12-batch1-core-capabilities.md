# Batch 1: Core Provider Capabilities Expansion — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Expand Finnhub, FMP, TwelveData, Marketaux, and FRED providers to their full core capabilities (OHLCV, fundamentals, financial statements, insider transactions, news enhancements, FRED search/metadata/categories/releases), refactor the Provider interface to capability-based grouping, add 3 new aggregation endpoints, and make healthz dynamic.

**Architecture:** Refactor `base.ts` into capability-domain interfaces with per-method type guards. Each provider implements its supported capabilities via the existing factory-function pattern. New aggregation functions follow the existing `Promise.allSettled` + error-classification pattern. Tests follow existing Vitest + mocked `ky` pattern.

**Tech Stack:** TypeScript, Hono, ky, Bottleneck, Zod, Vitest

**Spec:** `docs/superpowers/specs/2026-04-12-full-provider-capabilities-design.md`

---

### Task 1: Refactor Provider interface and add new types

**Files:**
- Modify: `src/providers/base.ts`

This task refactors the single `Provider` interface into capability-domain interfaces with type guards, and adds new FRED data types. No behavioral changes — existing tests must still pass.

> **Note:** The spec places `fetchGlobalNews?` inside `NewsCapability`. This plan splits it into its own `GlobalNewsCapability` interface, consistent with the review feedback to use per-method type guards (not all news providers support global news).

- [ ] **Step 1: Add new FRED types and capability interfaces to base.ts**

Replace the entire `Provider` interface section and add new types. Keep all existing data type interfaces unchanged.

Add after the existing `InsiderTransaction` interface:

```typescript
// === New FRED types ===

export interface EconomicSeriesInfo {
  seriesId: string
  title: string
  frequency: string
  units: string
  seasonalAdjustment: string
  lastUpdated: string
  observationStart: string
  observationEnd: string
  source: string
}

export interface EconomicCategory {
  id: number
  name: string
  parentId: number | null
  children?: EconomicCategory[]
  source: string
}

export interface EconomicRelease {
  id: number
  name: string
  pressRelease: boolean
  link?: string
  lastUpdated: string
  nextRelease?: string
  source: string
}
```

Replace the `Provider` interface with:

```typescript
// === Capability interfaces ===

export interface BaseProvider {
  name: string
}

export interface QuoteCapability {
  fetchQuote(symbol: string): Promise<QuoteResult>
}

export interface OHLCVCapability {
  fetchOHLCV(symbol: string, startDate: string, endDate: string): Promise<OHLCVBar[]>
}

export interface NewsCapability {
  fetchNews(symbol: string, startDate?: string, endDate?: string, limit?: number): Promise<NewsItem[]>
}

export interface GlobalNewsCapability {
  fetchGlobalNews(currDate: string, lookbackDays?: number, limit?: number): Promise<NewsItem[]>
}

export interface FundamentalsCapability {
  fetchFundamentals(symbol: string, currDate?: string): Promise<FundamentalsResult>
}

export interface BalanceSheetCapability {
  fetchBalanceSheet(symbol: string, freq: StatementFrequency, currDate?: string): Promise<FinancialStatement>
}

export interface CashFlowCapability {
  fetchCashFlow(symbol: string, freq: StatementFrequency, currDate?: string): Promise<FinancialStatement>
}

export interface IncomeStatementCapability {
  fetchIncomeStatement(symbol: string, freq: StatementFrequency, currDate?: string): Promise<FinancialStatement>
}

export interface InsiderTransactionsCapability {
  fetchInsiderTransactions(symbol: string): Promise<InsiderTransaction[]>
}

export interface EconomicDataCapability {
  fetchEconomicSeries(seriesId: string): Promise<EconomicSeriesResult[]>
  fetchSeriesSearch?(query: string, limit?: number): Promise<EconomicSeriesInfo[]>
  fetchSeriesMetadata?(seriesId: string): Promise<EconomicSeriesInfo>
  fetchCategories?(categoryId?: number): Promise<EconomicCategory>
  fetchReleases?(limit?: number): Promise<EconomicRelease[]>
}

// === Combined Provider type ===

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
  EconomicDataCapability
>

// === Type guards ===

export function hasQuote(p: Provider): p is Provider & QuoteCapability {
  return typeof p.fetchQuote === 'function'
}
export function hasOHLCV(p: Provider): p is Provider & OHLCVCapability {
  return typeof p.fetchOHLCV === 'function'
}
export function hasNews(p: Provider): p is Provider & NewsCapability {
  return typeof p.fetchNews === 'function'
}
export function hasGlobalNews(p: Provider): p is Provider & GlobalNewsCapability {
  return typeof p.fetchGlobalNews === 'function'
}
export function hasFundamentals(p: Provider): p is Provider & FundamentalsCapability {
  return typeof p.fetchFundamentals === 'function'
}
export function hasBalanceSheet(p: Provider): p is Provider & BalanceSheetCapability {
  return typeof p.fetchBalanceSheet === 'function'
}
export function hasCashFlow(p: Provider): p is Provider & CashFlowCapability {
  return typeof p.fetchCashFlow === 'function'
}
export function hasIncomeStatement(p: Provider): p is Provider & IncomeStatementCapability {
  return typeof p.fetchIncomeStatement === 'function'
}
export function hasInsiderTransactions(p: Provider): p is Provider & InsiderTransactionsCapability {
  return typeof p.fetchInsiderTransactions === 'function'
}
export function hasEconomicSeries(p: Provider): p is Provider & Pick<EconomicDataCapability, 'fetchEconomicSeries'> {
  return typeof p.fetchEconomicSeries === 'function'
}
export function hasSeriesSearch(p: Provider): boolean {
  return typeof p.fetchSeriesSearch === 'function'
}
export function hasSeriesMetadata(p: Provider): boolean {
  return typeof p.fetchSeriesMetadata === 'function'
}
export function hasCategories(p: Provider): boolean {
  return typeof p.fetchCategories === 'function'
}
export function hasReleases(p: Provider): boolean {
  return typeof p.fetchReleases === 'function'
}
```

- [ ] **Step 2: Run all existing tests to verify refactor is non-breaking**

Run: `npx vitest run`
Expected: All 50 tests pass. The `Provider` type is structurally identical to before (all methods optional on a `name`-bearing object), so all existing code compiles and all tests pass.

- [ ] **Step 3: Commit**

```bash
git add src/providers/base.ts
git commit -m "refactor: split Provider interface into capability-domain interfaces with type guards"
```

---

### Task 2: Finnhub provider expansion

**Files:**
- Modify: `src/providers/finnhub.ts`
- Modify: `tests/providers/finnhub.test.ts`

Add 7 new methods and enhance fetchNews with date filtering. Finnhub uses `token` query param for auth and Unix timestamps for dates.

- [ ] **Step 1: Write failing tests for Finnhub new methods**

Add to `tests/providers/finnhub.test.ts`:

```typescript
import type { OHLCVBar, FundamentalsResult, FinancialStatement, InsiderTransaction, NewsItem } from '../../src/providers/base.js'

  it('fetchNews uses startDate/endDate when provided', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue([
        { headline: 'News', url: 'https://x.com', datetime: 1712836800, summary: 'S' },
      ]),
    } as any)

    const provider = createFinnhubProvider('key', 'https://finnhub.io/api/v1', { rateLimitMinTime: 0 })
    await provider.fetchNews!('AAPL', '2026-04-01', '2026-04-10', 5)

    expect(vi.mocked(ky.get)).toHaveBeenCalledWith(
      'https://finnhub.io/api/v1/company-news',
      expect.objectContaining({
        searchParams: expect.objectContaining({ from: '2026-04-01', to: '2026-04-10' }),
      }),
    )
  })

  it('fetchGlobalNews returns market news', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue([
        { headline: 'Market up', url: 'https://x.com', datetime: 1712836800, summary: 'S' },
      ]),
    } as any)

    const provider = createFinnhubProvider('key', 'https://finnhub.io/api/v1', { rateLimitMinTime: 0 })
    const result = await provider.fetchGlobalNews!('2026-04-12', 7, 10)

    expect(result).toHaveLength(1)
    expect(result[0].title).toBe('Market up')
    expect(result[0].source).toBe('finnhub')
    expect(vi.mocked(ky.get)).toHaveBeenCalledWith(
      'https://finnhub.io/api/v1/news',
      expect.objectContaining({ searchParams: expect.objectContaining({ category: 'general' }) }),
    )
  })

  it('fetchOHLCV returns daily bars', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        s: 'ok',
        c: [150.5, 151.0],
        h: [152.0, 153.0],
        l: [149.0, 150.0],
        o: [150.0, 150.5],
        v: [1000000, 1100000],
        t: [1712188800, 1712275200],
      }),
    } as any)

    const provider = createFinnhubProvider('key', 'https://finnhub.io/api/v1', { rateLimitMinTime: 0 })
    const result: OHLCVBar[] = await provider.fetchOHLCV!('AAPL', '2024-04-04', '2024-04-05')

    expect(result).toHaveLength(2)
    expect(result[0].close).toBe(150.5)
    expect(result[0].source).toBe('finnhub')
  })

  it('fetchFundamentals merges profile2 and metric data', async () => {
    vi.mocked(ky.get)
      .mockReturnValueOnce({
        json: vi.fn().mockResolvedValue({
          name: 'Apple Inc', ticker: 'AAPL', exchange: 'NASDAQ',
          finnhubIndustry: 'Technology', marketCapitalization: 2800000,
        }),
      } as any)
      .mockReturnValueOnce({
        json: vi.fn().mockResolvedValue({
          metric: { peBasicExclExtraTTM: 28.5, '52WeekHigh': 200, '52WeekLow': 150 },
        }),
      } as any)

    const provider = createFinnhubProvider('key', 'https://finnhub.io/api/v1', { rateLimitMinTime: 0 })
    const result: FundamentalsResult = await provider.fetchFundamentals!('AAPL')

    expect(result.symbol).toBe('AAPL')
    expect(result.source).toBe('finnhub')
    expect((result as any).name).toBe('Apple Inc')
    expect((result as any).peBasicExclExtraTTM).toBe(28.5)
  })

  it('fetchBalanceSheet returns quarterly balance sheet', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        financials: [
          { period: '2026-03-31', totalAssets: 350000000000, totalLiabilities: 280000000000 },
        ],
      }),
    } as any)

    const provider = createFinnhubProvider('key', 'https://finnhub.io/api/v1', { rateLimitMinTime: 0 })
    const result: FinancialStatement = await provider.fetchBalanceSheet!('AAPL', 'quarterly')

    expect(result.symbol).toBe('AAPL')
    expect(result.freq).toBe('quarterly')
    expect(result.reports).toHaveLength(1)
    expect(result.reports[0].fiscalDateEnding).toBe('2026-03-31')
    expect(result.source).toBe('finnhub')
  })

  it('fetchCashFlow returns annual cash flow', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        financials: [
          { period: '2025-12-31', operatingCashFlow: 110000000000 },
        ],
      }),
    } as any)

    const provider = createFinnhubProvider('key', 'https://finnhub.io/api/v1', { rateLimitMinTime: 0 })
    const result: FinancialStatement = await provider.fetchCashFlow!('AAPL', 'annual')

    expect(result.freq).toBe('annual')
    expect(result.reports[0].fiscalDateEnding).toBe('2025-12-31')
  })

  it('fetchIncomeStatement returns income data', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        financials: [
          { period: '2026-03-31', revenue: 95000000000, netIncome: 24000000000 },
        ],
      }),
    } as any)

    const provider = createFinnhubProvider('key', 'https://finnhub.io/api/v1', { rateLimitMinTime: 0 })
    const result: FinancialStatement = await provider.fetchIncomeStatement!('AAPL', 'quarterly')

    expect(result.reports[0].fiscalDateEnding).toBe('2026-03-31')
  })

  it('fetchInsiderTransactions returns mapped transactions', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        data: [
          {
            name: 'Tim Cook', share: 10000, change: -5000,
            transactionDate: '2026-04-01', transactionCode: 'S',
            transactionPrice: 175,
          },
        ],
      }),
    } as any)

    const provider = createFinnhubProvider('key', 'https://finnhub.io/api/v1', { rateLimitMinTime: 0 })
    const result: InsiderTransaction[] = await provider.fetchInsiderTransactions!('AAPL')

    expect(result).toHaveLength(1)
    expect(result[0].insider).toBe('Tim Cook')
    expect(result[0].shares).toBe(10000)
    expect(result[0].source).toBe('finnhub')
  })
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/providers/finnhub.test.ts`
Expected: New tests fail (methods don't exist yet), existing 2 tests still pass.

- [ ] **Step 3: Add Zod schemas and implement all new methods in finnhub.ts**

Add new imports to `src/providers/finnhub.ts`:

```typescript
import type { Provider, QuoteResult, NewsItem, OHLCVBar, FundamentalsResult, FinancialStatement, InsiderTransaction, StatementFrequency } from './base.js'
```

Add new Zod schemas after existing ones:

```typescript
const FinnhubCandleSchema = z.object({
  s: z.string(),
  c: z.array(z.number()),
  h: z.array(z.number()),
  l: z.array(z.number()),
  o: z.array(z.number()),
  v: z.array(z.number()),
  t: z.array(z.number()),
})

const FinnhubProfileSchema = z.record(z.string(), z.any())

const FinnhubMetricSchema = z.object({
  metric: z.record(z.string(), z.any()),
})

const FinnhubFinancialsSchema = z.object({
  financials: z.array(z.record(z.string(), z.any())).default([]),
})

const FinnhubInsiderSchema = z.object({
  data: z.array(z.object({
    name: z.string(),
    share: z.number(),
    change: z.number(),
    transactionDate: z.string(),
    transactionCode: z.string().default(''),
    transactionPrice: z.number().default(0),
  })).default([]),
})
```

Enhance `fetchNews` — replace the hardcoded from/to with parameters:

```typescript
    fetchNews: (symbol: string, startDate?: string, endDate?: string, limit = 10): Promise<NewsItem[]> =>
      limiter.schedule(async () => {
        const to = endDate ?? new Date().toISOString().slice(0, 10)
        const from = startDate ?? new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10)
        const raw = await ky
          .get(`${baseUrl}/company-news`, {
            searchParams: { symbol, from, to, token: apiKey },
          })
          .json()
        const items = FinnhubNewsSchema.parse(raw)
        return items.slice(0, limit).map(item => ({
          title: item.headline,
          url: item.url,
          publishedAt: new Date(item.datetime * 1000).toISOString(),
          summary: item.summary,
          source: 'finnhub',
        }))
      }),
```

Add new methods to the returned provider object:

```typescript
    fetchGlobalNews: (_currDate: string, _lookbackDays = 7, limit = 10): Promise<NewsItem[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/news`, {
            searchParams: { category: 'general', token: apiKey },
          })
          .json()
        const items = FinnhubNewsSchema.parse(raw)
        return items.slice(0, limit).map(item => ({
          title: item.headline,
          url: item.url,
          publishedAt: new Date(item.datetime * 1000).toISOString(),
          summary: item.summary,
          source: 'finnhub',
        }))
      }),

    fetchOHLCV: (symbol: string, startDate: string, endDate: string): Promise<OHLCVBar[]> =>
      limiter.schedule(async () => {
        const from = Math.floor(new Date(startDate).getTime() / 1000)
        const to = Math.floor(new Date(endDate).getTime() / 1000) + 86400
        const raw = await ky
          .get(`${baseUrl}/stock/candle`, {
            searchParams: { symbol, resolution: 'D', from, to, token: apiKey },
          })
          .json()
        const data = FinnhubCandleSchema.parse(raw)
        if (data.s !== 'ok') return []
        return data.t.map((t, i) => ({
          date: new Date(t * 1000).toISOString().slice(0, 10),
          open: data.o[i],
          high: data.h[i],
          low: data.l[i],
          close: data.c[i],
          volume: data.v[i],
          source: 'finnhub',
        }))
      }),

    fetchFundamentals: (symbol: string, _currDate?: string): Promise<FundamentalsResult> =>
      limiter.schedule(async () => {
        const profileRaw = await ky.get(`${baseUrl}/stock/profile2`, { searchParams: { symbol, token: apiKey } }).json()
        const profile = FinnhubProfileSchema.parse(profileRaw)
        const metricRaw = await ky.get(`${baseUrl}/stock/metric`, { searchParams: { symbol, metric: 'all', token: apiKey } }).json()
        const metrics = FinnhubMetricSchema.parse(metricRaw)
        return { symbol, ...profile, ...metrics.metric, source: 'finnhub' } as FundamentalsResult
      }),

    fetchBalanceSheet: (symbol: string, freq: StatementFrequency = 'quarterly', _currDate?: string): Promise<FinancialStatement> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/stock/financials`, {
            searchParams: { symbol, statement: 'bs', freq, token: apiKey },
          })
          .json()
        const data = FinnhubFinancialsSchema.parse(raw)
        return {
          symbol,
          freq,
          reports: data.financials.map(f => ({ fiscalDateEnding: f.period as string, ...f })),
          source: 'finnhub',
        }
      }),

    fetchCashFlow: (symbol: string, freq: StatementFrequency = 'quarterly', _currDate?: string): Promise<FinancialStatement> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/stock/financials`, {
            searchParams: { symbol, statement: 'cf', freq, token: apiKey },
          })
          .json()
        const data = FinnhubFinancialsSchema.parse(raw)
        return {
          symbol,
          freq,
          reports: data.financials.map(f => ({ fiscalDateEnding: f.period as string, ...f })),
          source: 'finnhub',
        }
      }),

    fetchIncomeStatement: (symbol: string, freq: StatementFrequency = 'quarterly', _currDate?: string): Promise<FinancialStatement> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/stock/financials`, {
            searchParams: { symbol, statement: 'ic', freq, token: apiKey },
          })
          .json()
        const data = FinnhubFinancialsSchema.parse(raw)
        return {
          symbol,
          freq,
          reports: data.financials.map(f => ({ fiscalDateEnding: f.period as string, ...f })),
          source: 'finnhub',
        }
      }),

    fetchInsiderTransactions: (symbol: string): Promise<InsiderTransaction[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/stock/insider-transactions`, {
            searchParams: { symbol, token: apiKey },
          })
          .json()
        const data = FinnhubInsiderSchema.parse(raw)
        return data.data.map(t => ({
          date: t.transactionDate,
          insider: t.name,
          title: '',
          transactionType: t.transactionCode,
          shares: t.share,
          value: t.share * t.transactionPrice,
          source: 'finnhub',
        }))
      }),
```

- [ ] **Step 4: Run all Finnhub tests**

Run: `npx vitest run tests/providers/finnhub.test.ts`
Expected: All tests pass (existing 2 + new 8).

- [ ] **Step 5: Run full test suite to check for regressions**

Run: `npx vitest run`
Expected: All tests pass.

- [ ] **Step 6: Commit**

```bash
git add src/providers/finnhub.ts tests/providers/finnhub.test.ts
git commit -m "feat(finnhub): add OHLCV, fundamentals, financial statements, insider transactions, global news; enhance news date filtering"
```

---

### Task 3: FMP provider expansion

**Files:**
- Modify: `src/providers/fmp.ts`
- Modify: `tests/providers/fmp.test.ts`

Add 7 new methods and enhance fetchNews with date filtering. FMP uses `apikey` query param and v3 REST paths.

- [ ] **Step 1: Write failing tests for FMP new methods**

Add to `tests/providers/fmp.test.ts`:

```typescript
import type { OHLCVBar, FundamentalsResult, FinancialStatement, InsiderTransaction, NewsItem } from '../../src/providers/base.js'

  it('fetchNews passes date params when provided', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue([
        { title: 'News', url: 'https://x.com', publishedDate: '2026-04-10', text: 'S' },
      ]),
    } as any)

    const provider = createFmpProvider('key', 'https://financialmodelingprep.com/api/v3', { rateLimitMinTime: 0 })
    await provider.fetchNews!('AAPL', '2026-04-01', '2026-04-10', 5)

    expect(vi.mocked(ky.get)).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        searchParams: expect.objectContaining({ from: '2026-04-01', to: '2026-04-10' }),
      }),
    )
  })

  it('fetchGlobalNews returns general news without tickers', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue([
        { title: 'Market rally', url: 'https://x.com', publishedDate: '2026-04-10', text: 'Summary' },
      ]),
    } as any)

    const provider = createFmpProvider('key', 'https://financialmodelingprep.com/api/v3', { rateLimitMinTime: 0 })
    const result = await provider.fetchGlobalNews!('2026-04-12', 7, 10)

    expect(result).toHaveLength(1)
    expect(result[0].source).toBe('fmp')
  })

  it('fetchOHLCV returns adjusted OHLCV bars', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        historical: [
          { date: '2026-04-11', open: 150, high: 155, low: 149, close: 153, adjClose: 153, volume: 5000000 },
        ],
      }),
    } as any)

    const provider = createFmpProvider('key', 'https://financialmodelingprep.com/api/v3', { rateLimitMinTime: 0 })
    const result: OHLCVBar[] = await provider.fetchOHLCV!('AAPL', '2026-04-01', '2026-04-12')

    expect(result).toHaveLength(1)
    expect(result[0].close).toBe(153)
    expect(result[0].source).toBe('fmp')
  })

  it('fetchFundamentals merges profile and key-metrics', async () => {
    vi.mocked(ky.get)
      .mockReturnValueOnce({
        json: vi.fn().mockResolvedValue([
          { symbol: 'AAPL', companyName: 'Apple Inc', sector: 'Technology', mktCap: 2800000000000 },
        ]),
      } as any)
      .mockReturnValueOnce({
        json: vi.fn().mockResolvedValue([
          { date: '2026-04-11', peRatio: 28.5, priceToBookRatio: 45.2 },
        ]),
      } as any)

    const provider = createFmpProvider('key', 'https://financialmodelingprep.com/api/v3', { rateLimitMinTime: 0 })
    const result: FundamentalsResult = await provider.fetchFundamentals!('AAPL')

    expect(result.symbol).toBe('AAPL')
    expect((result as any).companyName).toBe('Apple Inc')
    expect((result as any).peRatio).toBe(28.5)
    expect(result.source).toBe('fmp')
  })

  it('fetchBalanceSheet returns quarterly reports', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue([
        { date: '2026-03-31', totalAssets: 350000000000, totalLiabilities: 280000000000 },
      ]),
    } as any)

    const provider = createFmpProvider('key', 'https://financialmodelingprep.com/api/v3', { rateLimitMinTime: 0 })
    const result: FinancialStatement = await provider.fetchBalanceSheet!('AAPL', 'quarterly')

    expect(result.symbol).toBe('AAPL')
    expect(result.freq).toBe('quarterly')
    expect(result.reports).toHaveLength(1)
    expect(result.reports[0].fiscalDateEnding).toBe('2026-03-31')
  })

  it('fetchCashFlow returns annual reports', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue([
        { date: '2025-12-31', operatingCashFlow: 110000000000 },
      ]),
    } as any)

    const provider = createFmpProvider('key', 'https://financialmodelingprep.com/api/v3', { rateLimitMinTime: 0 })
    const result: FinancialStatement = await provider.fetchCashFlow!('AAPL', 'annual')

    expect(result.freq).toBe('annual')
    expect(result.reports[0].fiscalDateEnding).toBe('2025-12-31')
  })

  it('fetchIncomeStatement returns income data', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue([
        { date: '2026-03-31', revenue: 95000000000, netIncome: 24000000000 },
      ]),
    } as any)

    const provider = createFmpProvider('key', 'https://financialmodelingprep.com/api/v3', { rateLimitMinTime: 0 })
    const result: FinancialStatement = await provider.fetchIncomeStatement!('AAPL', 'quarterly')

    expect(result.reports[0].fiscalDateEnding).toBe('2026-03-31')
  })

  it('fetchInsiderTransactions returns mapped transactions', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue([
        {
          transactionDate: '2026-04-01', reportingName: 'Tim Cook',
          transactionType: 'S-Sale', securitiesTransacted: 10000, price: 175,
        },
      ]),
    } as any)

    const provider = createFmpProvider('key', 'https://financialmodelingprep.com/api/v3', { rateLimitMinTime: 0 })
    const result: InsiderTransaction[] = await provider.fetchInsiderTransactions!('AAPL')

    expect(result).toHaveLength(1)
    expect(result[0].insider).toBe('Tim Cook')
    expect(result[0].shares).toBe(10000)
    expect(result[0].value).toBe(1750000)
    expect(result[0].source).toBe('fmp')
  })
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/providers/fmp.test.ts`
Expected: New tests fail, existing 2 pass.

- [ ] **Step 3: Add Zod schemas and implement all new methods in fmp.ts**

Add new imports:

```typescript
import type { Provider, QuoteResult, NewsItem, OHLCVBar, FundamentalsResult, FinancialStatement, InsiderTransaction, StatementFrequency } from './base.js'
```

Add new Zod schemas:

```typescript
const FmpHistoricalSchema = z.object({
  historical: z.array(z.object({
    date: z.string(),
    open: z.number(),
    high: z.number(),
    low: z.number(),
    close: z.number(),
    adjClose: z.number().optional(),
    volume: z.number(),
  })).default([]),
})

const FmpProfileSchema = z.array(z.record(z.string(), z.any()))

const FmpKeyMetricsSchema = z.array(z.record(z.string(), z.any()))

const FmpStatementSchema = z.array(z.record(z.string(), z.any()))

const FmpInsiderSchema = z.array(z.object({
  transactionDate: z.string(),
  reportingName: z.string(),
  transactionType: z.string().default(''),
  securitiesTransacted: z.number(),
  price: z.number().default(0),
}))
```

Enhance `fetchNews` to pass date params:

```typescript
    fetchNews: (symbol: string, startDate?: string, endDate?: string, limit = 10): Promise<NewsItem[]> =>
      limiter.schedule(async () => {
        const params: Record<string, string | number> = { tickers: symbol, limit, apikey: apiKey }
        if (startDate) params.from = startDate
        if (endDate) params.to = endDate
        const raw = await ky
          .get(`${baseUrl}/stock_news`, { searchParams: params })
          .json()
        const items = FmpNewsSchema.parse(raw)
        return items.map(item => ({
          title: item.title,
          url: item.url,
          publishedAt: item.publishedDate,
          summary: item.text,
          source: 'fmp',
        }))
      }),
```

Add new methods:

```typescript
    fetchGlobalNews: (_currDate: string, _lookbackDays = 7, limit = 10): Promise<NewsItem[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/stock_news`, { searchParams: { limit, apikey: apiKey } })
          .json()
        const items = FmpNewsSchema.parse(raw)
        return items.map(item => ({
          title: item.title,
          url: item.url,
          publishedAt: item.publishedDate,
          summary: item.text,
          source: 'fmp',
        }))
      }),

    fetchOHLCV: (symbol: string, startDate: string, endDate: string): Promise<OHLCVBar[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/historical-price-full/${symbol}`, {
            searchParams: { from: startDate, to: endDate, apikey: apiKey },
          })
          .json()
        const data = FmpHistoricalSchema.parse(raw)
        return data.historical
          .map(bar => ({
            date: bar.date,
            open: bar.open,
            high: bar.high,
            low: bar.low,
            close: bar.adjClose ?? bar.close,
            volume: bar.volume,
            source: 'fmp' as const,
          }))
          .sort((a, b) => a.date.localeCompare(b.date))
      }),

    fetchFundamentals: (symbol: string, _currDate?: string): Promise<FundamentalsResult> =>
      limiter.schedule(async () => {
        const profileRaw = await ky.get(`${baseUrl}/profile/${symbol}`, { searchParams: { apikey: apiKey } }).json()
        const profile = FmpProfileSchema.parse(profileRaw)
        const metricsRaw = await ky.get(`${baseUrl}/key-metrics/${symbol}`, { searchParams: { apikey: apiKey, limit: 1 } }).json()
        const metrics = FmpKeyMetricsSchema.parse(metricsRaw)
        return { symbol, ...(profile[0] ?? {}), ...(metrics[0] ?? {}), source: 'fmp' } as FundamentalsResult
      }),

    fetchBalanceSheet: (symbol: string, freq: StatementFrequency = 'quarterly', _currDate?: string): Promise<FinancialStatement> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/balance-sheet-statement/${symbol}`, {
            searchParams: { period: freq === 'quarterly' ? 'quarter' : 'annual', apikey: apiKey },
          })
          .json()
        const data = FmpStatementSchema.parse(raw)
        return {
          symbol,
          freq,
          reports: data.map(r => ({ fiscalDateEnding: r.date as string, ...r })),
          source: 'fmp',
        }
      }),

    fetchCashFlow: (symbol: string, freq: StatementFrequency = 'quarterly', _currDate?: string): Promise<FinancialStatement> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/cash-flow-statement/${symbol}`, {
            searchParams: { period: freq === 'quarterly' ? 'quarter' : 'annual', apikey: apiKey },
          })
          .json()
        const data = FmpStatementSchema.parse(raw)
        return {
          symbol,
          freq,
          reports: data.map(r => ({ fiscalDateEnding: r.date as string, ...r })),
          source: 'fmp',
        }
      }),

    fetchIncomeStatement: (symbol: string, freq: StatementFrequency = 'quarterly', _currDate?: string): Promise<FinancialStatement> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/income-statement/${symbol}`, {
            searchParams: { period: freq === 'quarterly' ? 'quarter' : 'annual', apikey: apiKey },
          })
          .json()
        const data = FmpStatementSchema.parse(raw)
        return {
          symbol,
          freq,
          reports: data.map(r => ({ fiscalDateEnding: r.date as string, ...r })),
          source: 'fmp',
        }
      }),

    fetchInsiderTransactions: (symbol: string): Promise<InsiderTransaction[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/insider-trading`, {
            searchParams: { symbol, apikey: apiKey },
          })
          .json()
        const data = FmpInsiderSchema.parse(raw)
        return data.map(t => ({
          date: t.transactionDate,
          insider: t.reportingName,
          title: '',
          transactionType: t.transactionType,
          shares: t.securitiesTransacted,
          value: t.securitiesTransacted * t.price,
          source: 'fmp',
        }))
      }),
```

- [ ] **Step 4: Run all FMP tests**

Run: `npx vitest run tests/providers/fmp.test.ts`
Expected: All tests pass.

- [ ] **Step 5: Run full test suite**

Run: `npx vitest run`
Expected: All tests pass.

- [ ] **Step 6: Commit**

```bash
git add src/providers/fmp.ts tests/providers/fmp.test.ts
git commit -m "feat(fmp): add OHLCV, fundamentals, financial statements, insider transactions, global news; enhance news date filtering"
```

---

### Task 4: TwelveData provider expansion

**Files:**
- Modify: `src/providers/twelvedata.ts`
- Modify: `tests/providers/twelvedata.test.ts`

Add 7 new methods. TwelveData uses `apikey` query param.

> **Note for implementer:** The TwelveData `/press_releases` response shape may be wrapped in an object (`{ press_releases: [...] }`) rather than a bare array. The Zod schema below assumes a bare array based on documentation review. Verify against the actual API response and adjust the schema if needed. The fundamentals endpoints (`/balance_sheet`, `/cash_flow`, `/income_statement`) are known to wrap their data in objects and the plan accounts for this.

- [ ] **Step 1: Write failing tests for TwelveData new methods**

Add to `tests/providers/twelvedata.test.ts`:

```typescript
import type { OHLCVBar, FundamentalsResult, FinancialStatement, InsiderTransaction, NewsItem } from '../../src/providers/base.js'

  it('fetchOHLCV returns daily time series bars', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        values: [
          { datetime: '2026-04-11', open: '150.0', high: '155.0', low: '149.0', close: '153.0', volume: '5000000' },
        ],
      }),
    } as any)

    const provider = createTwelveDataProvider('key', 'https://api.twelvedata.com', { rateLimitMinTime: 0 })
    const result: OHLCVBar[] = await provider.fetchOHLCV!('AAPL', '2026-04-01', '2026-04-12')

    expect(result).toHaveLength(1)
    expect(result[0].close).toBe(153.0)
    expect(result[0].source).toBe('twelvedata')
  })

  it('fetchNews returns press releases as news items', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue([
        { title: 'Apple Q2 Results', date: '2026-04-11 16:30:00', text: 'Earnings summary' },
      ]),
    } as any)

    const provider = createTwelveDataProvider('key', 'https://api.twelvedata.com', { rateLimitMinTime: 0 })
    const result: NewsItem[] = await provider.fetchNews!('AAPL')

    expect(result).toHaveLength(1)
    expect(result[0].title).toBe('Apple Q2 Results')
    expect(result[0].source).toBe('twelvedata')
  })

  it('fetchFundamentals merges profile and statistics', async () => {
    vi.mocked(ky.get)
      .mockReturnValueOnce({
        json: vi.fn().mockResolvedValue({
          name: 'Apple Inc', exchange: 'NASDAQ', sector: 'Technology',
        }),
      } as any)
      .mockReturnValueOnce({
        json: vi.fn().mockResolvedValue({
          statistics: { valuations_metrics: { pe_ratio: 28.5 }, financials: { beta: 1.2 } },
        }),
      } as any)

    const provider = createTwelveDataProvider('key', 'https://api.twelvedata.com', { rateLimitMinTime: 0 })
    const result: FundamentalsResult = await provider.fetchFundamentals!('AAPL')

    expect(result.symbol).toBe('AAPL')
    expect((result as any).name).toBe('Apple Inc')
    expect(result.source).toBe('twelvedata')
  })

  it('fetchBalanceSheet returns quarterly balance sheet', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        balance_sheet: [
          { fiscal_date: '2026-03-31', assets: { total_assets: 350000000000 } },
        ],
      }),
    } as any)

    const provider = createTwelveDataProvider('key', 'https://api.twelvedata.com', { rateLimitMinTime: 0 })
    const result: FinancialStatement = await provider.fetchBalanceSheet!('AAPL', 'quarterly')

    expect(result.symbol).toBe('AAPL')
    expect(result.freq).toBe('quarterly')
    expect(result.reports[0].fiscalDateEnding).toBe('2026-03-31')
  })

  it('fetchCashFlow returns cash flow data', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        cash_flow: [
          { fiscal_date: '2025-12-31', operating_cash_flow: 110000000000 },
        ],
      }),
    } as any)

    const provider = createTwelveDataProvider('key', 'https://api.twelvedata.com', { rateLimitMinTime: 0 })
    const result: FinancialStatement = await provider.fetchCashFlow!('AAPL', 'annual')

    expect(result.reports[0].fiscalDateEnding).toBe('2025-12-31')
  })

  it('fetchIncomeStatement returns income data', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        income_statement: [
          { fiscal_date: '2026-03-31', revenue: 95000000000 },
        ],
      }),
    } as any)

    const provider = createTwelveDataProvider('key', 'https://api.twelvedata.com', { rateLimitMinTime: 0 })
    const result: FinancialStatement = await provider.fetchIncomeStatement!('AAPL', 'quarterly')

    expect(result.reports[0].fiscalDateEnding).toBe('2026-03-31')
  })

  it('fetchInsiderTransactions returns mapped transactions', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        insider_transactions: [
          { full_name: 'Tim Cook', transaction_date: '2026-04-01', transaction_type: 'Sale', shares: 10000, value: 1750000 },
        ],
      }),
    } as any)

    const provider = createTwelveDataProvider('key', 'https://api.twelvedata.com', { rateLimitMinTime: 0 })
    const result: InsiderTransaction[] = await provider.fetchInsiderTransactions!('AAPL')

    expect(result).toHaveLength(1)
    expect(result[0].insider).toBe('Tim Cook')
    expect(result[0].source).toBe('twelvedata')
  })
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/providers/twelvedata.test.ts`
Expected: New tests fail, existing 1 passes.

- [ ] **Step 3: Add Zod schemas and implement all new methods in twelvedata.ts**

Add new imports:

```typescript
import type { Provider, QuoteResult, NewsItem, OHLCVBar, FundamentalsResult, FinancialStatement, InsiderTransaction, StatementFrequency } from './base.js'
```

Add new Zod schemas:

```typescript
const TwelveDataTimeSeriesSchema = z.object({
  values: z.array(z.object({
    datetime: z.string(),
    open: z.string(),
    high: z.string(),
    low: z.string(),
    close: z.string(),
    volume: z.string(),
  })).default([]),
})

const TwelveDataPressReleaseSchema = z.array(z.object({
  title: z.string(),
  date: z.string(),
  text: z.string().default(''),
}))

const TwelveDataProfileSchema = z.record(z.string(), z.any())

const TwelveDataStatisticsSchema = z.object({
  statistics: z.record(z.string(), z.any()).default({}),
}).passthrough()

const TwelveDataStatementSchema = z.record(
  z.string(),
  z.array(z.record(z.string(), z.any())).default([]),
).passthrough()

const TwelveDataInsiderSchema = z.object({
  insider_transactions: z.array(z.object({
    full_name: z.string(),
    transaction_date: z.string(),
    transaction_type: z.string().default(''),
    shares: z.number().default(0),
    value: z.number().default(0),
  })).default([]),
})
```

Add all new methods to the returned provider object:

```typescript
    fetchOHLCV: (symbol: string, startDate: string, endDate: string): Promise<OHLCVBar[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/time_series`, {
            searchParams: { symbol, interval: '1day', start_date: startDate, end_date: endDate, apikey: apiKey },
          })
          .json()
        const data = TwelveDataTimeSeriesSchema.parse(raw)
        return data.values
          .map(v => ({
            date: v.datetime.slice(0, 10),
            open: parseFloat(v.open),
            high: parseFloat(v.high),
            low: parseFloat(v.low),
            close: parseFloat(v.close),
            volume: parseFloat(v.volume),
            source: 'twelvedata' as const,
          }))
          .sort((a, b) => a.date.localeCompare(b.date))
      }),

    fetchNews: (symbol: string, _startDate?: string, _endDate?: string, limit = 10): Promise<NewsItem[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/press_releases`, {
            searchParams: { symbol, apikey: apiKey },
          })
          .json()
        const items = TwelveDataPressReleaseSchema.parse(raw)
        return items.slice(0, limit).map(item => ({
          title: item.title,
          url: '',
          publishedAt: item.date,
          summary: item.text.slice(0, 500),
          source: 'twelvedata',
        }))
      }),

    fetchFundamentals: (symbol: string, _currDate?: string): Promise<FundamentalsResult> =>
      limiter.schedule(async () => {
        const profileRaw = await ky.get(`${baseUrl}/profile`, { searchParams: { symbol, apikey: apiKey } }).json()
        const profile = TwelveDataProfileSchema.parse(profileRaw)
        const statsRaw = await ky.get(`${baseUrl}/statistics`, { searchParams: { symbol, apikey: apiKey } }).json()
        const stats = TwelveDataStatisticsSchema.parse(statsRaw)
        return { symbol, ...profile, ...stats.statistics, source: 'twelvedata' } as FundamentalsResult
      }),

    fetchBalanceSheet: (symbol: string, freq: StatementFrequency = 'quarterly', _currDate?: string): Promise<FinancialStatement> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/balance_sheet`, {
            searchParams: { symbol, period: freq, apikey: apiKey },
          })
          .json()
        const data = TwelveDataStatementSchema.parse(raw)
        const entries = data.balance_sheet ?? []
        return {
          symbol,
          freq,
          reports: entries.map((r: any) => ({ fiscalDateEnding: r.fiscal_date as string, ...r })),
          source: 'twelvedata',
        }
      }),

    fetchCashFlow: (symbol: string, freq: StatementFrequency = 'quarterly', _currDate?: string): Promise<FinancialStatement> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/cash_flow`, {
            searchParams: { symbol, period: freq, apikey: apiKey },
          })
          .json()
        const data = TwelveDataStatementSchema.parse(raw)
        const entries = data.cash_flow ?? []
        return {
          symbol,
          freq,
          reports: entries.map((r: any) => ({ fiscalDateEnding: r.fiscal_date as string, ...r })),
          source: 'twelvedata',
        }
      }),

    fetchIncomeStatement: (symbol: string, freq: StatementFrequency = 'quarterly', _currDate?: string): Promise<FinancialStatement> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/income_statement`, {
            searchParams: { symbol, period: freq, apikey: apiKey },
          })
          .json()
        const data = TwelveDataStatementSchema.parse(raw)
        const entries = data.income_statement ?? []
        return {
          symbol,
          freq,
          reports: entries.map((r: any) => ({ fiscalDateEnding: r.fiscal_date as string, ...r })),
          source: 'twelvedata',
        }
      }),

    fetchInsiderTransactions: (symbol: string): Promise<InsiderTransaction[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/insider_transactions`, {
            searchParams: { symbol, apikey: apiKey },
          })
          .json()
        const data = TwelveDataInsiderSchema.parse(raw)
        return data.insider_transactions.map(t => ({
          date: t.transaction_date,
          insider: t.full_name,
          title: '',
          transactionType: t.transaction_type,
          shares: t.shares,
          value: t.value,
          source: 'twelvedata',
        }))
      }),
```

- [ ] **Step 4: Run all TwelveData tests**

Run: `npx vitest run tests/providers/twelvedata.test.ts`
Expected: All tests pass.

- [ ] **Step 5: Run full test suite**

Run: `npx vitest run`
Expected: All tests pass.

- [ ] **Step 6: Commit**

```bash
git add src/providers/twelvedata.ts tests/providers/twelvedata.test.ts
git commit -m "feat(twelvedata): add OHLCV, fundamentals, financial statements, insider transactions, news via press releases"
```

---

### Task 5: Marketaux provider enhancement

**Files:**
- Modify: `src/providers/marketaux.ts`
- Modify: `tests/providers/marketaux.test.ts`

Enhance fetchNews with date filtering and add fetchGlobalNews.

- [ ] **Step 1: Write failing tests**

Add to `tests/providers/marketaux.test.ts`:

```typescript
  it('fetchNews passes date params when provided', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        data: [
          { title: 'News', url: 'https://x.com', published_at: '2026-04-10', description: 'S' },
        ],
      }),
    } as any)

    const provider = createMarketauxProvider('key', 'https://api.marketaux.com/v1', { rateLimitMinTime: 0 })
    await provider.fetchNews!('AAPL', '2026-04-01', '2026-04-10', 5)

    expect(vi.mocked(ky.get)).toHaveBeenCalledWith(
      'https://api.marketaux.com/v1/news/all',
      expect.objectContaining({
        searchParams: expect.objectContaining({
          published_after: '2026-04-01',
          published_before: '2026-04-10',
        }),
      }),
    )
  })

  it('fetchGlobalNews returns news without symbol filter', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        data: [
          { title: 'Global market news', url: 'https://x.com', published_at: '2026-04-12', description: 'Summary' },
        ],
      }),
    } as any)

    const provider = createMarketauxProvider('key', 'https://api.marketaux.com/v1', { rateLimitMinTime: 0 })
    const result = await provider.fetchGlobalNews!('2026-04-12', 7, 10)

    expect(result).toHaveLength(1)
    expect(result[0].source).toBe('marketaux')
    // Verify symbols param is NOT included in the request
    const callArgs = vi.mocked(ky.get).mock.calls[0][1] as any
    expect(callArgs.searchParams.symbols).toBeUndefined()
  })
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/providers/marketaux.test.ts`
Expected: New tests fail, existing 2 pass.

- [ ] **Step 3: Implement date filtering and fetchGlobalNews**

Update `fetchNews` in `src/providers/marketaux.ts` to pass date params:

```typescript
    fetchNews: (symbol: string, startDate?: string, endDate?: string, limit = 10): Promise<NewsItem[]> =>
      limiter.schedule(async () => {
        const params: Record<string, string | number> = { symbols: symbol, limit, api_token: apiKey }
        if (startDate) params.published_after = startDate
        if (endDate) params.published_before = endDate
        const raw = await ky
          .get(`${baseUrl}/news/all`, { searchParams: params })
          .json()
        const data = MarketauxSchema.parse(raw)
        return data.data.map(item => ({
          title: item.title,
          url: item.url,
          publishedAt: item.published_at,
          summary: item.description,
          source: 'marketaux',
        }))
      }),
```

Add `fetchGlobalNews` import and method:

```typescript
import type { Provider, NewsItem } from './base.js'

    fetchGlobalNews: (_currDate: string, _lookbackDays = 7, limit = 10): Promise<NewsItem[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/news/all`, {
            searchParams: { limit, api_token: apiKey },
          })
          .json()
        const data = MarketauxSchema.parse(raw)
        return data.data.map(item => ({
          title: item.title,
          url: item.url,
          publishedAt: item.published_at,
          summary: item.description,
          source: 'marketaux',
        }))
      }),
```

- [ ] **Step 4: Run all Marketaux tests**

Run: `npx vitest run tests/providers/marketaux.test.ts`
Expected: All tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/providers/marketaux.ts tests/providers/marketaux.test.ts
git commit -m "feat(marketaux): add global news and date filtering for news"
```

---

### Task 6: FRED provider expansion

**Files:**
- Modify: `src/providers/fred.ts`
- Modify: `tests/providers/fred.test.ts`

Add 4 new methods: fetchSeriesSearch, fetchSeriesMetadata, fetchCategories, fetchReleases.

- [ ] **Step 1: Write failing tests**

Add to `tests/providers/fred.test.ts`:

```typescript
import type { EconomicSeriesInfo, EconomicCategory, EconomicRelease } from '../../src/providers/base.js'

  it('fetchSeriesSearch returns matching series', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        seriess: [
          {
            id: 'GDP', title: 'Gross Domestic Product', frequency: 'Quarterly',
            units: 'Billions of Dollars', seasonal_adjustment: 'Seasonally Adjusted',
            last_updated: '2026-03-28 07:46:02-05', observation_start: '1947-01-01', observation_end: '2025-10-01',
          },
        ],
      }),
    } as any)

    const provider = createFredProvider('key', 'https://api.stlouisfed.org/fred', { rateLimitMinTime: 0 })
    const result: EconomicSeriesInfo[] = await provider.fetchSeriesSearch!('GDP', 10)

    expect(result).toHaveLength(1)
    expect(result[0].seriesId).toBe('GDP')
    expect(result[0].title).toBe('Gross Domestic Product')
    expect(result[0].source).toBe('fred')
  })

  it('fetchSeriesMetadata returns series info', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        seriess: [
          {
            id: 'FEDFUNDS', title: 'Federal Funds Effective Rate', frequency: 'Monthly',
            units: 'Percent', seasonal_adjustment: 'Not Seasonally Adjusted',
            last_updated: '2026-04-01 15:16:05-05', observation_start: '1954-07-01', observation_end: '2026-03-01',
          },
        ],
      }),
    } as any)

    const provider = createFredProvider('key', 'https://api.stlouisfed.org/fred', { rateLimitMinTime: 0 })
    const result: EconomicSeriesInfo = await provider.fetchSeriesMetadata!('FEDFUNDS')

    expect(result.seriesId).toBe('FEDFUNDS')
    expect(result.frequency).toBe('Monthly')
    expect(result.source).toBe('fred')
  })

  it('fetchCategories returns category with children', async () => {
    vi.mocked(ky.get)
      .mockReturnValueOnce({
        json: vi.fn().mockResolvedValue({
          categories: [{ id: 0, name: 'Categories', parent_id: 0 }],
        }),
      } as any)
      .mockReturnValueOnce({
        json: vi.fn().mockResolvedValue({
          categories: [
            { id: 32991, name: 'Money, Banking, & Finance', parent_id: 0 },
            { id: 10, name: 'Population, Employment, & Labor Markets', parent_id: 0 },
          ],
        }),
      } as any)

    const provider = createFredProvider('key', 'https://api.stlouisfed.org/fred', { rateLimitMinTime: 0 })
    const result: EconomicCategory = await provider.fetchCategories!(0)

    expect(result.id).toBe(0)
    expect(result.name).toBe('Categories')
    expect(result.children).toHaveLength(2)
    expect(result.children![0].name).toBe('Money, Banking, & Finance')
    expect(result.source).toBe('fred')
  })

  it('fetchReleases returns release list', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        releases: [
          {
            id: 53, name: 'Gross Domestic Product', press_release: true,
            link: 'https://www.bea.gov/data/gdp', last_updated: '2026-03-27',
          },
        ],
      }),
    } as any)

    const provider = createFredProvider('key', 'https://api.stlouisfed.org/fred', { rateLimitMinTime: 0 })
    const result: EconomicRelease[] = await provider.fetchReleases!(10)

    expect(result).toHaveLength(1)
    expect(result[0].id).toBe(53)
    expect(result[0].name).toBe('Gross Domestic Product')
    expect(result[0].source).toBe('fred')
  })
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/providers/fred.test.ts`
Expected: New tests fail, existing 2 pass.

- [ ] **Step 3: Add Zod schemas and implement new methods in fred.ts**

Add new imports:

```typescript
import type { Provider, EconomicSeriesResult, EconomicSeriesInfo, EconomicCategory, EconomicRelease } from './base.js'
```

Add Zod schemas:

```typescript
const FredSeriesSearchSchema = z.object({
  seriess: z.array(z.object({
    id: z.string(),
    title: z.string(),
    frequency: z.string(),
    units: z.string(),
    seasonal_adjustment: z.string(),
    last_updated: z.string(),
    observation_start: z.string(),
    observation_end: z.string(),
  })).default([]),
})

const FredCategorySchema = z.object({
  categories: z.array(z.object({
    id: z.number(),
    name: z.string(),
    parent_id: z.number(),
  })).default([]),
})

const FredReleasesSchema = z.object({
  releases: z.array(z.object({
    id: z.number(),
    name: z.string(),
    press_release: z.boolean().default(false),
    link: z.string().optional(),
    last_updated: z.string().optional(),
  })).default([]),
})
```

Add new methods to the returned provider object:

```typescript
    fetchSeriesSearch: (query: string, limit = 20): Promise<EconomicSeriesInfo[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/series/search`, {
            searchParams: { search_text: query, limit, api_key: apiKey, file_type: 'json' },
          })
          .json()
        const data = FredSeriesSearchSchema.parse(raw)
        return data.seriess.map(s => ({
          seriesId: s.id,
          title: s.title,
          frequency: s.frequency,
          units: s.units,
          seasonalAdjustment: s.seasonal_adjustment,
          lastUpdated: s.last_updated,
          observationStart: s.observation_start,
          observationEnd: s.observation_end,
          source: 'fred',
        }))
      }),

    fetchSeriesMetadata: (seriesId: string): Promise<EconomicSeriesInfo> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/series`, {
            searchParams: { series_id: seriesId, api_key: apiKey, file_type: 'json' },
          })
          .json()
        const data = FredSeriesSearchSchema.parse(raw)
        const s = data.seriess[0]
        if (!s) throw new Error(`FRED series not found: ${seriesId}`)
        return {
          seriesId: s.id,
          title: s.title,
          frequency: s.frequency,
          units: s.units,
          seasonalAdjustment: s.seasonal_adjustment,
          lastUpdated: s.last_updated,
          observationStart: s.observation_start,
          observationEnd: s.observation_end,
          source: 'fred',
        }
      }),

    fetchCategories: (categoryId = 0): Promise<EconomicCategory> =>
      limiter.schedule(async () => {
        const catRaw = await ky.get(`${baseUrl}/category`, { searchParams: { category_id: categoryId, api_key: apiKey, file_type: 'json' } }).json()
        const childrenRaw = await ky.get(`${baseUrl}/category/children`, { searchParams: { category_id: categoryId, api_key: apiKey, file_type: 'json' } }).json()
        const cat = FredCategorySchema.parse(catRaw)
        const children = FredCategorySchema.parse(childrenRaw)
        const self = cat.categories[0]
        if (!self) throw new Error(`FRED category not found: ${categoryId}`)
        return {
          id: self.id,
          name: self.name,
          parentId: self.parent_id === self.id ? null : self.parent_id,
          children: children.categories.map(c => ({
            id: c.id,
            name: c.name,
            parentId: c.parent_id,
            source: 'fred',
          })),
          source: 'fred',
        }
      }),

    fetchReleases: (limit = 20): Promise<EconomicRelease[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/releases`, {
            searchParams: { limit, api_key: apiKey, file_type: 'json' },
          })
          .json()
        const data = FredReleasesSchema.parse(raw)
        return data.releases.map(r => ({
          id: r.id,
          name: r.name,
          pressRelease: r.press_release,
          link: r.link,
          lastUpdated: r.last_updated ?? '',
          source: 'fred',
        }))
      }),
```

- [ ] **Step 4: Run all FRED tests**

Run: `npx vitest run tests/providers/fred.test.ts`
Expected: All tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/providers/fred.ts tests/providers/fred.test.ts
git commit -m "feat(fred): add series search, series metadata, categories, and releases"
```

---

### Task 7: FRED new routes

**Files:**
- Modify: `src/routes/provider.ts`
- Modify: `tests/routes/provider.test.ts`

Add 4 new FRED-specific routes.

- [ ] **Step 1: Write failing tests for new FRED routes**

Add to `tests/routes/provider.test.ts`:

```typescript
const fullFredProvider: Provider = {
  name: 'fred',
  fetchEconomicSeries: async seriesId => [
    { seriesId, value: 28500, date: '2026-01-01', source: 'fred' },
  ],
  fetchSeriesSearch: async (query, limit) => [
    { seriesId: 'GDP', title: 'Gross Domestic Product', frequency: 'Quarterly', units: 'Billions of Dollars', seasonalAdjustment: 'SA', lastUpdated: '2026-03-28', observationStart: '1947-01-01', observationEnd: '2025-10-01', source: 'fred' },
  ],
  fetchSeriesMetadata: async (seriesId) => ({
    seriesId, title: 'GDP', frequency: 'Quarterly', units: 'Billions', seasonalAdjustment: 'SA', lastUpdated: '2026-03-28', observationStart: '1947-01-01', observationEnd: '2025-10-01', source: 'fred',
  }),
  fetchCategories: async (categoryId) => ({
    id: categoryId ?? 0, name: 'Root', parentId: null, children: [], source: 'fred',
  }),
  fetchReleases: async () => [
    { id: 53, name: 'GDP', pressRelease: true, lastUpdated: '2026-03-27', source: 'fred' },
  ],
}

describe('GET /v1/provider/fred/series-search', () => {
  it('returns search results', async () => {
    const app = new Hono()
    app.route('/v1/provider', createProviderRouter([fullFredProvider]))

    const res = await app.request('/v1/provider/fred/series-search?q=GDP&limit=10')
    expect(res.status).toBe(200)
    const body = await res.json() as any[]
    expect(body[0].seriesId).toBe('GDP')
  })
})

describe('GET /v1/provider/fred/series-metadata/:seriesId', () => {
  it('returns series metadata', async () => {
    const app = new Hono()
    app.route('/v1/provider', createProviderRouter([fullFredProvider]))

    const res = await app.request('/v1/provider/fred/series-metadata/GDP')
    expect(res.status).toBe(200)
    const body = await res.json() as any
    expect(body.seriesId).toBe('GDP')
  })
})

describe('GET /v1/provider/fred/categories/:categoryId', () => {
  it('returns category with children', async () => {
    const app = new Hono()
    app.route('/v1/provider', createProviderRouter([fullFredProvider]))

    const res = await app.request('/v1/provider/fred/categories/0')
    expect(res.status).toBe(200)
    const body = await res.json() as any
    expect(body.id).toBe(0)
    expect(body.name).toBe('Root')
  })

  it('returns root category when categoryId is omitted', async () => {
    const app = new Hono()
    app.route('/v1/provider', createProviderRouter([fullFredProvider]))

    const res = await app.request('/v1/provider/fred/categories')
    expect(res.status).toBe(200)
    const body = await res.json() as any
    expect(body.id).toBe(0)
  })
})

describe('GET /v1/provider/fred/releases', () => {
  it('returns releases list', async () => {
    const app = new Hono()
    app.route('/v1/provider', createProviderRouter([fullFredProvider]))

    const res = await app.request('/v1/provider/fred/releases?limit=10')
    expect(res.status).toBe(200)
    const body = await res.json() as any[]
    expect(body[0].id).toBe(53)
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/routes/provider.test.ts`
Expected: New tests fail (404), existing tests pass.

- [ ] **Step 3: Add routes to provider.ts**

Add these routes BEFORE the existing `fred/series/:seriesId` route in `src/routes/provider.ts`:

```typescript
  app.get('/fred/series-search', async c => {
    const provider = registry.get('fred')
    if (!provider?.fetchSeriesSearch) return c.json({ error: 'FRED provider not enabled or does not support series search' }, 404)
    const q = c.req.query('q') ?? ''
    const limit = Math.max(1, Number(c.req.query('limit')) || 20)
    try {
      return c.json(await provider.fetchSeriesSearch(q, limit))
    } catch (err) {
      const { status, message } = errorResponse(err)
      return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
    }
  })

  app.get('/fred/series-metadata/:seriesId', async c => {
    const provider = registry.get('fred')
    if (!provider?.fetchSeriesMetadata) return c.json({ error: 'FRED provider not enabled or does not support series metadata' }, 404)
    const seriesId = c.req.param('seriesId')
    try {
      return c.json(await provider.fetchSeriesMetadata(seriesId))
    } catch (err) {
      const { status, message } = errorResponse(err)
      return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
    }
  })

  app.get('/fred/categories/:categoryId?', async c => {
    const provider = registry.get('fred')
    if (!provider?.fetchCategories) return c.json({ error: 'FRED provider not enabled or does not support categories' }, 404)
    const categoryId = Number(c.req.param('categoryId')) || 0
    try {
      return c.json(await provider.fetchCategories(categoryId))
    } catch (err) {
      const { status, message } = errorResponse(err)
      return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
    }
  })

  app.get('/fred/releases', async c => {
    const provider = registry.get('fred')
    if (!provider?.fetchReleases) return c.json({ error: 'FRED provider not enabled or does not support releases' }, 404)
    const limit = Math.max(1, Number(c.req.query('limit')) || 20)
    try {
      return c.json(await provider.fetchReleases(limit))
    } catch (err) {
      const { status, message } = errorResponse(err)
      return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
    }
  })
```

- [ ] **Step 4: Run all route tests**

Run: `npx vitest run tests/routes/provider.test.ts`
Expected: All tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/routes/provider.ts tests/routes/provider.test.ts
git commit -m "feat(routes): add FRED series-search, series-metadata, categories, releases routes"
```

---

### Task 8: Aggregation layer expansion

**Files:**
- Modify: `src/aggregator/index.ts`
- Modify: `src/routes/aggregate.ts`
- Modify: `tests/aggregator/index.test.ts`
- Modify: `tests/routes/aggregate.test.ts`

Add 3 new aggregation functions + routes.

- [ ] **Step 1: Write failing tests for new aggregation functions**

Add to `tests/aggregator/index.test.ts`:

```typescript
import { aggregateQuote, aggregateNews, aggregateOHLCV, aggregateFundamentals, aggregateEconomicSeries } from '../../src/aggregator/index.js'

const makeOHLCVProvider = (name: string): Provider => ({
  name,
  fetchOHLCV: async () => [{
    date: '2026-04-11', open: 100, high: 105, low: 99, close: 102, volume: 5000000, source: name,
  }],
})

const makeFundamentalsProvider = (name: string): Provider => ({
  name,
  fetchFundamentals: async (symbol) => ({ symbol, peRatio: 28.5, source: name }),
})

const makeEconomicProvider = (name: string): Provider => ({
  name,
  fetchEconomicSeries: async (seriesId) => [
    { seriesId, value: 28500, date: '2026-01-01', source: name },
  ],
})

describe('aggregateOHLCV', () => {
  it('collects OHLCV from capable providers', async () => {
    const providers: Provider[] = [
      makeOHLCVProvider('alpha'),
      makeOHLCVProvider('beta'),
      { name: 'no-ohlcv' },
    ]
    const result = await aggregateOHLCV(providers, 'AAPL', '2026-04-01', '2026-04-12')
    expect(result.data).toHaveLength(2)
    expect(result.errors).toHaveLength(0)
  })

  it('classifies errors like aggregateQuote', async () => {
    const failing: Provider = {
      name: 'fail',
      fetchOHLCV: async () => { throw new Error('boom') },
    }
    const result = await aggregateOHLCV([failing], 'AAPL', '2026-04-01', '2026-04-12')
    expect(result.errors[0].reason).toBe('unknown')
  })
})

describe('aggregateFundamentals', () => {
  it('collects fundamentals from capable providers', async () => {
    const result = await aggregateFundamentals(
      [makeFundamentalsProvider('a'), makeFundamentalsProvider('b'), { name: 'c' }],
      'AAPL',
    )
    expect(result.data).toHaveLength(2)
    expect(result.errors).toHaveLength(0)
  })
})

describe('aggregateEconomicSeries', () => {
  it('collects economic data from capable providers', async () => {
    const result = await aggregateEconomicSeries(
      [makeEconomicProvider('fred'), { name: 'no-econ' }],
      'GDP',
    )
    expect(result.data).toHaveLength(1)
    expect(result.errors).toHaveLength(0)
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/aggregator/index.test.ts`
Expected: New tests fail (functions don't exist), existing tests pass.

- [ ] **Step 3: Implement aggregation functions in aggregator/index.ts**

Add new imports and update existing ones:

```typescript
import type {
  Provider,
  QuoteResult,
  NewsItem,
  OHLCVBar,
  FundamentalsResult,
  EconomicSeriesResult,
  ProviderError,
} from '../providers/base.js'
```

Add 3 new functions after existing `aggregateNews`:

```typescript
export async function aggregateOHLCV(
  providers: Provider[],
  symbol: string,
  startDate: string,
  endDate: string,
): Promise<AggregateResponse<OHLCVBar[]>> {
  const capable = providers.filter(p => p.fetchOHLCV !== undefined)
  const settled = await Promise.allSettled(capable.map(p => p.fetchOHLCV!(symbol, startDate, endDate)))

  const data: OHLCVBar[][] = []
  const errors: ProviderError[] = []
  settled.forEach((result, i) => {
    if (result.status === 'fulfilled') data.push(result.value)
    else errors.push(classifyError(capable[i].name, result.reason))
  })
  return { data, errors }
}

export async function aggregateFundamentals(
  providers: Provider[],
  symbol: string,
  currDate?: string,
): Promise<AggregateResponse<FundamentalsResult>> {
  const capable = providers.filter(p => p.fetchFundamentals !== undefined)
  const settled = await Promise.allSettled(capable.map(p => p.fetchFundamentals!(symbol, currDate)))

  const data: FundamentalsResult[] = []
  const errors: ProviderError[] = []
  settled.forEach((result, i) => {
    if (result.status === 'fulfilled') data.push(result.value)
    else errors.push(classifyError(capable[i].name, result.reason))
  })
  return { data, errors }
}

export async function aggregateEconomicSeries(
  providers: Provider[],
  seriesId: string,
): Promise<AggregateResponse<EconomicSeriesResult[]>> {
  const capable = providers.filter(p => p.fetchEconomicSeries !== undefined)
  const settled = await Promise.allSettled(capable.map(p => p.fetchEconomicSeries!(seriesId)))

  const data: EconomicSeriesResult[][] = []
  const errors: ProviderError[] = []
  settled.forEach((result, i) => {
    if (result.status === 'fulfilled') data.push(result.value)
    else errors.push(classifyError(capable[i].name, result.reason))
  })
  return { data, errors }
}
```

- [ ] **Step 4: Run aggregator tests**

Run: `npx vitest run tests/aggregator/index.test.ts`
Expected: All tests pass.

- [ ] **Step 5: Write failing tests for new aggregate routes**

Add to `tests/routes/aggregate.test.ts`:

```typescript
describe('GET /v1/aggregate/ohlcv/:symbol', () => {
  it('returns 200 with OHLCV data from multiple providers', async () => {
    const p1: Provider = {
      name: 'a',
      fetchOHLCV: async () => [{ date: '2026-04-11', open: 100, high: 105, low: 99, close: 102, volume: 5000000, source: 'a' }],
    }
    const app = new Hono()
    app.route('/v1/aggregate', createAggregateRouter([p1]))

    const res = await app.request('/v1/aggregate/ohlcv/AAPL?start=2026-04-01&end=2026-04-12')
    expect(res.status).toBe(200)
    const body = await res.json() as any
    expect(body.data).toHaveLength(1)
  })
})

describe('GET /v1/aggregate/fundamentals/:symbol', () => {
  it('returns 200 with fundamentals from multiple providers', async () => {
    const p1: Provider = {
      name: 'a',
      fetchFundamentals: async (symbol) => ({ symbol, peRatio: 28.5, source: 'a' }),
    }
    const app = new Hono()
    app.route('/v1/aggregate', createAggregateRouter([p1]))

    const res = await app.request('/v1/aggregate/fundamentals/AAPL')
    expect(res.status).toBe(200)
    const body = await res.json() as any
    expect(body.data).toHaveLength(1)
  })
})

describe('GET /v1/aggregate/economic-series/:seriesId', () => {
  it('returns 200 with economic data', async () => {
    const p1: Provider = {
      name: 'fred',
      fetchEconomicSeries: async (id) => [{ seriesId: id, value: 28500, date: '2026-01-01', source: 'fred' }],
    }
    const app = new Hono()
    app.route('/v1/aggregate', createAggregateRouter([p1]))

    const res = await app.request('/v1/aggregate/economic-series/GDP')
    expect(res.status).toBe(200)
    const body = await res.json() as any
    expect(body.data).toHaveLength(1)
  })
})
```

- [ ] **Step 6: Add aggregate routes**

Update `src/routes/aggregate.ts`:

```typescript
import { aggregateQuote, aggregateNews, aggregateOHLCV, aggregateFundamentals, aggregateEconomicSeries } from '../aggregator/index.js'

  // Add after existing news route:

  app.get('/ohlcv/:symbol', async c => {
    const symbol = c.req.param('symbol')
    const start = c.req.query('start')
    const end = c.req.query('end')
    if (!start || !end) return c.json({ error: 'start and end query parameters are required' }, 400)
    return c.json(await aggregateOHLCV(providers, symbol, start, end))
  })

  app.get('/fundamentals/:symbol', async c => {
    const symbol = c.req.param('symbol')
    const currDate = c.req.query('currDate')
    return c.json(await aggregateFundamentals(providers, symbol, currDate))
  })

  app.get('/economic-series/:seriesId', async c => {
    const seriesId = c.req.param('seriesId')
    return c.json(await aggregateEconomicSeries(providers, seriesId))
  })
```

- [ ] **Step 7: Run all aggregate tests**

Run: `npx vitest run tests/routes/aggregate.test.ts tests/aggregator/index.test.ts`
Expected: All tests pass.

- [ ] **Step 8: Commit**

```bash
git add src/aggregator/index.ts src/routes/aggregate.ts tests/aggregator/index.test.ts tests/routes/aggregate.test.ts
git commit -m "feat(aggregator): add OHLCV, fundamentals, economic-series aggregation functions and routes"
```

---

### Task 9: Dynamic healthz endpoint

**Files:**
- Modify: `src/index.ts`

Replace hardcoded capability list with dynamic reflection.

- [ ] **Step 1: Update healthz in src/index.ts**

Replace the hardcoded capabilities array (lines 54-65) with dynamic detection:

```typescript
app.get('/healthz', c => {
  return c.json({
    status: 'ok',
    providers: Object.fromEntries(
      ALL_PROVIDER_NAMES.map(name => {
        const prov = enabledMap.get(name)
        if (!prov) {
          return [name, { enabled: false, capabilities: [] }]
        }
        return [name, {
          enabled: true,
          capabilities: Object.keys(prov)
            .filter(k => k.startsWith('fetch') && typeof (prov as any)[k] === 'function'),
        }]
      })
    ),
  })
})
```

- [ ] **Step 2: Run full test suite to check for regressions**

Run: `npx vitest run`
Expected: All tests pass. (No tests directly test healthz, but no regressions.)

- [ ] **Step 3: Commit**

```bash
git add src/index.ts
git commit -m "refactor(healthz): replace hardcoded capabilities with dynamic fetch* method detection"
```

---

### Task 10: Final verification

- [ ] **Step 1: Run complete test suite**

Run: `npx vitest run --reporter=verbose`
Expected: All tests pass (original 50 + new tests). No regressions.

- [ ] **Step 2: Run TypeScript compilation check**

Run: `npx tsc --noEmit`
Expected: No type errors.

- [ ] **Step 3: Verify test counts match expectations**

Count approximate new tests:
- Finnhub: +8
- FMP: +8
- TwelveData: +7
- Marketaux: +2
- FRED: +4
- FRED routes: +4
- Aggregation: +6

Total expected: ~50 original + ~39 new = ~89 tests.

---

## File Map Summary

| File | Action | What Changes |
|---|---|---|
| `src/providers/base.ts` | Modify | Add capability interfaces, type guards, new FRED types |
| `src/providers/finnhub.ts` | Modify | Add 7 methods, enhance news date filtering |
| `src/providers/fmp.ts` | Modify | Add 7 methods, enhance news date filtering |
| `src/providers/twelvedata.ts` | Modify | Add 7 methods |
| `src/providers/marketaux.ts` | Modify | Enhance news, add global news |
| `src/providers/fred.ts` | Modify | Add 4 methods |
| `src/routes/provider.ts` | Modify | Add 4 FRED routes |
| `src/routes/aggregate.ts` | Modify | Add 3 aggregate routes |
| `src/aggregator/index.ts` | Modify | Add 3 aggregation functions |
| `src/index.ts` | Modify | Dynamic healthz |
| `tests/providers/finnhub.test.ts` | Modify | Add 8 tests |
| `tests/providers/fmp.test.ts` | Modify | Add 8 tests |
| `tests/providers/twelvedata.test.ts` | Modify | Add 7 tests |
| `tests/providers/marketaux.test.ts` | Modify | Add 2 tests |
| `tests/providers/fred.test.ts` | Modify | Add 4 tests |
| `tests/routes/provider.test.ts` | Modify | Add 4 tests |
| `tests/routes/aggregate.test.ts` | Modify | Add 3 tests |
| `tests/aggregator/index.test.ts` | Modify | Add 3 tests |
