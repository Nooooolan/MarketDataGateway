# Batch 2: Analysis & Valuation Capabilities — 设计规范

**日期：** 2026-04-13
**状态：** 草稿
**前置文档：** `2026-04-12-full-provider-capabilities-design.md`

---

## 1. 目标

为 Finnhub、FMP、TwelveData、AlphaVantage 接入 3 个能力类别共 7 个新方法：分析师评级、目标价、EPS 预估、盈利历史、盈利日历、分红、拆股。

**策略：** 延续 Batch 1 的逐类别实施模式。每个方法一个能力接口 + 一个类型守卫。

---

## 2. 新增数据类型

```typescript
// === 分析师 ===

export interface AnalystRating {
  period: string           // YYYY-MM-DD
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
  period: string           // YYYY-MM-DD
  epsAvg: number
  epsHigh: number
  epsLow: number
  numberAnalysts: number
  source: string
}

// === 盈利 ===

export interface EarningsResult {
  date: string             // YYYY-MM-DD
  epsActual: number | null
  epsEstimate: number | null
  surprise: number | null
  surprisePercent: number | null
  source: string
}

export interface EarningsEvent {
  symbol: string
  date: string             // YYYY-MM-DD
  epsEstimate: number | null
  revenueEstimate: number | null
  source: string
}

// === 分红与拆股 ===

export interface DividendRecord {
  exDate: string           // YYYY-MM-DD
  amount: number
  paymentDate?: string
  declarationDate?: string
  source: string
}

export interface SplitRecord {
  date: string             // YYYY-MM-DD
  fromFactor: number       // e.g. 1
  toFactor: number         // e.g. 4 (1:4 split)
  source: string
}
```

---

## 3. 新增能力接口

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
  fetchEarningsCalendar(from?: string, to?: string): Promise<EarningsEvent[]>
}

export interface DividendsCapability {
  fetchDividends(symbol: string): Promise<DividendRecord[]>
}

export interface SplitsCapability {
  fetchSplits(symbol: string): Promise<SplitRecord[]>
}
```

Provider 类型扩展为：

```typescript
export type Provider = BaseProvider & Partial<
  // ... Batch 1 capabilities ...
  AnalystRatingsCapability &
  PriceTargetCapability &
  EpsEstimatesCapability &
  EarningsCapability &
  EarningsCalendarCapability &
  DividendsCapability &
  SplitsCapability
>
```

类型守卫：每个方法一个 `hasXxx` 函数，与 Batch 1 模式一致。

---

## 4. Provider 能力矩阵

| 方法 | AlphaVantage | Finnhub | FMP | TwelveData |
|---|---|---|---|---|
| fetchAnalystRatings | | ✓ | ✓ | ✓ |
| fetchPriceTarget | | ✓ | ✓ | ✓ |
| fetchEpsEstimates | ✓ | ✓ | ✓ | ✓ |
| fetchEarnings | ✓ | ✓ | ✓ | ✓ |
| fetchEarningsCalendar | ✓ | ✓ | ✓ | ✓ |
| fetchDividends | ✓ | ✓ | ✓ | ✓ |
| fetchSplits | ✓ | ✓ | ✓ | ✓ |

AlphaVantage 没有分析师推荐评级和目标价端点。

---

## 5. 各 Provider 详细实现

### Finnhub（+7 方法）

| 方法 | API 端点 | 备注 |
|---|---|---|
| fetchAnalystRatings | `GET /stock/recommendation?symbol=` | 返回按月的 buy/hold/sell/strongBuy/strongSell 计数 |
| fetchPriceTarget | `GET /stock/price-target?symbol=` | 返回 targetHigh/targetLow/targetMean/targetMedian |
| fetchEpsEstimates | `GET /stock/eps-estimate?symbol=&freq=quarterly` | 返回 epsAvg/epsHigh/epsLow/numberAnalysts per period |
| fetchEarnings | `GET /stock/earnings?symbol=` | 返回 actual/estimate/surprise/surprisePercent per period |
| fetchEarningsCalendar | `GET /calendar/earnings?from=&to=` | 日期范围查询，返回 symbol/date/epsEstimate/revenueEstimate |
| fetchDividends | `GET /stock/dividend?symbol=&from=2000-01-01&to={today}` | 需传 from/to，默认取全部历史 |
| fetchSplits | `GET /stock/split?symbol=&from=2000-01-01&to={today}` | 需传 from/to，fromFactor/toFactor |

### FMP（+7 方法）

> 注：使用 v3 API（baseUrl: `https://financialmodelingprep.com/api/v3`），端点路径需实现时验证。

| 方法 | API 端点 | 备注 |
|---|---|---|
| fetchAnalystRatings | `GET /grade/{symbol}` | 返回个别分析师评级，需聚合为 buy/hold/sell 计数 |
| fetchPriceTarget | `GET /price-target-consensus/{symbol}` | 返回 targetHigh/targetLow/targetMedian/targetConsensus |
| fetchEpsEstimates | `GET /analyst-estimates/{symbol}` | 返回 estimatedEpsAvg/High/Low/numberAnalystsEstimatedEps |
| fetchEarnings | `GET /earnings-surprises/{symbol}` | 返回 actualEarningResult/estimatedEarning per date |
| fetchEarningsCalendar | `GET /earning_calendar?from=&to=` | 日期范围查询 |
| fetchDividends | `GET /historical-price-full/stock_dividend/{symbol}` | 返回 historical 数组 |
| fetchSplits | `GET /historical-price-full/stock_split/{symbol}` | 返回 historical 数组，numerator/denominator |

### TwelveData（+7 方法）

| 方法 | API 端点 | 备注 |
|---|---|---|
| fetchAnalystRatings | `GET /recommendations?symbol=` | 返回 buy/hold/sell/strongBuy/strongSell per period |
| fetchPriceTarget | `GET /price_target?symbol=` | 返回 high/low/median/average |
| fetchEpsEstimates | `GET /earning_estimate?symbol=` | 返回 eps per period with analyst count |
| fetchEarnings | `GET /earnings?symbol=` | 返回 eps_actual/eps_estimate per date |
| fetchEarningsCalendar | `GET /earnings_calendar?symbol=` | 按 symbol 查询（非日期范围） |
| fetchDividends | `GET /dividends?symbol=` | 返回 payment_date/amount |
| fetchSplits | `GET /splits?symbol=` | 返回 date/ratio（需解析为 fromFactor/toFactor） |

### AlphaVantage（+5 方法）

| 方法 | API 端点 | 备注 |
|---|---|---|
| fetchEpsEstimates | `function=EARNINGS_ESTIMATES&symbol=` | 返回 quarterlyEstimates with analystEPSEstimate |
| fetchEarnings | `function=EARNINGS&symbol=` | 返回 quarterlyEarnings with reportedEPS/estimatedEPS/surprise |
| fetchEarningsCalendar | `function=EARNINGS_CALENDAR&horizon=3month` | 返回 CSV，需特殊解析。可选 symbol 过滤 |
| fetchDividends | `function=DIVIDENDS&symbol=` | 返回 data 数组 with ex_dividend_date/amount/payment_date |
| fetchSplits | `function=SPLITS&symbol=` | 返回 data 数组 with effective_date/split_factor |

---

## 6. 路由设计

### 新增 Provider 路由（7 条）

```
GET /v1/provider/:source/analyst-ratings/:symbol
GET /v1/provider/:source/price-target/:symbol
GET /v1/provider/:source/eps-estimates/:symbol
GET /v1/provider/:source/earnings/:symbol
GET /v1/provider/:source/earnings-calendar?from=&to=&symbol=
GET /v1/provider/:source/dividends/:symbol
GET /v1/provider/:source/splits/:symbol
```

`earnings-calendar` 的 `symbol` 参数可选 — 不传则返回日期范围内所有公司。

### 新增聚合路由（3 条）

```
GET /v1/aggregate/analyst-ratings/:symbol    → aggregateAnalystRatings()
GET /v1/aggregate/price-target/:symbol       → aggregatePriceTarget()
GET /v1/aggregate/earnings-calendar?from=&to= → aggregateEarningsCalendar()
```

### 不聚合的类别

| 类别 | 原因 |
|---|---|
| eps-estimates | 底层数据源重叠（同一批分析师），合并无意义 |
| earnings | 历史 EPS 数据各 provider 一致 |
| dividends | 同一事实数据 |
| splits | 同一事实数据 |

---

## 7. 工作量

- 新增方法实现：26 个（Finnhub 7 + FMP 7 + TwelveData 7 + AV 5）
- 新增能力接口：7 个 + 7 个类型守卫
- 新增数据类型：7 个
- 新增路由：7 条 provider + 3 条聚合
- 新增聚合函数：3 个
- 测试：~26 个 provider 测试 + ~7 路由测试 + ~3 聚合测试
- healthz：无需改动（Batch 1 已改为动态反射）

---

## 8. 测试策略

跟随 Batch 1 模式：
- 每个新方法用 Vitest mock ky HTTP 响应，验证数据解析和字段映射
- 路由测试 mock provider 方法，验证 HTTP 状态码和参数传递
- 聚合测试 mock 多个 provider，验证并行调用和错误收集
