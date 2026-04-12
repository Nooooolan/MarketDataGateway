# Full Provider Capabilities Expansion — 设计规范

**日期：** 2026-04-12
**状态：** 草稿
**前置文档：** `2026-04-12-market-data-gateway-design.md`

---

## 1. 目标

将 7 个 provider（Alpha Vantage、Finnhub、FMP、FRED、Marketaux、TwelveData、Yahoo Finance）从当前的部分能力接入扩展为各自 API 所提供的全部主要能力类别。

**策略：** 先核心后扩展，按能力类别逐批实施。每批次包含：接口定义 → provider 实现 → 路由 → 聚合 → 测试。

---

## 2. 接口架构重构

### 2.1 从单一接口到能力域分组

将当前 `base.ts` 中的单一 `Provider` 接口拆分为按能力域分组的独立接口。

```typescript
// === 基础 ===
interface BaseProvider {
  name: string
}

// === Batch 1 能力域接口 ===

interface QuoteCapability {
  fetchQuote(symbol: string): Promise<QuoteResult>
}

interface OHLCVCapability {
  fetchOHLCV(symbol: string, startDate: string, endDate: string): Promise<OHLCVBar[]>
}

interface NewsCapability {
  fetchNews(symbol: string, startDate?: string, endDate?: string, limit?: number): Promise<NewsItem[]>
  fetchGlobalNews?(currDate: string, lookbackDays?: number, limit?: number): Promise<NewsItem[]>
}

interface FundamentalsCapability {
  fetchFundamentals(symbol: string, currDate?: string): Promise<FundamentalsResult>
}

interface BalanceSheetCapability {
  fetchBalanceSheet(symbol: string, freq: StatementFrequency, currDate?: string): Promise<FinancialStatement>
}

interface CashFlowCapability {
  fetchCashFlow(symbol: string, freq: StatementFrequency, currDate?: string): Promise<FinancialStatement>
}

interface IncomeStatementCapability {
  fetchIncomeStatement(symbol: string, freq: StatementFrequency, currDate?: string): Promise<FinancialStatement>
}

interface InsiderTransactionsCapability {
  fetchInsiderTransactions(symbol: string): Promise<InsiderTransaction[]>
}

interface EconomicDataCapability {
  fetchEconomicSeries(seriesId: string): Promise<EconomicSeriesResult[]>
  fetchSeriesSearch?(query: string, limit?: number): Promise<EconomicSeriesInfo[]>
  fetchSeriesMetadata?(seriesId: string): Promise<EconomicSeriesInfo>
  fetchCategories?(categoryId?: number): Promise<EconomicCategory>
  fetchReleases?(limit?: number): Promise<EconomicRelease[]>
}
```

### 2.2 Provider 组合类型

```typescript
type Provider = BaseProvider & Partial<
  QuoteCapability &
  OHLCVCapability &
  NewsCapability &
  FundamentalsCapability &
  BalanceSheetCapability &
  CashFlowCapability &
  IncomeStatementCapability &
  InsiderTransactionsCapability &
  EconomicDataCapability
>
```

后续 Batch 添加新能力域时，只需新增接口并扩展 `Partial<...>` 联合。

### 2.3 类型守卫

```typescript
function hasQuote(p: Provider): p is Provider & QuoteCapability {
  return typeof p.fetchQuote === 'function'
}
function hasOHLCV(p: Provider): p is Provider & OHLCVCapability {
  return typeof p.fetchOHLCV === 'function'
}
function hasNews(p: Provider): p is Provider & NewsCapability {
  return typeof p.fetchNews === 'function'
}
function hasFundamentals(p: Provider): p is Provider & FundamentalsCapability {
  return typeof p.fetchFundamentals === 'function'
}
function hasBalanceSheet(p: Provider): p is Provider & BalanceSheetCapability {
  return typeof p.fetchBalanceSheet === 'function'
}
function hasCashFlow(p: Provider): p is Provider & CashFlowCapability {
  return typeof p.fetchCashFlow === 'function'
}
function hasIncomeStatement(p: Provider): p is Provider & IncomeStatementCapability {
  return typeof p.fetchIncomeStatement === 'function'
}
function hasInsiderTransactions(p: Provider): p is Provider & InsiderTransactionsCapability {
  return typeof p.fetchInsiderTransactions === 'function'
}
function hasEconomicSeries(p: Provider): p is Provider & Pick<EconomicDataCapability, 'fetchEconomicSeries'> {
  return typeof p.fetchEconomicSeries === 'function'
}
function hasSeriesSearch(p: Provider): boolean {
  return typeof p.fetchSeriesSearch === 'function'
}
function hasSeriesMetadata(p: Provider): boolean {
  return typeof p.fetchSeriesMetadata === 'function'
}
function hasCategories(p: Provider): boolean {
  return typeof p.fetchCategories === 'function'
}
function hasReleases(p: Provider): boolean {
  return typeof p.fetchReleases === 'function'
}
```

路由和聚合层用类型守卫替代现有的 `if (provider.fetchXxx)` 检查，获得类型安全。

---

## 3. 新增数据类型

现有类型（QuoteResult、NewsItem、OHLCVBar、FundamentalsResult、FinancialStatement、InsiderTransaction、EconomicSeriesResult）不变。新增以下 FRED 扩展类型：

```typescript
interface EconomicSeriesInfo {
  seriesId: string
  title: string
  frequency: string          // e.g. "Monthly", "Quarterly"
  units: string              // e.g. "Percent", "Billions of Dollars"
  seasonalAdjustment: string // e.g. "Seasonally Adjusted"
  lastUpdated: string        // ISO 8601
  observationStart: string   // YYYY-MM-DD
  observationEnd: string     // YYYY-MM-DD
  source: string
}

interface EconomicCategory {
  id: number
  name: string
  parentId: number | null
  children?: EconomicCategory[]
  source: string
}

interface EconomicRelease {
  id: number
  name: string
  pressRelease: boolean
  link?: string
  lastUpdated: string        // ISO 8601
  nextRelease?: string       // ISO 8601
  source: string
}
```

---

## 4. Batch 1 — 核心类别补齐

### 4.1 能力矩阵（Batch 1 目标状态）

| Provider | Quote | OHLCV | News | GlobalNews | Fundamentals | BalanceSheet | CashFlow | IncomeStmt | Insider | EconomicSeries | SeriesSearch | SeriesMetadata | Categories | Releases |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Alpha Vantage | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | | | | | |
| Finnhub | ✓ | **+** | ✓* | **+** | **+** | **+** | **+** | **+** | **+** | | | | | |
| FMP | ✓ | **+** | ✓* | **+** | **+** | **+** | **+** | **+** | **+** | | | | | |
| FRED | | | | | | | | | | ✓ | **+** | **+** | **+** | **+** |
| Marketaux | | | ✓* | **+** | | | | | | | | | | |
| TwelveData | ✓ | **+** | **+** | | **+** | **+** | **+** | **+** | **+** | | | | | |
| Yahoo Finance | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | | | | | |

图例：✓ = 已有，**+** = 新增，✓* = 已有但需增强

### 4.2 各 Provider 详细实现

#### Finnhub（现有 2 → 目标 9 方法）

| 方法 | API 端点 | 备注 |
|---|---|---|
| fetchQuote | `GET /quote` | 已有 |
| fetchNews | `GET /company-news` | 已有，增强：启用 `from`/`to` 参数支持日期范围过滤 |
| fetchGlobalNews | `GET /news?category=general` | 新增 |
| fetchOHLCV | `GET /stock/candle?resolution=D` | 新增，from/to 为 Unix 时间戳 |
| fetchFundamentals | `GET /stock/profile2` + `GET /stock/metric?metric=all` | 新增，合并两个端点的数据 |
| fetchBalanceSheet | `GET /stock/financials?statement=bs&freq={freq}` | 新增 |
| fetchCashFlow | `GET /stock/financials?statement=cf&freq={freq}` | 新增 |
| fetchIncomeStatement | `GET /stock/financials?statement=ic&freq={freq}` | 新增 |
| fetchInsiderTransactions | `GET /stock/insider-transactions` | 新增 |

#### FMP（现有 2 → 目标 9 方法）

> 注：当前项目使用 FMP v3 API（baseUrl: `https://financialmodelingprep.com/api/v3`）。以下端点路径为 v3 风格，实现时需对照 FMP 文档确认最新可用路径。

| 方法 | API 端点 | 备注 |
|---|---|---|
| fetchQuote | `GET /quote/{symbol}` | 已有 |
| fetchNews | `GET /stock_news?tickers={symbol}` | 已有，增强：添加日期过滤参数 |
| fetchGlobalNews | `GET /stock_news`（不传 tickers） | 新增 |
| fetchOHLCV | `GET /historical-price-full/{symbol}?from={start}&to={end}` | 新增 |
| fetchFundamentals | `GET /profile/{symbol}` + `GET /key-metrics/{symbol}` | 新增，合并概况和关键指标 |
| fetchBalanceSheet | `GET /balance-sheet-statement/{symbol}?period={freq}` | 新增 |
| fetchCashFlow | `GET /cash-flow-statement/{symbol}?period={freq}` | 新增 |
| fetchIncomeStatement | `GET /income-statement/{symbol}?period={freq}` | 新增 |
| fetchInsiderTransactions | `GET /insider-trading?symbol={symbol}` | 新增 |

#### TwelveData（现有 1 → 目标 8 方法）

| 方法 | API 端点 | 备注 |
|---|---|---|
| fetchQuote | `GET /quote` | 已有 |
| fetchNews | `GET /press_releases?symbol={symbol}` | 新增（TwelveData 无新闻端点，用 press releases 替代） |
| fetchOHLCV | `GET /time_series?symbol={symbol}&interval=1day&start_date={start}&end_date={end}` | 新增 |
| fetchFundamentals | `GET /profile?symbol={symbol}` + `GET /statistics?symbol={symbol}` | 新增 |
| fetchBalanceSheet | `GET /balance_sheet?symbol={symbol}&period={freq}` | 新增 |
| fetchCashFlow | `GET /cash_flow?symbol={symbol}&period={freq}` | 新增 |
| fetchIncomeStatement | `GET /income_statement?symbol={symbol}&period={freq}` | 新增 |
| fetchInsiderTransactions | `GET /insider_transactions?symbol={symbol}` | 新增 |

#### Marketaux（现有 1 → 目标 2 方法）

| 方法 | API 端点 | 备注 |
|---|---|---|
| fetchNews | `GET /v1/news/all?symbols={symbol}` | 已有，增强：启用 `published_after`/`published_before` 日期过滤 |
| fetchGlobalNews | `GET /v1/news/all`（不传 symbols） | 新增 |

#### Yahoo Finance — 无变化

已实现全部 9 个核心方法（含 fetchIncomeStatement，位于 `src/providers/yfinance.ts:123`）。

#### FRED（现有 1 → 目标 5 方法）

| 方法 | API 端点 | 备注 |
|---|---|---|
| fetchEconomicSeries | `GET /fred/series/observations` | 已有 |
| fetchSeriesSearch | `GET /fred/series/search?search_text={query}` | 新增 |
| fetchSeriesMetadata | `GET /fred/series?series_id={seriesId}` | 新增 |
| fetchCategories | `GET /fred/category?category_id={id}` + `GET /fred/category/children` | 新增 |
| fetchReleases | `GET /fred/releases` + `GET /fred/release/dates` | 新增 |

#### Alpha Vantage — 无变化

已覆盖全部核心类别方法。

### 4.3 工作量

- 新增方法实现：~28 个
- 增强现有方法：3 个（Finnhub/FMP/Marketaux 的新闻日期过滤）
- 接口层重构：base.ts 拆分为能力域接口 + 类型守卫
- 新增聚合函数：3 个（aggregateOHLCV、aggregateFundamentals、aggregateEconomicSeries）+ 对应路由注册
- 更新 healthz：动态反映 FRED 新增能力（见第 9 节）
- 测试用例：~28 个新方法的单元测试 + 3 个聚合测试 + 路由测试，跟随现有测试模式

---

## 5. 路由设计

### 5.1 现有路由（无需改动）

核心类别的路由已存在。新 provider 实现后，路由层通过类型守卫自动识别新能力：

```
GET /v1/provider/:source/quote/:symbol
GET /v1/provider/:source/news/:symbol?start=&end=&limit=
GET /v1/provider/:source/global-news?currDate=&lookback=&limit=
GET /v1/provider/:source/ohlcv/:symbol?start=&end=
GET /v1/provider/:source/fundamentals/:symbol?currDate=
GET /v1/provider/:source/balance-sheet/:symbol?freq=&currDate=
GET /v1/provider/:source/cash-flow/:symbol?freq=&currDate=
GET /v1/provider/:source/income-statement/:symbol?freq=&currDate=
GET /v1/provider/:source/insider-transactions/:symbol
GET /v1/provider/fred/series/:seriesId
```

### 5.2 新增路由（FRED 扩展）

```
GET /v1/provider/fred/series-search?q={query}&limit={limit}
GET /v1/provider/fred/series-metadata/:seriesId
GET /v1/provider/fred/categories/:categoryId?
GET /v1/provider/fred/releases?limit={limit}
```

FRED 专属路由不走 `:source` 动态匹配，与现有 `fred/series/:seriesId` 模式一致。

### 5.3 路由命名约定（后续 Batch 适用）

扁平路由 + 前缀区分，例如后续 Batch 可能新增：

```
GET /v1/provider/:source/forex-quote/:pair
GET /v1/provider/:source/crypto-ohlcv/:pair
GET /v1/provider/:source/analyst-ratings/:symbol
GET /v1/provider/:source/earnings/:symbol
GET /v1/aggregate/forex-quote/:pair
```

---

## 6. 聚合层设计

### 6.1 现有聚合

当前 `src/aggregator/index.ts` 仅实现 `aggregateQuote()` 和 `aggregateNews()`，`src/routes/aggregate.ts` 仅注册对应 2 条路由。这两个现有函数和路由无需改动，但 Batch 1 新增的 3 条聚合端点需要**同步新增聚合函数 + 路由注册**。

```
GET /v1/aggregate/quote/:symbol       → aggregateQuote()       （已有）
GET /v1/aggregate/news/:symbol        → aggregateNews()        （已有）
```

### 6.2 新增聚合（需同步新增函数 + 路由）

以下 3 条端点需在 `src/aggregator/index.ts` 新增对应聚合函数，并在 `src/routes/aggregate.ts` 注册路由：

```
GET /v1/aggregate/ohlcv/:symbol?start=&end=         → aggregateOHLCV()          （新增）
GET /v1/aggregate/fundamentals/:symbol?currDate=     → aggregateFundamentals()   （新增）
GET /v1/aggregate/economic-series/:seriesId          → aggregateEconomicSeries() （新增）
```

聚合模式统一（与现有 aggregateQuote/aggregateNews 一致）：
1. 用类型守卫过滤有能力的 provider
2. `Promise.allSettled` 并行请求
3. 成功结果进 `data[]`，失败进 `errors[]`（含 rate_limit / auth_error / timeout / parse_error / unknown 分类）
4. 返回 `AggregateResponse<T>`

### 6.3 不聚合的类别

| 类别 | 原因 |
|---|---|
| 财务报表 | 各 provider 字段命名差异大（GAAP vs 自有分类），合并无意义 |
| 内部交易 | 数据源重叠高，去重逻辑复杂，直接指定单源更实用 |
| FRED 专属端点 | series-search、series-metadata、categories、releases 为 FRED 独有 |

---

## 7. 实施批次路线图

### Batch 1 — 核心类别（本文档范围）

报价、OHLCV、新闻、基本面、财务报表、内部交易、FRED 扩展。

### Batch 2 — 分析与估值

| 能力域 | 新接口 | Provider |
|---|---|---|
| 分析师评级/估值 | `AnalystCapability` | Finnhub, FMP, TwelveData |
| 盈利数据/日历 | `EarningsCapability` | AlphaVantage, Finnhub, FMP, TwelveData |
| 分红与拆股 | `DividendsSplitsCapability` | AlphaVantage, Finnhub, FMP, TwelveData |

### Batch 3 — 多资产类别

| 能力域 | 新接口 | Provider |
|---|---|---|
| 外汇 | `ForexCapability` | AlphaVantage, Finnhub, FMP, TwelveData |
| 加密货币 | `CryptoCapability` | AlphaVantage, Finnhub, FMP, TwelveData |
| 商品 | `CommodityCapability` | AlphaVantage, FMP, TwelveData |
| ETF 数据 | `ETFCapability` | Finnhub, FMP, TwelveData |

### Batch 4 — 高级数据

| 能力域 | 新接口 | Provider |
|---|---|---|
| 技术指标 | `TechnicalIndicatorCapability` | AlphaVantage, Finnhub, FMP, TwelveData |
| 机构持仓 | `InstitutionalCapability` | AlphaVantage, Finnhub, FMP, TwelveData |
| SEC 文件 | `SECFilingsCapability` | Finnhub, FMP, TwelveData |
| 市场涨跌排行 | `MarketMoversCapability` | AlphaVantage, FMP, TwelveData |

### Batch 5 — 专项扩展

| 能力域 | 新接口 | Provider |
|---|---|---|
| 期权数据 | `OptionsCapability` | AlphaVantage |
| ESG | `ESGCapability` | Finnhub, FMP |
| 实体统计/趋势 | `EntityStatsCapability` | Marketaux |
| FRED 地理数据 | `GeoEconomicCapability` | FRED |

---

## 8. 测试策略

跟随现有测试模式：

- **单元测试**：每个新方法用 Vitest mock HTTP 响应（通过 ky），验证数据解析和错误处理
- **路由测试**：mock provider 方法，验证 HTTP 状态码、参数传递、错误响应
- **聚合测试**：mock 多个 provider，验证并行调用、错误收集、结果合并
- **测试文件组织**：按现有目录结构 `tests/providers/`、`tests/routes/`、`tests/aggregator/`

---

## 9. healthz 端点更新

当前 `src/index.ts:54` 的 healthz 端点硬编码了 capability 名称列表。FRED 新增的 4 个方法（fetchSeriesSearch、fetchSeriesMetadata、fetchCategories、fetchReleases）不会自动出现在健检结果中。

**修复方案**：将硬编码列表改为动态反射，遍历 provider 对象上所有 `fetch*` 方法名：

```typescript
capabilities: Object.keys(prov)
  .filter(k => k.startsWith('fetch') && typeof (prov as any)[k] === 'function')
```

这样后续 Batch 新增任何 `fetch*` 方法都会自动出现在 healthz 响应中，无需手动维护列表。
