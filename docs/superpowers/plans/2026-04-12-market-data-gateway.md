# Market Data Gateway Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 构建一个 TypeScript 微服务，将 Alpha Vantage、Finnhub、FMP、Marketaux、Twelve Data、FRED 六个金融数据源聚合到单一 Hono HTTP 网关。

**Architecture:** YAML 配置驱动 provider 启用状态；每个 Provider 实现统一接口；Aggregator 并发 fan-out 并将部分失败收入结构化 errors 数组；Hono 路由暴露聚合端点和透传端点；Bottleneck 在 provider 层实现速率限制。

**Tech Stack:** TypeScript 5 · Hono 4 + @hono/node-server · Zod · ky · js-yaml · bottleneck · vitest

---

## File Map

| 文件 | 职责 |
|---|---|
| `src/config/schema.ts` | config.yaml 的 Zod schema |
| `src/config/loader.ts` | 读取并验证 config.yaml，启动时 fail-fast |
| `src/providers/base.ts` | Provider 接口、结果类型、AggregateError |
| `src/providers/alphavantage.ts` | Alpha Vantage 工厂函数（fetchQuote） |
| `src/providers/finnhub.ts` | Finnhub 工厂函数（fetchQuote、fetchNews） |
| `src/providers/fmp.ts` | FMP 工厂函数（fetchQuote、fetchNews） |
| `src/providers/marketaux.ts` | Marketaux 工厂函数（fetchNews） |
| `src/providers/twelvedata.ts` | Twelve Data 工厂函数（fetchQuote） |
| `src/providers/fred.ts` | FRED 工厂函数（fetchEconomicSeries） |
| `src/aggregator/index.ts` | 并发 fan-out + 错误分类 |
| `src/routes/aggregate.ts` | /v1/aggregate/* 路由 |
| `src/routes/provider.ts` | /v1/provider/:source/* 路由 |
| `src/index.ts` | 应用入口：组装 providers、注册路由、/healthz |
| `tests/config/loader.test.ts` | Config loader 单元测试 |
| `tests/providers/*.test.ts` | Provider 单元测试（mock ky） |
| `tests/aggregator/index.test.ts` | Aggregator 测试（stub providers） |
| `tests/routes/*.test.ts` | 路由测试（Hono app.request()） |

---

## Task 1: 项目脚手架

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vitest.config.ts`
- Create: `.gitignore`
- Create: `config.example.yaml`

- [ ] **Step 1: 创建 package.json**

```json
{
  "name": "market-data-gateway",
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "tsx src/index.ts",
    "build": "tsc",
    "start": "node dist/index.js",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "dependencies": {
    "@hono/node-server": "^1.13.0",
    "bottleneck": "^2.19.5",
    "hono": "^4.6.0",
    "js-yaml": "^4.1.0",
    "ky": "^1.7.0",
    "zod": "^3.23.0"
  },
  "devDependencies": {
    "@types/js-yaml": "^4.0.9",
    "@types/node": "^22.0.0",
    "tsx": "^4.19.0",
    "typescript": "^5.7.0",
    "vitest": "^2.0.0"
  }
}
```

- [ ] **Step 2: 创建 tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "outDir": "./dist",
    "rootDir": "./src",
    "strict": true,
    "skipLibCheck": true
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist"]
}
```

- [ ] **Step 3: 创建 vitest.config.ts**

```typescript
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
  },
})
```

- [ ] **Step 4: 创建 .gitignore**

```
node_modules/
dist/
config.yaml
```

- [ ] **Step 5: 创建 config.example.yaml**

```yaml
providers:
  alphavantage:
    enabled: true
    apiKey: "YOUR_ALPHAVANTAGE_KEY"
    baseUrl: "https://www.alphavantage.co"

  finnhub:
    enabled: true
    apiKey: "YOUR_FINNHUB_KEY"
    baseUrl: "https://finnhub.io/api/v1"

  fmp:
    enabled: true
    apiKey: "YOUR_FMP_KEY"
    baseUrl: "https://financialmodelingprep.com/api/v3"

  marketaux:
    enabled: true
    apiKey: "YOUR_MARKETAUX_KEY"
    baseUrl: "https://api.marketaux.com/v1"

  twelvedata:
    enabled: true
    apiKey: "YOUR_TWELVEDATA_KEY"
    baseUrl: "https://api.twelvedata.com"

  fred:
    enabled: true
    apiKey: "YOUR_FRED_KEY"
    baseUrl: "https://api.stlouisfed.org/fred"

server:
  port: 3000
```

- [ ] **Step 6: 安装依赖**

运行: `npm install`
期望: `node_modules/` 填充完成，无错误

- [ ] **Step 7: Commit**

```bash
git init
git add package.json tsconfig.json vitest.config.ts .gitignore config.example.yaml
git commit -m "chore: scaffold project structure"
```

---

## Task 2: Config Schema & Loader

**Files:**
- Create: `src/config/schema.ts`
- Create: `src/config/loader.ts`
- Create: `tests/config/loader.test.ts`
- Create: `tests/fixtures/config.test.yaml`

- [ ] **Step 1: 创建测试 fixture**

创建 `tests/fixtures/config.test.yaml`:
```yaml
providers:
  finnhub:
    enabled: true
    apiKey: "test-key-123"
    baseUrl: "https://finnhub.io/api/v1"
  alphavantage:
    enabled: false
    apiKey: ""
server:
  port: 3001
```

- [ ] **Step 2: 写失败测试**

创建 `tests/config/loader.test.ts`:
```typescript
import { describe, it, expect } from 'vitest'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadConfig } from '../../src/config/loader.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const fixture = path.join(__dirname, '../fixtures/config.test.yaml')

describe('loadConfig', () => {
  it('reads enabled provider config', () => {
    const config = loadConfig(fixture)
    expect(config.providers.finnhub?.enabled).toBe(true)
    expect(config.providers.finnhub?.apiKey).toBe('test-key-123')
    expect(config.server.port).toBe(3001)
  })

  it('does not throw when disabled provider has empty apiKey', () => {
    expect(() => loadConfig(fixture)).not.toThrow()
  })

  it('throws when config file does not exist', () => {
    expect(() => loadConfig('/nonexistent/config.yaml')).toThrow()
  })
})
```

- [ ] **Step 3: 运行测试确认失败**

运行: `npm test tests/config/loader.test.ts`
期望: FAIL — "Cannot find module '../../src/config/loader.js'"

- [ ] **Step 4: 创建 config schema**

创建 `src/config/schema.ts`:
```typescript
import { z } from 'zod'

const ProviderConfigSchema = z.object({
  enabled: z.boolean().default(false),
  apiKey: z.string().default(''),
  baseUrl: z.string().optional(),
})

export const ConfigSchema = z.object({
  providers: z.object({
    alphavantage: ProviderConfigSchema.optional(),
    finnhub: ProviderConfigSchema.optional(),
    fmp: ProviderConfigSchema.optional(),
    marketaux: ProviderConfigSchema.optional(),
    twelvedata: ProviderConfigSchema.optional(),
    fred: ProviderConfigSchema.optional(),
  }),
  server: z
    .object({ port: z.number().default(3000) })
    .default({ port: 3000 }),
})

export type Config = z.infer<typeof ConfigSchema>
```

- [ ] **Step 5: 创建 config loader**

创建 `src/config/loader.ts`:
```typescript
import { readFileSync } from 'node:fs'
import { load } from 'js-yaml'
import { ConfigSchema } from './schema.js'
import type { Config } from './schema.js'

const DEFAULT_PATH = new URL('../../config.yaml', import.meta.url).pathname

export function loadConfig(filePath: string = DEFAULT_PATH): Config {
  const raw = readFileSync(filePath, 'utf8')
  const parsed = load(raw)
  const result = ConfigSchema.safeParse(parsed)
  if (!result.success) {
    const issues = result.error.issues
      .map(i => `  ${i.path.join('.')}: ${i.message}`)
      .join('\n')
    throw new Error(`Invalid config.yaml:\n${issues}`)
  }
  for (const [name, cfg] of Object.entries(result.data.providers)) {
    if (cfg?.enabled && !cfg.apiKey) {
      throw new Error(`Provider '${name}' is enabled but apiKey is empty`)
    }
  }
  return result.data
}
```

- [ ] **Step 6: 运行测试确认通过**

运行: `npm test tests/config/loader.test.ts`
期望: PASS — 全部 3 个测试通过

- [ ] **Step 7: Commit**

```bash
git add src/config/ tests/config/ tests/fixtures/
git commit -m "feat: config schema and loader with fail-fast validation"
```

---

## Task 3: Provider Base Types

**Files:**
- Create: `src/providers/base.ts`

纯类型定义，无需测试。

- [ ] **Step 1: 创建 base 类型**

创建 `src/providers/base.ts`:
```typescript
export interface QuoteResult {
  symbol: string
  price: number
  change: number
  changePercent: number
  timestamp: string
  source: string
}

export interface NewsItem {
  title: string
  url: string
  publishedAt: string
  summary?: string
  source: string
}

export interface EconomicSeriesResult {
  seriesId: string
  value: number
  date: string
  source: string
}

export interface AggregateError {
  source: string
  reason: 'rate_limit' | 'auth_error' | 'timeout' | 'parse_error' | 'unknown'
  message: string
}

export interface Provider {
  name: string
  fetchQuote?: (symbol: string) => Promise<QuoteResult>
  fetchNews?: (symbol: string, limit?: number) => Promise<NewsItem[]>
  fetchEconomicSeries?: (seriesId: string) => Promise<EconomicSeriesResult[]>
}
```

- [ ] **Step 2: Commit**

```bash
git add src/providers/base.ts
git commit -m "feat: provider interface and result types"
```

---

## Task 4: Alpha Vantage Provider

**Files:**
- Create: `src/providers/alphavantage.ts`
- Create: `tests/providers/alphavantage.test.ts`

- [ ] **Step 1: 写失败测试**

创建 `tests/providers/alphavantage.test.ts`:
```typescript
import { vi, describe, it, expect, beforeEach } from 'vitest'

vi.mock('ky')
import ky from 'ky'

import { createAlphaVantageProvider } from '../../src/providers/alphavantage.js'

describe('AlphaVantageProvider', () => {
  beforeEach(() => vi.clearAllMocks())

  it('fetchQuote maps Global Quote response to QuoteResult', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        'Global Quote': {
          '01. symbol': 'AAPL',
          '05. price': '182.50',
          '09. change': '1.23',
          '10. change percent': '0.68%',
          '07. latest trading day': '2026-04-11',
        },
      }),
    } as any)

    const provider = createAlphaVantageProvider('test-key', 'https://www.alphavantage.co', {
      rateLimitMinTime: 0,
    })
    const result = await provider.fetchQuote!('AAPL')

    expect(result).toEqual({
      symbol: 'AAPL',
      price: 182.5,
      change: 1.23,
      changePercent: 0.68,
      timestamp: '2026-04-11',
      source: 'alphavantage',
    })
  })
})
```

- [ ] **Step 2: 运行测试确认失败**

运行: `npm test tests/providers/alphavantage.test.ts`
期望: FAIL

- [ ] **Step 3: 实现 Alpha Vantage provider**

创建 `src/providers/alphavantage.ts`:
```typescript
import ky from 'ky'
import Bottleneck from 'bottleneck'
import type { Provider, QuoteResult } from './base.js'

interface GlobalQuoteResponse {
  'Global Quote': {
    '01. symbol': string
    '05. price': string
    '09. change': string
    '10. change percent': string
    '07. latest trading day': string
  }
}

export function createAlphaVantageProvider(
  apiKey: string,
  baseUrl: string,
  options?: { rateLimitMinTime?: number },
): Provider {
  const limiter = new Bottleneck({
    minTime: options?.rateLimitMinTime ?? 12000, // 5 req/min
    maxConcurrent: 1,
  })

  return {
    name: 'alphavantage',
    fetchQuote: (symbol: string): Promise<QuoteResult> =>
      limiter.schedule(async () => {
        const data = await ky
          .get(`${baseUrl}/query`, {
            searchParams: { function: 'GLOBAL_QUOTE', symbol, apikey: apiKey },
          })
          .json<GlobalQuoteResponse>()

        const q = data['Global Quote']
        return {
          symbol: q['01. symbol'],
          price: parseFloat(q['05. price']),
          change: parseFloat(q['09. change']),
          changePercent: parseFloat(q['10. change percent'].replace('%', '')),
          timestamp: q['07. latest trading day'],
          source: 'alphavantage',
        }
      }),
  }
}
```

- [ ] **Step 4: 运行测试确认通过**

运行: `npm test tests/providers/alphavantage.test.ts`
期望: PASS

- [ ] **Step 5: Commit**

```bash
git add src/providers/alphavantage.ts tests/providers/alphavantage.test.ts
git commit -m "feat: Alpha Vantage provider"
```

---

## Task 5: Finnhub Provider

**Files:**
- Create: `src/providers/finnhub.ts`
- Create: `tests/providers/finnhub.test.ts`

- [ ] **Step 1: 写失败测试**

创建 `tests/providers/finnhub.test.ts`:
```typescript
import { vi, describe, it, expect, beforeEach } from 'vitest'

vi.mock('ky')
import ky from 'ky'

import { createFinnhubProvider } from '../../src/providers/finnhub.js'

describe('FinnhubProvider', () => {
  beforeEach(() => vi.clearAllMocks())

  it('fetchQuote maps Finnhub response to QuoteResult', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({ c: 182.5, d: 1.23, dp: 0.68, t: 1712836800 }),
    } as any)

    const provider = createFinnhubProvider('test-key', 'https://finnhub.io/api/v1', {
      rateLimitMinTime: 0,
    })
    const result = await provider.fetchQuote!('AAPL')

    expect(result.symbol).toBe('AAPL')
    expect(result.price).toBe(182.5)
    expect(result.change).toBe(1.23)
    expect(result.changePercent).toBe(0.68)
    expect(result.source).toBe('finnhub')
  })

  it('fetchNews maps Finnhub company-news to NewsItem[]', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue([
        {
          headline: 'Apple reports earnings',
          url: 'https://example.com/1',
          datetime: 1712836800,
          summary: 'Summary text',
        },
      ]),
    } as any)

    const provider = createFinnhubProvider('test-key', 'https://finnhub.io/api/v1', {
      rateLimitMinTime: 0,
    })
    const result = await provider.fetchNews!('AAPL', 1)

    expect(result).toHaveLength(1)
    expect(result[0].title).toBe('Apple reports earnings')
    expect(result[0].source).toBe('finnhub')
  })
})
```

- [ ] **Step 2: 运行测试确认失败**

运行: `npm test tests/providers/finnhub.test.ts`
期望: FAIL

- [ ] **Step 3: 实现 Finnhub provider**

创建 `src/providers/finnhub.ts`:
```typescript
import ky from 'ky'
import Bottleneck from 'bottleneck'
import type { Provider, QuoteResult, NewsItem } from './base.js'

interface FinnhubQuoteResponse {
  c: number
  d: number
  dp: number
  t: number
}

interface FinnhubNewsItem {
  headline: string
  url: string
  datetime: number
  summary: string
}

export function createFinnhubProvider(
  apiKey: string,
  baseUrl: string,
  options?: { rateLimitMinTime?: number },
): Provider {
  const limiter = new Bottleneck({
    minTime: options?.rateLimitMinTime ?? 1000, // 60 req/min
    maxConcurrent: 1,
  })

  return {
    name: 'finnhub',
    fetchQuote: (symbol: string): Promise<QuoteResult> =>
      limiter.schedule(async () => {
        const data = await ky
          .get(`${baseUrl}/quote`, { searchParams: { symbol, token: apiKey } })
          .json<FinnhubQuoteResponse>()
        return {
          symbol,
          price: data.c,
          change: data.d,
          changePercent: data.dp,
          timestamp: new Date(data.t * 1000).toISOString(),
          source: 'finnhub',
        }
      }),

    fetchNews: (symbol: string, limit = 10): Promise<NewsItem[]> =>
      limiter.schedule(async () => {
        const to = new Date().toISOString().slice(0, 10)
        const from = new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10)
        const items = await ky
          .get(`${baseUrl}/company-news`, {
            searchParams: { symbol, from, to, token: apiKey },
          })
          .json<FinnhubNewsItem[]>()
        return items.slice(0, limit).map(item => ({
          title: item.headline,
          url: item.url,
          publishedAt: new Date(item.datetime * 1000).toISOString(),
          summary: item.summary,
          source: 'finnhub',
        }))
      }),
  }
}
```

- [ ] **Step 4: 运行测试确认通过**

运行: `npm test tests/providers/finnhub.test.ts`
期望: PASS

- [ ] **Step 5: Commit**

```bash
git add src/providers/finnhub.ts tests/providers/finnhub.test.ts
git commit -m "feat: Finnhub provider"
```

---

## Task 6: FMP Provider

**Files:**
- Create: `src/providers/fmp.ts`
- Create: `tests/providers/fmp.test.ts`

- [ ] **Step 1: 写失败测试**

创建 `tests/providers/fmp.test.ts`:
```typescript
import { vi, describe, it, expect, beforeEach } from 'vitest'

vi.mock('ky')
import ky from 'ky'

import { createFmpProvider } from '../../src/providers/fmp.js'

describe('FmpProvider', () => {
  beforeEach(() => vi.clearAllMocks())

  it('fetchQuote maps FMP response to QuoteResult', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue([
        { symbol: 'AAPL', price: 182.5, change: 1.23, changesPercentage: 0.68, timestamp: 1712836800 },
      ]),
    } as any)

    const provider = createFmpProvider('test-key', 'https://financialmodelingprep.com/api/v3', {
      rateLimitMinTime: 0,
    })
    const result = await provider.fetchQuote!('AAPL')

    expect(result.symbol).toBe('AAPL')
    expect(result.price).toBe(182.5)
    expect(result.source).toBe('fmp')
  })

  it('fetchNews maps FMP stock_news to NewsItem[]', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue([
        { title: 'Apple news', url: 'https://example.com/2', publishedDate: '2026-04-11 10:00:00', text: 'Body' },
      ]),
    } as any)

    const provider = createFmpProvider('test-key', 'https://financialmodelingprep.com/api/v3', {
      rateLimitMinTime: 0,
    })
    const result = await provider.fetchNews!('AAPL', 1)

    expect(result).toHaveLength(1)
    expect(result[0].title).toBe('Apple news')
    expect(result[0].source).toBe('fmp')
  })
})
```

- [ ] **Step 2: 运行测试确认失败**

运行: `npm test tests/providers/fmp.test.ts`
期望: FAIL

- [ ] **Step 3: 实现 FMP provider**

创建 `src/providers/fmp.ts`:
```typescript
import ky from 'ky'
import Bottleneck from 'bottleneck'
import type { Provider, QuoteResult, NewsItem } from './base.js'

interface FmpQuoteResponse {
  symbol: string
  price: number
  change: number
  changesPercentage: number
  timestamp: number
}

interface FmpNewsResponse {
  title: string
  url: string
  publishedDate: string
  text: string
}

export function createFmpProvider(
  apiKey: string,
  baseUrl: string,
  options?: { rateLimitMinTime?: number },
): Provider {
  const limiter = new Bottleneck({
    minTime: options?.rateLimitMinTime ?? 200,
    maxConcurrent: 1,
  })

  return {
    name: 'fmp',
    fetchQuote: (symbol: string): Promise<QuoteResult> =>
      limiter.schedule(async () => {
        const [item] = await ky
          .get(`${baseUrl}/quote/${symbol}`, { searchParams: { apikey: apiKey } })
          .json<FmpQuoteResponse[]>()
        return {
          symbol: item.symbol,
          price: item.price,
          change: item.change,
          changePercent: item.changesPercentage,
          timestamp: new Date(item.timestamp * 1000).toISOString(),
          source: 'fmp',
        }
      }),

    fetchNews: (symbol: string, limit = 10): Promise<NewsItem[]> =>
      limiter.schedule(async () => {
        const items = await ky
          .get(`${baseUrl}/stock_news`, {
            searchParams: { tickers: symbol, limit, apikey: apiKey },
          })
          .json<FmpNewsResponse[]>()
        return items.map(item => ({
          title: item.title,
          url: item.url,
          publishedAt: item.publishedDate,
          summary: item.text,
          source: 'fmp',
        }))
      }),
  }
}
```

- [ ] **Step 4: 运行测试确认通过**

运行: `npm test tests/providers/fmp.test.ts`
期望: PASS

- [ ] **Step 5: Commit**

```bash
git add src/providers/fmp.ts tests/providers/fmp.test.ts
git commit -m "feat: FMP provider"
```

---

## Task 7: Marketaux Provider

**Files:**
- Create: `src/providers/marketaux.ts`
- Create: `tests/providers/marketaux.test.ts`

- [ ] **Step 1: 写失败测试**

创建 `tests/providers/marketaux.test.ts`:
```typescript
import { vi, describe, it, expect, beforeEach } from 'vitest'

vi.mock('ky')
import ky from 'ky'

import { createMarketauxProvider } from '../../src/providers/marketaux.js'

describe('MarketauxProvider', () => {
  beforeEach(() => vi.clearAllMocks())

  it('fetchNews maps Marketaux response to NewsItem[]', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        data: [
          {
            title: 'AAPL Market News',
            url: 'https://example.com/3',
            published_at: '2026-04-11T10:00:00.000Z',
            description: 'Description text',
          },
        ],
      }),
    } as any)

    const provider = createMarketauxProvider('test-key', 'https://api.marketaux.com/v1', {
      rateLimitMinTime: 0,
    })
    const result = await provider.fetchNews!('AAPL', 1)

    expect(result).toHaveLength(1)
    expect(result[0].title).toBe('AAPL Market News')
    expect(result[0].publishedAt).toBe('2026-04-11T10:00:00.000Z')
    expect(result[0].source).toBe('marketaux')
  })

  it('does not expose fetchQuote', () => {
    const provider = createMarketauxProvider('test-key', 'https://api.marketaux.com/v1')
    expect(provider.fetchQuote).toBeUndefined()
  })
})
```

- [ ] **Step 2: 运行测试确认失败**

运行: `npm test tests/providers/marketaux.test.ts`
期望: FAIL

- [ ] **Step 3: 实现 Marketaux provider**

创建 `src/providers/marketaux.ts`:
```typescript
import ky from 'ky'
import Bottleneck from 'bottleneck'
import type { Provider, NewsItem } from './base.js'

interface MarketauxResponse {
  data: Array<{
    title: string
    url: string
    published_at: string
    description: string
  }>
}

export function createMarketauxProvider(
  apiKey: string,
  baseUrl: string,
  options?: { rateLimitMinTime?: number },
): Provider {
  const limiter = new Bottleneck({
    minTime: options?.rateLimitMinTime ?? 1000,
    maxConcurrent: 1,
  })

  return {
    name: 'marketaux',
    fetchNews: (symbol: string, limit = 10): Promise<NewsItem[]> =>
      limiter.schedule(async () => {
        const data = await ky
          .get(`${baseUrl}/news/all`, {
            searchParams: { symbols: symbol, limit, api_token: apiKey },
          })
          .json<MarketauxResponse>()
        return data.data.map(item => ({
          title: item.title,
          url: item.url,
          publishedAt: item.published_at,
          summary: item.description,
          source: 'marketaux',
        }))
      }),
  }
}
```

- [ ] **Step 4: 运行测试确认通过**

运行: `npm test tests/providers/marketaux.test.ts`
期望: PASS

- [ ] **Step 5: Commit**

```bash
git add src/providers/marketaux.ts tests/providers/marketaux.test.ts
git commit -m "feat: Marketaux provider"
```

---

## Task 8: Twelve Data Provider

**Files:**
- Create: `src/providers/twelvedata.ts`
- Create: `tests/providers/twelvedata.test.ts`

- [ ] **Step 1: 写失败测试**

创建 `tests/providers/twelvedata.test.ts`:
```typescript
import { vi, describe, it, expect, beforeEach } from 'vitest'

vi.mock('ky')
import ky from 'ky'

import { createTwelveDataProvider } from '../../src/providers/twelvedata.js'

describe('TwelveDataProvider', () => {
  beforeEach(() => vi.clearAllMocks())

  it('fetchQuote maps Twelve Data response to QuoteResult', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        symbol: 'AAPL',
        close: '182.50',
        change: '1.23',
        percent_change: '0.68',
        datetime: '2026-04-11',
      }),
    } as any)

    const provider = createTwelveDataProvider('test-key', 'https://api.twelvedata.com', {
      rateLimitMinTime: 0,
    })
    const result = await provider.fetchQuote!('AAPL')

    expect(result.symbol).toBe('AAPL')
    expect(result.price).toBe(182.5)
    expect(result.changePercent).toBe(0.68)
    expect(result.source).toBe('twelvedata')
  })
})
```

- [ ] **Step 2: 运行测试确认失败**

运行: `npm test tests/providers/twelvedata.test.ts`
期望: FAIL

- [ ] **Step 3: 实现 Twelve Data provider**

创建 `src/providers/twelvedata.ts`:
```typescript
import ky from 'ky'
import Bottleneck from 'bottleneck'
import type { Provider, QuoteResult } from './base.js'

interface TwelveDataQuoteResponse {
  symbol: string
  close: string
  change: string
  percent_change: string
  datetime: string
}

export function createTwelveDataProvider(
  apiKey: string,
  baseUrl: string,
  options?: { rateLimitMinTime?: number },
): Provider {
  const limiter = new Bottleneck({
    minTime: options?.rateLimitMinTime ?? 7500, // 8 req/min
    maxConcurrent: 1,
  })

  return {
    name: 'twelvedata',
    fetchQuote: (symbol: string): Promise<QuoteResult> =>
      limiter.schedule(async () => {
        const data = await ky
          .get(`${baseUrl}/quote`, { searchParams: { symbol, apikey: apiKey } })
          .json<TwelveDataQuoteResponse>()
        return {
          symbol: data.symbol,
          price: parseFloat(data.close),
          change: parseFloat(data.change),
          changePercent: parseFloat(data.percent_change),
          timestamp: data.datetime,
          source: 'twelvedata',
        }
      }),
  }
}
```

- [ ] **Step 4: 运行测试确认通过**

运行: `npm test tests/providers/twelvedata.test.ts`
期望: PASS

- [ ] **Step 5: Commit**

```bash
git add src/providers/twelvedata.ts tests/providers/twelvedata.test.ts
git commit -m "feat: Twelve Data provider"
```

---

## Task 9: FRED Provider

**Files:**
- Create: `src/providers/fred.ts`
- Create: `tests/providers/fred.test.ts`

- [ ] **Step 1: 写失败测试**

创建 `tests/providers/fred.test.ts`:
```typescript
import { vi, describe, it, expect, beforeEach } from 'vitest'

vi.mock('ky')
import ky from 'ky'

import { createFredProvider } from '../../src/providers/fred.js'

describe('FredProvider', () => {
  beforeEach(() => vi.clearAllMocks())

  it('fetchEconomicSeries maps FRED observations to results, filtering missing values', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        observations: [
          { date: '2026-01-01', value: '28500.0' },
          { date: '2025-10-01', value: '.' }, // missing — should be filtered
          { date: '2025-07-01', value: '28100.0' },
        ],
      }),
    } as any)

    const provider = createFredProvider('test-key', 'https://api.stlouisfed.org/fred', {
      rateLimitMinTime: 0,
    })
    const result = await provider.fetchEconomicSeries!('GDP')

    expect(result).toHaveLength(2)
    expect(result[0]).toEqual({ seriesId: 'GDP', value: 28500.0, date: '2026-01-01', source: 'fred' })
  })

  it('does not expose fetchQuote or fetchNews', () => {
    const provider = createFredProvider('test-key', 'https://api.stlouisfed.org/fred')
    expect(provider.fetchQuote).toBeUndefined()
    expect(provider.fetchNews).toBeUndefined()
  })
})
```

- [ ] **Step 2: 运行测试确认失败**

运行: `npm test tests/providers/fred.test.ts`
期望: FAIL

- [ ] **Step 3: 实现 FRED provider**

创建 `src/providers/fred.ts`:
```typescript
import ky from 'ky'
import Bottleneck from 'bottleneck'
import type { Provider, EconomicSeriesResult } from './base.js'

interface FredResponse {
  observations: Array<{ date: string; value: string }>
}

export function createFredProvider(
  apiKey: string,
  baseUrl: string,
  options?: { rateLimitMinTime?: number },
): Provider {
  const limiter = new Bottleneck({
    minTime: options?.rateLimitMinTime ?? 500, // 120 req/min
    maxConcurrent: 1,
  })

  return {
    name: 'fred',
    fetchEconomicSeries: (seriesId: string): Promise<EconomicSeriesResult[]> =>
      limiter.schedule(async () => {
        const data = await ky
          .get(`${baseUrl}/series/observations`, {
            searchParams: { series_id: seriesId, api_key: apiKey, file_type: 'json' },
          })
          .json<FredResponse>()
        return data.observations
          .filter(obs => obs.value !== '.')
          .map(obs => ({
            seriesId,
            value: parseFloat(obs.value),
            date: obs.date,
            source: 'fred',
          }))
      }),
  }
}
```

- [ ] **Step 4: 运行测试确认通过**

运行: `npm test tests/providers/fred.test.ts`
期望: PASS

- [ ] **Step 5: Commit**

```bash
git add src/providers/fred.ts tests/providers/fred.test.ts
git commit -m "feat: FRED provider"
```

---

## Task 10: Aggregator

**Files:**
- Create: `src/aggregator/index.ts`
- Create: `tests/aggregator/index.test.ts`

- [ ] **Step 1: 写失败测试**

创建 `tests/aggregator/index.test.ts`:
```typescript
import { describe, it, expect } from 'vitest'
import { HTTPError, TimeoutError } from 'ky'
import { aggregateQuote, aggregateNews } from '../../src/aggregator/index.js'
import type { Provider } from '../../src/providers/base.js'

const makeQuoteProvider = (name: string, price: number): Provider => ({
  name,
  fetchQuote: async symbol => ({
    symbol,
    price,
    change: 0,
    changePercent: 0,
    timestamp: '2026-04-11',
    source: name,
  }),
})

const makeFailingProvider = (name: string, error: unknown): Provider => ({
  name,
  fetchQuote: async () => { throw error },
  fetchNews: async () => { throw error },
})

describe('aggregateQuote', () => {
  it('collects results from providers that support fetchQuote', async () => {
    const providers: Provider[] = [
      makeQuoteProvider('alpha', 100),
      makeQuoteProvider('beta', 101),
      { name: 'news-only', fetchNews: async () => [] },
    ]
    const result = await aggregateQuote(providers, 'AAPL')
    expect(result.data).toHaveLength(2)
    expect(result.errors).toHaveLength(0)
  })

  it('classifies HTTP 429 as rate_limit', async () => {
    const res = new Response('', { status: 429 })
    const err = new HTTPError(res, new Request('https://x.com'), {})
    const result = await aggregateQuote([makeFailingProvider('alpha', err)], 'AAPL')
    expect(result.errors[0].reason).toBe('rate_limit')
    expect(result.errors[0].source).toBe('alpha')
  })

  it('classifies HTTP 401 as auth_error', async () => {
    const res = new Response('', { status: 401 })
    const err = new HTTPError(res, new Request('https://x.com'), {})
    const result = await aggregateQuote([makeFailingProvider('alpha', err)], 'AAPL')
    expect(result.errors[0].reason).toBe('auth_error')
  })

  it('classifies TimeoutError as timeout', async () => {
    const err = new TimeoutError(new Request('https://x.com'))
    const result = await aggregateQuote([makeFailingProvider('alpha', err)], 'AAPL')
    expect(result.errors[0].reason).toBe('timeout')
  })

  it('classifies generic errors as unknown', async () => {
    const result = await aggregateQuote([makeFailingProvider('alpha', new Error('boom'))], 'AAPL')
    expect(result.errors[0].reason).toBe('unknown')
    expect(result.errors[0].message).toBe('boom')
  })
})

describe('aggregateNews', () => {
  it('merges news from all capable providers', async () => {
    const p1: Provider = {
      name: 'a',
      fetchNews: async () => [
        { title: 'News A', url: 'https://a.com', publishedAt: '2026-04-11', source: 'a' },
      ],
    }
    const p2: Provider = {
      name: 'b',
      fetchNews: async () => [
        { title: 'News B', url: 'https://b.com', publishedAt: '2026-04-11', source: 'b' },
      ],
    }
    const result = await aggregateNews([p1, p2], 'AAPL')
    expect(result.data).toHaveLength(2)
    expect(result.errors).toHaveLength(0)
  })
})
```

- [ ] **Step 2: 运行测试确认失败**

运行: `npm test tests/aggregator/index.test.ts`
期望: FAIL

- [ ] **Step 3: 实现 Aggregator**

创建 `src/aggregator/index.ts`:
```typescript
import { HTTPError, TimeoutError } from 'ky'
import type {
  Provider,
  QuoteResult,
  NewsItem,
  EconomicSeriesResult,
  AggregateError,
} from '../providers/base.js'

export interface AggregateResponse<T> {
  data: T[]
  errors: AggregateError[]
}

function classifyError(source: string, error: unknown): AggregateError {
  if (error instanceof TimeoutError) {
    return { source, reason: 'timeout', message: 'Request timed out' }
  }
  if (error instanceof HTTPError) {
    const { status } = error.response
    if (status === 429) return { source, reason: 'rate_limit', message: 'Rate limit exceeded' }
    if (status === 401 || status === 403) return { source, reason: 'auth_error', message: `HTTP ${status}` }
  }
  const message = error instanceof Error ? error.message : 'Unknown error'
  return { source, reason: 'unknown', message }
}

export async function aggregateQuote(
  providers: Provider[],
  symbol: string,
): Promise<AggregateResponse<QuoteResult>> {
  const capable = providers.filter(p => p.fetchQuote !== undefined)
  const settled = await Promise.allSettled(capable.map(p => p.fetchQuote!(symbol)))

  const data: QuoteResult[] = []
  const errors: AggregateError[] = []
  settled.forEach((result, i) => {
    if (result.status === 'fulfilled') data.push(result.value)
    else errors.push(classifyError(capable[i].name, result.reason))
  })
  return { data, errors }
}

export async function aggregateNews(
  providers: Provider[],
  symbol: string,
  limit = 10,
): Promise<AggregateResponse<NewsItem>> {
  const capable = providers.filter(p => p.fetchNews !== undefined)
  const settled = await Promise.allSettled(capable.map(p => p.fetchNews!(symbol, limit)))

  const data: NewsItem[] = []
  const errors: AggregateError[] = []
  settled.forEach((result, i) => {
    if (result.status === 'fulfilled') data.push(...result.value)
    else errors.push(classifyError(capable[i].name, result.reason))
  })
  return { data, errors }
}
```

- [ ] **Step 4: 运行测试确认通过**

运行: `npm test tests/aggregator/index.test.ts`
期望: PASS

- [ ] **Step 5: Commit**

```bash
git add src/aggregator/index.ts tests/aggregator/index.test.ts
git commit -m "feat: aggregator with parallel fan-out and error classification"
```

---

## Task 11: Routes 与应用入口

**Files:**
- Create: `src/routes/aggregate.ts`
- Create: `src/routes/provider.ts`
- Create: `src/index.ts`
- Create: `tests/routes/aggregate.test.ts`
- Create: `tests/routes/provider.test.ts`

- [ ] **Step 1: 写 aggregate 路由失败测试**

创建 `tests/routes/aggregate.test.ts`:
```typescript
import { describe, it, expect } from 'vitest'
import { Hono } from 'hono'
import { createAggregateRouter } from '../../src/routes/aggregate.js'
import type { Provider } from '../../src/providers/base.js'

const stubProvider: Provider = {
  name: 'stub',
  fetchQuote: async symbol => ({
    symbol, price: 150, change: 0, changePercent: 0, timestamp: '2026-04-11', source: 'stub',
  }),
  fetchNews: async () => [
    { title: 'Stub news', url: 'https://example.com', publishedAt: '2026-04-11', source: 'stub' },
  ],
}

describe('GET /v1/aggregate/quote/:symbol', () => {
  it('returns 200 with data and errors arrays', async () => {
    const app = new Hono()
    app.route('/v1/aggregate', createAggregateRouter([stubProvider]))

    const res = await app.request('/v1/aggregate/quote/AAPL')
    expect(res.status).toBe(200)
    const body = await res.json() as { data: unknown[]; errors: unknown[] }
    expect(body.data).toHaveLength(1)
    expect(body.errors).toHaveLength(0)
  })
})

describe('GET /v1/aggregate/news/:symbol', () => {
  it('returns 200 with news items', async () => {
    const app = new Hono()
    app.route('/v1/aggregate', createAggregateRouter([stubProvider]))

    const res = await app.request('/v1/aggregate/news/AAPL')
    expect(res.status).toBe(200)
    const body = await res.json() as { data: unknown[] }
    expect(body.data).toHaveLength(1)
  })
})
```

- [ ] **Step 2: 写 provider 路由失败测试**

创建 `tests/routes/provider.test.ts`:
```typescript
import { describe, it, expect } from 'vitest'
import { Hono } from 'hono'
import { createProviderRouter } from '../../src/routes/provider.js'
import type { Provider } from '../../src/providers/base.js'

const quoteProvider: Provider = {
  name: 'alpha',
  fetchQuote: async symbol => ({
    symbol, price: 150, change: 0, changePercent: 0, timestamp: '2026-04-11', source: 'alpha',
  }),
}

const fredProvider: Provider = {
  name: 'fred',
  fetchEconomicSeries: async seriesId => [
    { seriesId, value: 28500, date: '2026-01-01', source: 'fred' },
  ],
}

describe('GET /v1/provider/:source/quote/:symbol', () => {
  it('returns 200 from named provider', async () => {
    const app = new Hono()
    app.route('/v1/provider', createProviderRouter([quoteProvider]))

    const res = await app.request('/v1/provider/alpha/quote/AAPL')
    expect(res.status).toBe(200)
    const body = await res.json() as { price: number }
    expect(body.price).toBe(150)
  })

  it('returns 404 for unknown provider', async () => {
    const app = new Hono()
    app.route('/v1/provider', createProviderRouter([quoteProvider]))

    const res = await app.request('/v1/provider/unknown/quote/AAPL')
    expect(res.status).toBe(404)
  })

  it('returns 400 when provider does not support quotes', async () => {
    const newsOnly: Provider = { name: 'newsonly', fetchNews: async () => [] }
    const app = new Hono()
    app.route('/v1/provider', createProviderRouter([newsOnly]))

    const res = await app.request('/v1/provider/newsonly/quote/AAPL')
    expect(res.status).toBe(400)
  })
})

describe('GET /v1/provider/fred/series/:seriesId', () => {
  it('returns FRED series data', async () => {
    const app = new Hono()
    app.route('/v1/provider', createProviderRouter([fredProvider]))

    const res = await app.request('/v1/provider/fred/series/GDP')
    expect(res.status).toBe(200)
    const body = await res.json() as Array<{ value: number }>
    expect(body[0].value).toBe(28500)
  })
})
```

- [ ] **Step 3: 运行测试确认失败**

运行: `npm test tests/routes/`
期望: FAIL

- [ ] **Step 4: 实现 aggregate 路由**

创建 `src/routes/aggregate.ts`:
```typescript
import { Hono } from 'hono'
import { aggregateQuote, aggregateNews } from '../aggregator/index.js'
import type { Provider } from '../providers/base.js'

export function createAggregateRouter(providers: Provider[]) {
  const app = new Hono()

  app.get('/quote/:symbol', async c => {
    const symbol = c.req.param('symbol')
    return c.json(await aggregateQuote(providers, symbol))
  })

  app.get('/news/:symbol', async c => {
    const symbol = c.req.param('symbol')
    const limit = Number(c.req.query('limit') ?? 10)
    return c.json(await aggregateNews(providers, symbol, limit))
  })

  return app
}
```

- [ ] **Step 5: 实现 provider 路由**

创建 `src/routes/provider.ts`:
```typescript
import { Hono } from 'hono'
import { HTTPError, TimeoutError } from 'ky'
import type { Provider } from '../providers/base.js'

function errorResponse(error: unknown): { status: number; message: string } {
  if (error instanceof HTTPError) return { status: error.response.status, message: error.message }
  if (error instanceof TimeoutError) return { status: 504, message: 'Provider request timed out' }
  return { status: 500, message: error instanceof Error ? error.message : 'Unknown error' }
}

export function createProviderRouter(providers: Provider[]) {
  const app = new Hono()
  const registry = new Map(providers.map(p => [p.name, p]))

  app.get('/:source/quote/:symbol', async c => {
    const source = c.req.param('source')
    const symbol = c.req.param('symbol')
    const provider = registry.get(source)
    if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
    if (!provider.fetchQuote) return c.json({ error: `Provider '${source}' does not support quotes` }, 400)
    try {
      return c.json(await provider.fetchQuote(symbol))
    } catch (err) {
      const { status, message } = errorResponse(err)
      return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
    }
  })

  app.get('/:source/news/:symbol', async c => {
    const source = c.req.param('source')
    const symbol = c.req.param('symbol')
    const limit = Number(c.req.query('limit') ?? 10)
    const provider = registry.get(source)
    if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
    if (!provider.fetchNews) return c.json({ error: `Provider '${source}' does not support news` }, 400)
    try {
      return c.json(await provider.fetchNews(symbol, limit))
    } catch (err) {
      const { status, message } = errorResponse(err)
      return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
    }
  })

  app.get('/fred/series/:seriesId', async c => {
    const provider = registry.get('fred')
    if (!provider?.fetchEconomicSeries) return c.json({ error: 'FRED provider not enabled' }, 404)
    const seriesId = c.req.param('seriesId')
    try {
      return c.json(await provider.fetchEconomicSeries(seriesId))
    } catch (err) {
      const { status, message } = errorResponse(err)
      return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
    }
  })

  return app
}
```

- [ ] **Step 6: 创建应用入口**

创建 `src/index.ts`:
```typescript
import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import { loadConfig } from './config/loader.js'
import { createAlphaVantageProvider } from './providers/alphavantage.js'
import { createFinnhubProvider } from './providers/finnhub.js'
import { createFmpProvider } from './providers/fmp.js'
import { createMarketauxProvider } from './providers/marketaux.js'
import { createTwelveDataProvider } from './providers/twelvedata.js'
import { createFredProvider } from './providers/fred.js'
import { createAggregateRouter } from './routes/aggregate.js'
import { createProviderRouter } from './routes/provider.js'
import type { Provider } from './providers/base.js'

const config = loadConfig()
const p = config.providers

const DEFAULTS = {
  alphavantage: 'https://www.alphavantage.co',
  finnhub: 'https://finnhub.io/api/v1',
  fmp: 'https://financialmodelingprep.com/api/v3',
  marketaux: 'https://api.marketaux.com/v1',
  twelvedata: 'https://api.twelvedata.com',
  fred: 'https://api.stlouisfed.org/fred',
} as const

const providers: Provider[] = []
if (p.alphavantage?.enabled) providers.push(createAlphaVantageProvider(p.alphavantage.apiKey, p.alphavantage.baseUrl ?? DEFAULTS.alphavantage))
if (p.finnhub?.enabled) providers.push(createFinnhubProvider(p.finnhub.apiKey, p.finnhub.baseUrl ?? DEFAULTS.finnhub))
if (p.fmp?.enabled) providers.push(createFmpProvider(p.fmp.apiKey, p.fmp.baseUrl ?? DEFAULTS.fmp))
if (p.marketaux?.enabled) providers.push(createMarketauxProvider(p.marketaux.apiKey, p.marketaux.baseUrl ?? DEFAULTS.marketaux))
if (p.twelvedata?.enabled) providers.push(createTwelveDataProvider(p.twelvedata.apiKey, p.twelvedata.baseUrl ?? DEFAULTS.twelvedata))
if (p.fred?.enabled) providers.push(createFredProvider(p.fred.apiKey, p.fred.baseUrl ?? DEFAULTS.fred))

const app = new Hono()
app.route('/v1/aggregate', createAggregateRouter(providers))
app.route('/v1/provider', createProviderRouter(providers))

app.get('/healthz', c =>
  c.json({
    status: 'ok',
    providers: Object.fromEntries(
      providers.map(prov => [
        prov.name,
        {
          enabled: true,
          capabilities: [
            prov.fetchQuote ? 'fetchQuote' : null,
            prov.fetchNews ? 'fetchNews' : null,
            prov.fetchEconomicSeries ? 'fetchEconomicSeries' : null,
          ].filter(Boolean),
        },
      ])
    ),
  })
)

serve({ fetch: app.fetch, port: config.server.port }, () => {
  console.log(`market-data-gateway listening on :${config.server.port}`)
})
```

- [ ] **Step 7: 运行路由测试确认通过**

运行: `npm test tests/routes/`
期望: PASS

- [ ] **Step 8: 运行全量测试**

运行: `npm test`
期望: 全部测试通过

- [ ] **Step 9: 验证 TypeScript 编译**

运行: `npm run build`
期望: `dist/` 生成，无类型错误

- [ ] **Step 10: Commit**

```bash
git add src/routes/ src/index.ts tests/routes/
git commit -m "feat: Hono routes and app entry point"
```

---

## Task 12: Dockerfile

**Files:**
- Create: `Dockerfile`

- [ ] **Step 1: 创建 Dockerfile**

```dockerfile
FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src/ ./src/
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
# config.yaml 不打入镜像，通过 docker volume mount 在运行时注入，避免 API Key 泄露到镜像层
EXPOSE 3000
CMD ["node", "dist/index.js"]
```

- [ ] **Step 2: 构建镜像验证**

运行: `docker build -t market-data-gateway .`
期望: Successfully built（需先 `cp config.example.yaml config.yaml` 填好 key 再运行服务）

- [ ] **Step 3: Commit**

```bash
git add Dockerfile
git commit -m "chore: Dockerfile for production build"
```
