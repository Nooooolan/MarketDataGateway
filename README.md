# Market Data Gateway

A unified API gateway that aggregates financial market data from multiple providers. Query real-time quotes, historical OHLCV, fundamentals, financial statements, news, and economic data through a single consistent interface.

## Features

- **7 data providers** with a unified REST API
- **Aggregation layer** — fan-out queries to all capable providers, merge results
- **Per-provider rate limiting** via Bottleneck
- **Zod-validated configuration** with clear error messages
- **Structured error classification** (rate limit / auth / timeout / parse error)
- **Docker ready** with multi-stage build

## Provider Capability Matrix

| Capability | Alpha Vantage | Finnhub | FMP | TwelveData | Yahoo Finance | Marketaux | FRED |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| Quote | ✓ | ✓ | ✓ | ✓ | ✓ | | |
| OHLCV | ✓ | ✓ | ✓ | ✓ | ✓ | | |
| News | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | |
| Global News | ✓ | ✓ | ✓ | | ✓ | ✓ | |
| Fundamentals | ✓ | ✓ | ✓ | ✓ | ✓ | | |
| Balance Sheet | ✓ | ✓ | ✓ | ✓ | ✓ | | |
| Cash Flow | ✓ | ✓ | ✓ | ✓ | ✓ | | |
| Income Statement | ✓ | ✓ | ✓ | ✓ | ✓ | | |
| Insider Transactions | ✓ | ✓ | ✓ | ✓ | ✓ | | |
| Analyst Ratings | | ✓ | ✓ | ✓ | | | |
| Price Target | | ✓ | ✓ | ✓ | | | |
| EPS Estimates | | ✓ | ✓ | ✓ | | | |
| Earnings | | ✓ | ✓ | ✓ | | | |
| Earnings Calendar | | ✓ | ✓ | ✓ | | | |
| Dividends | | ✓ | ✓ | ✓ | | | |
| Splits | | ✓ | ✓ | ✓ | | | |
| Forex Quote | | ✓ | ✓ | ✓ | | | |
| Forex OHLCV | | ✓ | ✓ | ✓ | | | |
| Crypto Quote | | | ✓ | ✓ | | | |
| Crypto OHLCV | | ✓ | ✓ | ✓ | | | |
| Commodity Quote | | | ✓ | ✓ | | | |
| Commodity OHLCV | | | ✓ | ✓ | | | |
| ETF Profile | | ✓ | ✓ | ✓ | | | |
| ETF Holdings | | ✓ | ✓ | ✓ | | | |
| Technical Indicator | | ✓ | ✓ | ✓ | | | |
| Institutional Holders | | ✓ | ✓ | ✓ | | | |
| SEC Filings | | ✓ | ✓ | | | | |
| Market Movers | | | ✓ | | | | |
| Options Chain | | | | | | | |
| ESG Scores | | ✓ | ✓ | | | | |
| Entity Stats | | | | | | | |
| Economic Series | | | | | | | ✓ |
| Series Search | | | | | | | ✓ |
| Categories / Releases | | | | | | | ✓ |
| Geo Series | | | | | | | ✓ |

## Quick Start

### Prerequisites

- Node.js 22+
- API keys for the providers you want to enable (Yahoo Finance does not require a key)

### Install & Run

```bash
npm install
cp config.example.yaml config.yaml
# Edit config.yaml — fill in your API keys, disable providers you don't need
npm run dev
```

The server starts on `http://localhost:3000` by default.

### Docker

```bash
# Edit config.yaml first, then:
docker compose up -d
```

The container exposes port `3003` and mounts `config.yaml` as a read-only volume — API keys never bake into the image.

## API Reference

### Aggregate Endpoints

Fan out to all capable providers and return merged results.

| Method | Path | Description |
|---|---|---|
| GET | `/v1/aggregate/quote/:symbol` | Aggregated quote |
| GET | `/v1/aggregate/news/:symbol?limit=10` | Aggregated news |
| GET | `/v1/aggregate/ohlcv/:symbol?start=YYYY-MM-DD&end=YYYY-MM-DD` | Aggregated OHLCV bars |
| GET | `/v1/aggregate/fundamentals/:symbol?currDate=YYYY-MM-DD` | Aggregated fundamentals |
| GET | `/v1/aggregate/economic-series/:seriesId` | Aggregated economic series |

Response shape:

```json
{
  "data": [ ... ],
  "errors": [
    { "source": "finnhub", "reason": "rate_limit", "message": "Rate limit exceeded" }
  ]
}
```

### Single-Provider Endpoints

Query a specific provider directly. `:source` is one of: `alphavantage`, `finnhub`, `fmp`, `twelvedata`, `yfinance`, `marketaux`.

| Method | Path | Description |
|---|---|---|
| GET | `/v1/provider/:source/quote/:symbol` | Quote |
| GET | `/v1/provider/:source/ohlcv/:symbol?start=...&end=...` | OHLCV bars |
| GET | `/v1/provider/:source/news/:symbol?start=...&end=...&limit=10` | News |
| GET | `/v1/provider/:source/global-news?currDate=...&lookback=7&limit=10` | Global news |
| GET | `/v1/provider/:source/fundamentals/:symbol?currDate=...` | Fundamentals |
| GET | `/v1/provider/:source/balance-sheet/:symbol?freq=quarterly&currDate=...` | Balance sheet |
| GET | `/v1/provider/:source/cash-flow/:symbol?freq=quarterly&currDate=...` | Cash flow |
| GET | `/v1/provider/:source/income-statement/:symbol?freq=quarterly&currDate=...` | Income statement |
| GET | `/v1/provider/:source/insider-transactions/:symbol` | Insider transactions |
| GET | `/v1/provider/:source/analyst-ratings/:symbol` | Analyst ratings |
| GET | `/v1/provider/:source/price-target/:symbol` | Price target consensus |
| GET | `/v1/provider/:source/eps-estimates/:symbol` | EPS estimates |
| GET | `/v1/provider/:source/earnings/:symbol` | Historical earnings |
| GET | `/v1/provider/:source/earnings-calendar?from=...&to=...&symbol=...` | Earnings calendar |
| GET | `/v1/provider/:source/dividends/:symbol?from=...&to=...` | Dividend history |
| GET | `/v1/provider/:source/splits/:symbol?from=...&to=...` | Split history |
| GET | `/v1/provider/:source/forex-quote?pair=EUR/USD` | Forex quote |
| GET | `/v1/provider/:source/forex-ohlcv?pair=EUR/USD&start=...&end=...` | Forex OHLCV |
| GET | `/v1/provider/:source/crypto-quote?pair=BTC/USD` | Crypto quote |
| GET | `/v1/provider/:source/crypto-ohlcv?pair=BTC/USD&start=...&end=...` | Crypto OHLCV |
| GET | `/v1/provider/:source/commodity-quote/:symbol` | Commodity quote |
| GET | `/v1/provider/:source/commodity-ohlcv/:symbol?start=...&end=...` | Commodity OHLCV |
| GET | `/v1/provider/:source/etf-profile/:symbol` | ETF profile |
| GET | `/v1/provider/:source/etf-holdings/:symbol` | ETF holdings |
| GET | `/v1/provider/:source/technical-indicator/:symbol?indicator=sma&timePeriod=20&start=...&end=...` | Technical indicator |
| GET | `/v1/provider/:source/institutional-holders/:symbol` | Institutional holders |
| GET | `/v1/provider/:source/sec-filings/:symbol?form=10-K&limit=20` | SEC filings |
| GET | `/v1/provider/:source/market-movers` | Market movers (gainers/losers/active) |
| GET | `/v1/provider/:source/options-chain/:symbol?expiration=...` | Options chain |
| GET | `/v1/provider/:source/esg/:symbol` | ESG scores |
| GET | `/v1/provider/:source/entity-stats/:symbol` | Entity sentiment stats |

### FRED-Specific Endpoints

| Method | Path | Description |
|---|---|---|
| GET | `/v1/provider/fred/series/:seriesId` | Economic time series |
| GET | `/v1/provider/fred/series-search?q=...&limit=20` | Search series |
| GET | `/v1/provider/fred/series-metadata/:seriesId` | Series metadata |
| GET | `/v1/provider/fred/categories/:categoryId?` | Browse categories |
| GET | `/v1/provider/fred/releases?limit=20` | Recent releases |
| GET | `/v1/provider/fred/geo-series/:seriesId?date=YYYY-MM-DD` | GeoFRED regional data |

### Health Check

```
GET /healthz
```

Returns enabled/disabled status and capabilities for every provider.

## Configuration

Configuration is loaded from `config.yaml` (Zod-validated at startup). See [`config.example.yaml`](config.example.yaml) for the full template.

```yaml
providers:
  alphavantage:
    enabled: true
    apiKey: "YOUR_KEY"
  yfinance:
    enabled: true          # No API key required
  fred:
    enabled: false
    apiKey: ""

server:
  port: 3000
```

Each provider can be independently enabled/disabled. The `baseUrl` field is optional and defaults to the official API endpoint.

## Development

```bash
npm run dev          # Start with tsx (hot reload)
npm run build        # Compile TypeScript
npm start            # Run compiled JS
npm test             # Run tests once
npm run test:watch   # Watch mode
```

## Project Structure

```
src/
├── index.ts              # Server entry — provider init, route mounting
├── config/
│   ├── schema.ts         # Zod config schema
│   └── loader.ts         # YAML loader with validation
├── providers/
│   ├── base.ts           # Shared types, capability interfaces, type guards
│   ├── alphavantage.ts
│   ├── finnhub.ts
│   ├── fmp.ts
│   ├── fred.ts
│   ├── marketaux.ts
│   ├── twelvedata.ts
│   └── yfinance.ts
├── aggregator/
│   └── index.ts          # Fan-out + error classification
└── routes/
    ├── aggregate.ts      # /v1/aggregate/* routes
    └── provider.ts       # /v1/provider/* routes
```

## Tech Stack

| Layer | Choice |
|---|---|
| Runtime | Node.js 22 |
| Language | TypeScript 5 (strict) |
| HTTP Framework | Hono |
| HTTP Client | ky |
| Rate Limiting | Bottleneck |
| Config Validation | Zod |
| Yahoo Finance | yahoo-finance2 |
| Testing | Vitest |

## License

[MIT](LICENSE)
