# Batch 3: Multi-Asset Capabilities — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add forex, crypto, commodity, and ETF capabilities to AlphaVantage (+7), Finnhub (+5), FMP (+8), and TwelveData (+8) providers, with 8 new routes. Pair parameters use unified slash format (e.g., `EUR/USD`), converted per-provider internally.

**Architecture:** Extend `base.ts` with 5 data types, 8 capability interfaces, 8 type guards. Each provider converts pair format internally. Routes use query params for pair (forex/crypto) and path params for symbol (commodity/ETF). No aggregation.

**Tech Stack:** TypeScript, Hono, ky, Bottleneck, Zod, Vitest

**Spec:** `docs/superpowers/specs/2026-04-13-batch3-multi-asset-design.md`

---

### Task 1: Extend Provider interface with Batch 3 types and capabilities

**Files:**
- Modify: `src/providers/base.ts`

Add 5 data types, 8 capability interfaces, expand Provider type, add 8 type guards. Also remove the "Always split & dividend adjusted" comment from OHLCVBar.close. No behavioral changes — existing 125 tests must still pass.

- [ ] **Step 1: Remove OHLCVBar.close comment**

In `src/providers/base.ts`, change:
```typescript
  close: number       // Always split & dividend adjusted
```
to:
```typescript
  close: number
```

- [ ] **Step 2: Add 5 new data types after SplitRecord**

```typescript
// === Batch 3: Multi-Asset types ===

export interface ForexQuote {
  pair: string
  rate: number
  bid?: number
  ask?: number
  timestamp: string
  source: string
}

export interface CryptoQuote {
  pair: string
  price: number
  volume24h?: number
  marketCap?: number
  timestamp: string
  source: string
}

export interface CommodityQuote {
  symbol: string
  price: number
  change?: number
  changePercent?: number
  timestamp: string
  source: string
}

export interface ETFProfile {
  symbol: string
  name: string
  expenseRatio?: number
  aum?: number
  holdingsCount?: number
  source: string
  [key: string]: unknown
}

export interface ETFHolding {
  symbol: string
  name: string
  weight: number
  shares?: number
  source: string
}
```

- [ ] **Step 3: Add 8 capability interfaces after SplitsCapability**

```typescript
export interface ForexQuoteCapability {
  fetchForexQuote(pair: string): Promise<ForexQuote>
}
export interface ForexOHLCVCapability {
  fetchForexOHLCV(pair: string, startDate: string, endDate: string): Promise<OHLCVBar[]>
}
export interface CryptoQuoteCapability {
  fetchCryptoQuote(pair: string): Promise<CryptoQuote>
}
export interface CryptoOHLCVCapability {
  fetchCryptoOHLCV(pair: string, startDate: string, endDate: string): Promise<OHLCVBar[]>
}
export interface CommodityQuoteCapability {
  fetchCommodityQuote(symbol: string): Promise<CommodityQuote>
}
export interface CommodityOHLCVCapability {
  fetchCommodityOHLCV(symbol: string, startDate: string, endDate: string): Promise<OHLCVBar[]>
}
export interface ETFProfileCapability {
  fetchETFProfile(symbol: string): Promise<ETFProfile>
}
export interface ETFHoldingsCapability {
  fetchETFHoldings(symbol: string): Promise<ETFHolding[]>
}
```

- [ ] **Step 4: Expand Provider type union**

Add to the Partial union:
```
  ForexQuoteCapability &
  ForexOHLCVCapability &
  CryptoQuoteCapability &
  CryptoOHLCVCapability &
  CommodityQuoteCapability &
  CommodityOHLCVCapability &
  ETFProfileCapability &
  ETFHoldingsCapability
```

- [ ] **Step 5: Add 8 type guards**

```typescript
export function hasForexQuote(p: Provider): p is Provider & ForexQuoteCapability {
  return typeof p.fetchForexQuote === 'function'
}
export function hasForexOHLCV(p: Provider): p is Provider & ForexOHLCVCapability {
  return typeof p.fetchForexOHLCV === 'function'
}
export function hasCryptoQuote(p: Provider): p is Provider & CryptoQuoteCapability {
  return typeof p.fetchCryptoQuote === 'function'
}
export function hasCryptoOHLCV(p: Provider): p is Provider & CryptoOHLCVCapability {
  return typeof p.fetchCryptoOHLCV === 'function'
}
export function hasCommodityQuote(p: Provider): p is Provider & CommodityQuoteCapability {
  return typeof p.fetchCommodityQuote === 'function'
}
export function hasCommodityOHLCV(p: Provider): p is Provider & CommodityOHLCVCapability {
  return typeof p.fetchCommodityOHLCV === 'function'
}
export function hasETFProfile(p: Provider): p is Provider & ETFProfileCapability {
  return typeof p.fetchETFProfile === 'function'
}
export function hasETFHoldings(p: Provider): p is Provider & ETFHoldingsCapability {
  return typeof p.fetchETFHoldings === 'function'
}
```

- [ ] **Step 6: Run tests and commit**

Run: `npx vitest run` — all 125 tests pass.
Run: `npx tsc --noEmit` — clean.

```bash
git add src/providers/base.ts
git commit -m "refactor: add Batch 3 multi-asset types, capability interfaces, type guards; fix OHLCVBar comment"
```

---

### Task 2: AlphaVantage Batch 3 expansion (+7 methods)

**Files:**
- Modify: `src/providers/alphavantage.ts`
- Modify: `tests/providers/alphavantage.test.ts`

**Update import** to add: `ForexQuote, CryptoQuote, CommodityQuote, ETFProfile, OHLCVBar` (OHLCVBar may already be imported).

**Pair conversion helper** (add inside createAlphaVantageProvider before return):
```typescript
const splitPair = (pair: string) => {
  const [from, to] = pair.split('/')
  return { from: from!, to: to! }
}
```

**New Zod schemas:**
```typescript
const AVExchangeRateSchema = z.object({
  'Realtime Currency Exchange Rate': z.object({
    '1. From_Currency Code': z.string(),
    '3. To_Currency Code': z.string(),
    '5. Exchange Rate': z.string(),
    '8. Bid Price': z.string().optional(),
    '9. Ask Price': z.string().optional(),
    '6. Last Refreshed': z.string(),
  }),
})
const AVFxDailySchema = z.object({
  'Time Series FX (Daily)': z.record(z.string(), z.object({
    '1. open': z.string(), '2. high': z.string(),
    '3. low': z.string(), '4. close': z.string(),
  })).default({}),
})
const AVCryptoDailySchema = z.object({
  'Time Series (Digital Currency Daily)': z.record(z.string(), z.object({
    '1a. open (USD)': z.string().optional(), '1. open': z.string().optional(),
    '2a. high (USD)': z.string().optional(), '2. high': z.string().optional(),
    '3a. low (USD)': z.string().optional(), '3. low': z.string().optional(),
    '4a. close (USD)': z.string().optional(), '4. close': z.string().optional(),
    '5. volume': z.string().optional(),
  })).default({}),
})
const AVCommoditySchema = z.object({
  data: z.array(z.object({
    date: z.string(), value: z.string(),
  })).default([]),
})
const AVETFProfileSchema = z.record(z.string(), z.any())
```

**7 methods:**

- `fetchForexQuote(pair)` → `CURRENCY_EXCHANGE_RATE` with split pair. Map Exchange Rate→rate, Bid→bid, Ask→ask.
- `fetchForexOHLCV(pair, start, end)` → `FX_DAILY` with split pair. Parse OHLC, filter by date range, sort asc. Volume=0 (FX_DAILY has no volume).
- `fetchCryptoQuote(pair)` → `CURRENCY_EXCHANGE_RATE` with split pair. Map to CryptoQuote with rate→price.
- `fetchCryptoOHLCV(pair, start, end)` → `DIGITAL_CURRENCY_DAILY` with symbol=from, market=to. Parse USD-denominated fields, filter, sort.
- `fetchCommodityQuote(symbol)` → `function={symbol}` (e.g. WTI). Take latest data point, map value→price.
- `fetchCommodityOHLCV(symbol, start, end)` → `function={symbol}&interval=daily`. Filter by date range, map value→close (open=high=low=close since AV commodities are single-price).
- `fetchETFProfile(symbol)` → `ETF_PROFILE&symbol=`. Map to ETFProfile with available fields.

**Tests (7):** Mock AV response shapes, verify pair splitting and field mapping. Use `rateLimitMinTime: 0`.

- [ ] **Step 1: Write 7 failing tests**
- [ ] **Step 2: Verify tests fail**: `npx vitest run tests/providers/alphavantage.test.ts`
- [ ] **Step 3: Implement schemas and methods**
- [ ] **Step 4: Verify tests pass**: `npx vitest run tests/providers/alphavantage.test.ts`
- [ ] **Step 5: Full suite**: `npx vitest run`
- [ ] **Step 6: Commit**
```bash
git add src/providers/alphavantage.ts tests/providers/alphavantage.test.ts
git commit -m "feat(alphavantage): add forex quote/OHLCV, crypto quote/OHLCV, commodity quote/OHLCV, ETF profile"
```

---

### Task 3: Finnhub Batch 3 expansion (+5 methods)

**Files:**
- Modify: `src/providers/finnhub.ts`
- Modify: `tests/providers/finnhub.test.ts`

**Update import** to add: `ForexQuote, CryptoQuote, ETFProfile, ETFHolding, OHLCVBar`

**Pair conversion helpers** (inside createFinnhubProvider):
```typescript
const splitPair = (pair: string) => {
  const [from, to] = pair.split('/')
  return { from: from!, to: to! }
}
```

**New Zod schemas:**
```typescript
const FinnhubForexRatesSchema = z.object({
  quote: z.record(z.string(), z.number()),
})
// Reuse existing FinnhubCandleSchema for forex/crypto candles
const FinnhubETFProfileSchema = z.record(z.string(), z.any())
const FinnhubETFHoldingsSchema = z.object({
  holdings: z.array(z.object({
    symbol: z.string(), name: z.string().default(''),
    percent: z.number(), share: z.number().default(0),
  })).default([]),
})
```

**5 methods:**

- `fetchForexQuote(pair)` → `GET /forex/rates?base={from}&token=`. Extract `quote[to]` as rate.
- `fetchForexOHLCV(pair, start, end)` → `GET /forex/candle?symbol=OANDA:{from}_{to}&resolution=D&from={unix}&to={unix}&token=`. Reuse FinnhubCandleSchema parsing logic (same as stock OHLCV).
- `fetchCryptoOHLCV(pair, start, end)` → `GET /crypto/candle?symbol=BINANCE:{from}-{to}&resolution=D&from={unix}&to={unix}&token=`. Same candle parsing.
- `fetchETFProfile(symbol)` → `GET /etf/profile?symbol=&token=`. Map to ETFProfile.
- `fetchETFHoldings(symbol)` → `GET /etf/holdings?symbol=&token=`. Map holdings array: percent→weight, share→shares.

**Tests (5):** Mock each response, verify pair→symbol conversion (OANDA:EUR_USD, BINANCE:BTC-USD).

- [ ] **Step 1: Write 5 failing tests**
- [ ] **Step 2: Verify tests fail**: `npx vitest run tests/providers/finnhub.test.ts`
- [ ] **Step 3: Implement schemas and methods**
- [ ] **Step 4: Verify tests pass**: `npx vitest run tests/providers/finnhub.test.ts`
- [ ] **Step 5: Full suite**: `npx vitest run`
- [ ] **Step 6: Commit**
```bash
git add src/providers/finnhub.ts tests/providers/finnhub.test.ts
git commit -m "feat(finnhub): add forex quote/OHLCV, crypto OHLCV, ETF profile/holdings"
```

---

### Task 4: FMP Batch 3 expansion (+8 methods)

**Files:**
- Modify: `src/providers/fmp.ts`
- Modify: `tests/providers/fmp.test.ts`

**Update import** to add: `ForexQuote, CryptoQuote, CommodityQuote, ETFProfile, ETFHolding, OHLCVBar`

**Pair conversion** (inside createFmpProvider):
```typescript
const pairToSymbol = (pair: string) => pair.replace('/', '')  // "EUR/USD" → "EURUSD"
```

**New Zod schemas:**
```typescript
// Reuse FmpQuoteSchema for forex/crypto/commodity quotes (same shape)
// Reuse FmpHistoricalSchema for OHLCV (same shape)
const FmpETFHolderSchema = z.array(z.object({
  asset: z.string(), name: z.string().default(''),
  weightPercentage: z.number().default(0), sharesNumber: z.number().default(0),
}))
```

**8 methods:**

- `fetchForexQuote(pair)` → `GET /quote/${pairToSymbol(pair)}?apikey=`. Map to ForexQuote: price→rate, pair preserved as-is.
- `fetchForexOHLCV(pair, start, end)` → `GET /historical-price-full/${pairToSymbol(pair)}?from=&to=&apikey=`. Same as stock OHLCV parsing.
- `fetchCryptoQuote(pair)` → `GET /quote/${pairToSymbol(pair)}?apikey=`. Map to CryptoQuote: price→price.
- `fetchCryptoOHLCV(pair, start, end)` → `GET /historical-price-full/${pairToSymbol(pair)}?from=&to=&apikey=`. Same OHLCV parsing.
- `fetchCommodityQuote(symbol)` → `GET /quote/${symbol}?apikey=`. Map to CommodityQuote.
- `fetchCommodityOHLCV(symbol, start, end)` → `GET /historical-price-full/${symbol}?from=&to=&apikey=`. Same OHLCV parsing.
- `fetchETFProfile(symbol)` → `GET /profile/${symbol}?apikey=`. Map [0] to ETFProfile. Use existing FmpProfileSchema.
- `fetchETFHoldings(symbol)` → `GET /etf-holder/${symbol}?apikey=`. Map: asset→symbol, weightPercentage→weight, sharesNumber→shares.

**Tests (8):** Verify pair→symbol conversion (EURUSD, BTCUSD). ETF profile reuses profile endpoint.

- [ ] **Step 1: Write 8 failing tests**
- [ ] **Step 2: Verify tests fail**: `npx vitest run tests/providers/fmp.test.ts`
- [ ] **Step 3: Implement methods**
- [ ] **Step 4: Verify tests pass**: `npx vitest run tests/providers/fmp.test.ts`
- [ ] **Step 5: Full suite**: `npx vitest run`
- [ ] **Step 6: Commit**
```bash
git add src/providers/fmp.ts tests/providers/fmp.test.ts
git commit -m "feat(fmp): add forex, crypto, commodity quote/OHLCV and ETF profile/holdings"
```

---

### Task 5: TwelveData Batch 3 expansion (+8 methods)

**Files:**
- Modify: `src/providers/twelvedata.ts`
- Modify: `tests/providers/twelvedata.test.ts`

**Update import** to add: `ForexQuote, CryptoQuote, CommodityQuote, ETFProfile, ETFHolding, OHLCVBar`

**New Zod schemas:**
```typescript
const TwelveDataExchangeRateSchema = z.object({
  symbol: z.string(), rate: z.number(), timestamp: z.number(),
})
// Reuse TwelveDataTimeSeriesSchema for OHLCV
// Reuse TwelveDataQuoteSchema for commodity quote
const TwelveDataETFAllDataSchema = z.record(z.string(), z.any())
const TwelveDataETFCompositionSchema = z.object({
  composition: z.array(z.object({
    symbol: z.string(), name: z.string().default(''),
    weight: z.number().default(0), shares: z.number().default(0),
  })).default([]),
})
```

**8 methods:** TwelveData's API natively supports slash format for pairs, so no conversion needed for forex/crypto.

- `fetchForexQuote(pair)` → `GET /exchange_rate?symbol={pair}&apikey=`. Map to ForexQuote.
- `fetchForexOHLCV(pair, start, end)` → `GET /time_series?symbol={pair}&interval=1day&start_date=&end_date=&apikey=`. Reuse time series parsing.
- `fetchCryptoQuote(pair)` → `GET /exchange_rate?symbol={pair}&apikey=`. Map rate→price for CryptoQuote.
- `fetchCryptoOHLCV(pair, start, end)` → `GET /time_series?symbol={pair}&interval=1day&...`. Same parsing.
- `fetchCommodityQuote(symbol)` → `GET /quote?symbol={symbol}&apikey=`. Map to CommodityQuote using TwelveDataQuoteSchema.
- `fetchCommodityOHLCV(symbol, start, end)` → `GET /time_series?symbol={symbol}&interval=1day&...`. Same parsing.
- `fetchETFProfile(symbol)` → `GET /etf/all_data?symbol={symbol}&apikey=`. Map to ETFProfile.
- `fetchETFHoldings(symbol)` → `GET /etf/composition?symbol={symbol}&apikey=`. Map composition array.

**Tests (8):** Verify no pair conversion needed (TD uses slash natively). Reuse existing time series mock format.

- [ ] **Step 1: Write 8 failing tests**
- [ ] **Step 2: Verify tests fail**: `npx vitest run tests/providers/twelvedata.test.ts`
- [ ] **Step 3: Implement methods**
- [ ] **Step 4: Verify tests pass**: `npx vitest run tests/providers/twelvedata.test.ts`
- [ ] **Step 5: Full suite**: `npx vitest run`
- [ ] **Step 6: Commit**
```bash
git add src/providers/twelvedata.ts tests/providers/twelvedata.test.ts
git commit -m "feat(twelvedata): add forex, crypto, commodity quote/OHLCV and ETF profile/holdings"
```

---

### Task 6: New provider routes (+8 routes)

**Files:**
- Modify: `src/routes/provider.ts`
- Modify: `tests/routes/provider.test.ts`

Add 8 routes. Forex/crypto use `pair` query param. Commodity/ETF use `:symbol` path param.

**Routes to add** (before `/:source/global-news`):

```typescript
// Forex — pair as query param
app.get('/:source/forex-quote', async c => {
  const source = c.req.param('source')
  const pair = c.req.query('pair')
  if (!pair) return c.json({ error: 'pair query parameter is required' }, 400)
  const provider = registry.get(source)
  if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
  if (!provider.fetchForexQuote) return c.json({ error: `Provider '${source}' does not support fetchForexQuote` }, 400)
  try {
    return c.json(await provider.fetchForexQuote(pair))
  } catch (err) {
    const { status, message } = errorResponse(err)
    return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
  }
})

app.get('/:source/forex-ohlcv', async c => {
  const source = c.req.param('source')
  const pair = c.req.query('pair')
  const start = c.req.query('start')
  const end = c.req.query('end')
  if (!pair) return c.json({ error: 'pair query parameter is required' }, 400)
  if (!start || !end) return c.json({ error: 'start and end query parameters are required' }, 400)
  const provider = registry.get(source)
  if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
  if (!provider.fetchForexOHLCV) return c.json({ error: `Provider '${source}' does not support fetchForexOHLCV` }, 400)
  try {
    return c.json(await provider.fetchForexOHLCV(pair, start, end))
  } catch (err) {
    const { status, message } = errorResponse(err)
    return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
  }
})

// Crypto — pair as query param (same pattern as forex)
app.get('/:source/crypto-quote', async c => {
  const source = c.req.param('source')
  const pair = c.req.query('pair')
  if (!pair) return c.json({ error: 'pair query parameter is required' }, 400)
  const provider = registry.get(source)
  if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
  if (!provider.fetchCryptoQuote) return c.json({ error: `Provider '${source}' does not support fetchCryptoQuote` }, 400)
  try {
    return c.json(await provider.fetchCryptoQuote(pair))
  } catch (err) {
    const { status, message } = errorResponse(err)
    return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
  }
})

app.get('/:source/crypto-ohlcv', async c => {
  const source = c.req.param('source')
  const pair = c.req.query('pair')
  const start = c.req.query('start')
  const end = c.req.query('end')
  if (!pair) return c.json({ error: 'pair query parameter is required' }, 400)
  if (!start || !end) return c.json({ error: 'start and end query parameters are required' }, 400)
  const provider = registry.get(source)
  if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
  if (!provider.fetchCryptoOHLCV) return c.json({ error: `Provider '${source}' does not support fetchCryptoOHLCV` }, 400)
  try {
    return c.json(await provider.fetchCryptoOHLCV(pair, start, end))
  } catch (err) {
    const { status, message } = errorResponse(err)
    return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
  }
})

// Commodity — symbol as path param
app.get('/:source/commodity-quote/:symbol', async c => {
  const source = c.req.param('source')
  const symbol = c.req.param('symbol')
  const provider = registry.get(source)
  if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
  if (!provider.fetchCommodityQuote) return c.json({ error: `Provider '${source}' does not support fetchCommodityQuote` }, 400)
  try {
    return c.json(await provider.fetchCommodityQuote(symbol))
  } catch (err) {
    const { status, message } = errorResponse(err)
    return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
  }
})

app.get('/:source/commodity-ohlcv/:symbol', async c => {
  const source = c.req.param('source')
  const symbol = c.req.param('symbol')
  const start = c.req.query('start')
  const end = c.req.query('end')
  if (!start || !end) return c.json({ error: 'start and end query parameters are required' }, 400)
  const provider = registry.get(source)
  if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
  if (!provider.fetchCommodityOHLCV) return c.json({ error: `Provider '${source}' does not support fetchCommodityOHLCV` }, 400)
  try {
    return c.json(await provider.fetchCommodityOHLCV(symbol, start, end))
  } catch (err) {
    const { status, message } = errorResponse(err)
    return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
  }
})

// ETF — symbol as path param
app.get('/:source/etf-profile/:symbol', async c => {
  const source = c.req.param('source')
  const symbol = c.req.param('symbol')
  const provider = registry.get(source)
  if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
  if (!provider.fetchETFProfile) return c.json({ error: `Provider '${source}' does not support fetchETFProfile` }, 400)
  try {
    return c.json(await provider.fetchETFProfile(symbol))
  } catch (err) {
    const { status, message } = errorResponse(err)
    return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
  }
})

app.get('/:source/etf-holdings/:symbol', async c => {
  const source = c.req.param('source')
  const symbol = c.req.param('symbol')
  const provider = registry.get(source)
  if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
  if (!provider.fetchETFHoldings) return c.json({ error: `Provider '${source}' does not support fetchETFHoldings` }, 400)
  try {
    return c.json(await provider.fetchETFHoldings(symbol))
  } catch (err) {
    const { status, message } = errorResponse(err)
    return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
  }
})
```

**Tests (8+):** Create a `batch3Provider` mock with all 8 methods. Test each route for 200 + body. Also test 400 for missing `pair` param on forex/crypto routes.

- [ ] **Step 1: Write 10 failing tests** (8 happy path + 2 missing param)
- [ ] **Step 2: Verify tests fail**: `npx vitest run tests/routes/provider.test.ts`
- [ ] **Step 3: Add routes**
- [ ] **Step 4: Verify tests pass**: `npx vitest run tests/routes/provider.test.ts`
- [ ] **Step 5: Full suite**: `npx vitest run`
- [ ] **Step 6: Commit**
```bash
git add src/routes/provider.ts tests/routes/provider.test.ts
git commit -m "feat(routes): add forex-quote, forex-ohlcv, crypto-quote, crypto-ohlcv, commodity-quote, commodity-ohlcv, etf-profile, etf-holdings routes"
```

---

### Task 7: Final verification

- [ ] **Step 1: Run complete test suite**

Run: `npx vitest run --reporter=verbose`
Expected: All tests pass (125 original + ~38 new ≈ 163 tests).

- [ ] **Step 2: Run TypeScript compilation check**

Run: `npx tsc --noEmit`
Expected: No type errors.

---

## File Map Summary

| File | Action | What Changes |
|---|---|---|
| `src/providers/base.ts` | Modify | Add 5 types, 8 interfaces, expand Provider, 8 guards, fix OHLCVBar comment |
| `src/providers/alphavantage.ts` | Modify | Add 7 methods + schemas |
| `src/providers/finnhub.ts` | Modify | Add 5 methods + schemas |
| `src/providers/fmp.ts` | Modify | Add 8 methods + schemas |
| `src/providers/twelvedata.ts` | Modify | Add 8 methods + schemas |
| `src/routes/provider.ts` | Modify | Add 8 routes |
| `tests/providers/alphavantage.test.ts` | Modify | Add 7 tests |
| `tests/providers/finnhub.test.ts` | Modify | Add 5 tests |
| `tests/providers/fmp.test.ts` | Modify | Add 8 tests |
| `tests/providers/twelvedata.test.ts` | Modify | Add 8 tests |
| `tests/routes/provider.test.ts` | Modify | Add 10 tests |
