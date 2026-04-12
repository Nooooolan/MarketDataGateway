# Batch 3: Multi-Asset Capabilities — 设计规范

**日期：** 2026-04-13
**状态：** 草稿
**前置文档：** `2026-04-12-full-provider-capabilities-design.md`

---

## 1. 目标

为 AlphaVantage、Finnhub、FMP、TwelveData 接入 4 个多资产能力类别共 8 个新方法：外汇报价/OHLCV、加密货币报价/OHLCV、商品报价/OHLCV、ETF 概况/持仓。

**交易对格式统一：** 接口层统一使用斜杠格式（如 `EUR/USD`、`BTC/USD`），每个 provider 内部转换为自己的格式。

---

## 2. 新增数据类型

```typescript
export interface ForexQuote {
  pair: string           // "EUR/USD"
  rate: number
  bid?: number
  ask?: number
  timestamp: string
  source: string
}

export interface CryptoQuote {
  pair: string           // "BTC/USD"
  price: number
  volume24h?: number
  marketCap?: number
  timestamp: string
  source: string
}

export interface CommodityQuote {
  symbol: string         // "WTI", "BRENT", "NATURAL_GAS"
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
  weight: number         // percentage
  shares?: number
  source: string
}
```

OHLCV 复用现有 `OHLCVBar` 类型。实现时需移除 `base.ts` 中 OHLCVBar.close 字段的 `// Always split & dividend adjusted` 注释，因为该描述不适用于外汇、加密货币、商品等非股票资产。

---

## 3. 新增能力接口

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

Provider 类型扩展为：

```typescript
export type Provider = BaseProvider & Partial<
  // ... Batch 1+2 capabilities ...
  ForexQuoteCapability &
  ForexOHLCVCapability &
  CryptoQuoteCapability &
  CryptoOHLCVCapability &
  CommodityQuoteCapability &
  CommodityOHLCVCapability &
  ETFProfileCapability &
  ETFHoldingsCapability
>
```

类型守卫：每个方法一个 `hasXxx` 函数。

---

## 4. Provider 能力矩阵

| 方法 | AlphaVantage | Finnhub | FMP | TwelveData |
|---|---|---|---|---|
| fetchForexQuote | ✓ | ✓ | ✓ | ✓ |
| fetchForexOHLCV | ✓ | ✓ | ✓ | ✓ |
| fetchCryptoQuote | ✓ | | ✓ | ✓ |
| fetchCryptoOHLCV | ✓ | ✓ | ✓ | ✓ |
| fetchCommodityQuote | ✓ | | ✓ | ✓ |
| fetchCommodityOHLCV | ✓ | | ✓ | ✓ |
| fetchETFProfile | ✓ | ✓ | ✓ | ✓ |
| fetchETFHoldings | | ✓ | ✓ | ✓ |

- Finnhub：无加密货币报价端点（仅 candle），无商品端点
- AlphaVantage：ETF_PROFILE 仅含概况，不含个股持仓明细

---

## 5. 各 Provider 详细实现

### AlphaVantage（+7 方法）

| 方法 | API 端点 | pair/symbol 转换 |
|---|---|---|
| fetchForexQuote | `function=CURRENCY_EXCHANGE_RATE&from_currency={from}&to_currency={to}` | split "EUR/USD" on "/" |
| fetchForexOHLCV | `function=FX_DAILY&from_symbol={from}&to_symbol={to}&outputsize=full` | split on "/" |
| fetchCryptoQuote | `function=CURRENCY_EXCHANGE_RATE&from_currency={from}&to_currency={to}` | split "BTC/USD" on "/" |
| fetchCryptoOHLCV | `function=DIGITAL_CURRENCY_DAILY&symbol={from}&market={to}` | split on "/" |
| fetchCommodityQuote | `function={symbol}` (e.g. `WTI`, `BRENT`) | 取最新数据点 |
| fetchCommodityOHLCV | `function={symbol}&interval=daily` | 按日期范围过滤 |
| fetchETFProfile | `function=ETF_PROFILE&symbol=` | 直接用 |

### Finnhub（+5 方法）

| 方法 | API 端点 | pair 转换 |
|---|---|---|
| fetchForexQuote | `GET /forex/rates?base={from}` | split, 从结果中取 quote[to] |
| fetchForexOHLCV | `GET /forex/candle?symbol=OANDA:{from}_{to}&resolution=D&from=&to=` | "EUR/USD" → "OANDA:EUR_USD"，from/to 为 Unix 时间戳 |
| fetchCryptoOHLCV | `GET /crypto/candle?symbol=BINANCE:{from}-{to}&resolution=D&from=&to=` | "BTC/USD" → "BINANCE:BTC-USD" |
| fetchETFProfile | `GET /etf/profile?symbol=` | 直接用 |
| fetchETFHoldings | `GET /etf/holdings?symbol=` | 直接用 |

### FMP（+8 方法）

> 注：使用 v3 API，端点路径需实现时验证。

| 方法 | API 端点 | pair 转换 |
|---|---|---|
| fetchForexQuote | `GET /quote/{pair}` | "EUR/USD" → "EURUSD" |
| fetchForexOHLCV | `GET /historical-price-full/{pair}?from=&to=` | "EUR/USD" → "EURUSD" |
| fetchCryptoQuote | `GET /quote/{pair}` | "BTC/USD" → "BTCUSD" |
| fetchCryptoOHLCV | `GET /historical-price-full/{pair}?from=&to=` | "BTC/USD" → "BTCUSD" |
| fetchCommodityQuote | `GET /quote/{symbol}` | 直接用 |
| fetchCommodityOHLCV | `GET /historical-price-full/{symbol}?from=&to=` | 直接用 |
| fetchETFProfile | `GET /profile/{symbol}` | 直接用，提取 ETF 相关字段 |
| fetchETFHoldings | `GET /etf-holder/{symbol}` | 直接用 |

### TwelveData（+8 方法）

| 方法 | API 端点 | pair 转换 |
|---|---|---|
| fetchForexQuote | `GET /exchange_rate?symbol=EUR/USD` | 直接用斜杠格式 |
| fetchForexOHLCV | `GET /time_series?symbol=EUR/USD&interval=1day&start_date=&end_date=` | 直接用 |
| fetchCryptoQuote | `GET /exchange_rate?symbol=BTC/USD` | 直接用 |
| fetchCryptoOHLCV | `GET /time_series?symbol=BTC/USD&interval=1day&start_date=&end_date=` | 直接用 |
| fetchCommodityQuote | `GET /quote?symbol={symbol}` | 直接用 |
| fetchCommodityOHLCV | `GET /time_series?symbol={symbol}&interval=1day&start_date=&end_date=` | 直接用 |
| fetchETFProfile | `GET /etf/all_data?symbol=` | 直接用 |
| fetchETFHoldings | `GET /etf/composition?symbol=` | 直接用 |

---

## 6. 路由设计

### 新增 Provider 路由（8 条）

外汇/加密货币 pair 参数通过查询参数传递（避免斜杠在 URL path 中的编码问题）。commodity/ETF 的纯 symbol 继续用路径参数，与 Batch 1+2 的 `/:source/quote/:symbol` 风格保持一致。

> **设计权衡：** 不同资产类型的参数来源不同（pair 用 query，symbol 用 path），这增加了路由层的碎片化。当前保持与 Batch 1+2 一致的 positional-param 函数签名风格。如果后续 Batch 路由持续增长，可考虑重构为参数对象风格（如 `fetchForexOHLCV({ pair, start, end })`）+ 统一的 router 参数组装层。

```
GET /v1/provider/:source/forex-quote?pair=EUR/USD
GET /v1/provider/:source/forex-ohlcv?pair=EUR/USD&start=&end=
GET /v1/provider/:source/crypto-quote?pair=BTC/USD
GET /v1/provider/:source/crypto-ohlcv?pair=BTC/USD&start=&end=
GET /v1/provider/:source/commodity-quote/:symbol
GET /v1/provider/:source/commodity-ohlcv/:symbol?start=&end=
GET /v1/provider/:source/etf-profile/:symbol
GET /v1/provider/:source/etf-holdings/:symbol
```

### 聚合

Batch 3 **不新增聚合端点**。理由：
- 外汇/加密报价：不同 provider 的报价差异极小，单源查询足够
- 商品：同上
- ETF：概况和持仓数据是确定性事实数据，不需要多源比对

---

## 7. 工作量

- 新增方法实现：28 个（AV 7 + Finnhub 5 + FMP 8 + TD 8）
- 新增能力接口：8 个 + 8 个类型守卫
- 新增数据类型：5 个
- 新增路由：8 条 provider
- 测试：~27 个 provider 测试 + ~8 路由测试
- healthz：无需改动

---

## 8. 测试策略

跟随 Batch 1+2 模式：
- 每个新方法用 Vitest mock ky HTTP 响应，验证 pair 格式转换和数据映射
- 路由测试 mock provider 方法，验证 HTTP 状态码、pair 查询参数传递
