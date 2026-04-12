# Market Data Gateway — 设计规范

**日期：** 2026-04-12  
**状态：** 已批准  
**技术栈：** TypeScript + Hono + Zod + ky  

---

## 1. 项目定位

`market-data-gateway` 是一个独立的 TypeScript 微服务，整合以下 6 个国际金融数据源：

| 数据源 | 文档 |
|---|---|
| Alpha Vantage | https://www.alphavantage.co/documentation/ |
| Finnhub | https://finnhub.io/docs/api |
| Financial Modeling Prep (FMP) | https://site.financialmodelingprep.com/developer/docs |
| Marketaux | https://www.marketaux.com/documentation |
| Twelve Data | https://twelvedata.com/docs |
| FRED | https://fred.stlouisfed.org/docs/api/fred/ |

服务以 Docker 容器形式接入 `daily_stock_analysis` 的 docker-compose 编排，供 Python 后端或其他客户端消费。

---

## 2. 架构

### 2.1 项目结构

```
market-data-gateway/
├── config.yaml               # 数据源 API Key 配置（git-ignored）
├── config.example.yaml       # 配置模板（入库）
├── src/
│   ├── config/
│   │   ├── schema.ts         # Zod schema，验证 config.yaml 结构
│   │   └── loader.ts         # 读取并 parse config.yaml
│   ├── providers/            # 每个数据源一个文件
│   │   ├── base.ts           # Provider 接口定义
│   │   ├── alphavantage.ts
│   │   ├── finnhub.ts
│   │   ├── fmp.ts
│   │   ├── marketaux.ts
│   │   ├── twelvedata.ts
│   │   └── fred.ts
│   ├── aggregator/
│   │   └── index.ts          # 并发调用多源、合并结果、标记失败
│   ├── routes/
│   │   ├── aggregate.ts      # /v1/aggregate/* 聚合端点
│   │   └── provider.ts       # /v1/provider/:source/* 透传端点
│   └── index.ts              # Hono app 入口
├── Dockerfile
├── package.json
└── tsconfig.json
```

### 2.2 数据流

```
调用方 → Hono Router
           ├─ /v1/aggregate/quote   → Aggregator → [Provider A, B, C...] 并发
           │                                       → 合并成功结果 + 失败列表
           └─ /v1/provider/:source/quote → 直接调用单个 Provider → 返回
```

**设计原则：**
- 每个 Provider 实现同一个 `Provider` 接口，Aggregator 无需感知具体数据源实现
- 配置文件中 `enabled: false` 或未配置 Key 的数据源自动跳过

---

## 3. 配置文件

`config.example.yaml`：

```yaml
providers:
  alphavantage:
    enabled: true
    apiKey: "YOUR_KEY"
    baseUrl: "https://www.alphavantage.co"

  finnhub:
    enabled: true
    apiKey: "YOUR_KEY"
    baseUrl: "https://finnhub.io/api/v1"

  fmp:
    enabled: true
    apiKey: "YOUR_KEY"
    baseUrl: "https://financialmodelingprep.com/api/v3"

  marketaux:
    enabled: true
    apiKey: "YOUR_KEY"
    baseUrl: "https://api.marketaux.com/v1"

  twelvedata:
    enabled: true
    apiKey: "YOUR_KEY"
    baseUrl: "https://api.twelvedata.com"

  fred:
    enabled: true
    apiKey: "YOUR_KEY"
    baseUrl: "https://api.stlouisfed.org/fred"

server:
  port: 3000
```

**验证规则：**
- `enabled: false` 的数据源自动跳过，不参与聚合也不注册透传路由
- `apiKey` 为空字符串时 Zod 校验失败，启动时 fail-fast 并打印明确错误
- `baseUrl` 有默认值，可覆盖（方便 mock 测试）

---

## 4. Provider 接口 & 数据结构

### 4.1 接口定义

不同数据源能力不同（FRED 只提供宏观经济序列，Marketaux 主要提供新闻），接口使用**可选能力声明**，Provider 只实现自己支持的方法：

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
  seriesId: string       // 如 "GDP", "FEDFUNDS"
  value: number
  date: string
  source: string
}

export interface Provider {
  name: string
  // 各 Provider 只实现自己支持的方法，不支持的留 undefined
  fetchQuote?: (symbol: string) => Promise<QuoteResult>
  fetchNews?: (symbol: string, limit?: number) => Promise<NewsItem[]>
  fetchEconomicSeries?: (seriesId: string) => Promise<EconomicSeriesResult[]>
}
```

**各数据源能力矩阵：**

| 数据源 | fetchQuote | fetchNews | fetchEconomicSeries |
|---|---|---|---|
| Alpha Vantage | ✓ | — | — |
| Finnhub | ✓ | ✓ | — |
| FMP | ✓ | ✓ | — |
| Marketaux | — | ✓ | — |
| Twelve Data | ✓ | — | — |
| FRED | — | — | ✓ |

### 4.2 聚合响应结构

```typescript
// 部分成功返回示例
{
  "data": [
    { "source": "finnhub", "price": 182.5, ... },
    { "source": "twelvedata", "price": 182.48, ... }
  ],
  "errors": [
    { "source": "alphavantage", "reason": "rate_limit", "message": "..." },
    { "source": "fmp", "reason": "timeout", "message": "..." }
  ]
}
```

### 4.3 错误分类

| reason | 触发条件 |
|---|---|
| `rate_limit` | HTTP 429 |
| `auth_error` | HTTP 401 / 403 |
| `timeout` | ky 请求超时 |
| `parse_error` | 响应格式与 Zod schema 不符 |
| `unknown` | 其他异常 |

透传接口（`/v1/provider/:source/*`）在数据源失败时直接返回对应 HTTP 状态码 + 错误详情，不做合并。

---

## 5. API 端点

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/v1/aggregate/quote/:symbol` | 聚合报价，支持 quote 的数据源并发查询 |
| GET | `/v1/aggregate/news/:symbol` | 聚合新闻，支持 news 的数据源并发查询 |
| GET | `/v1/provider/:source/quote/:symbol` | 指定数据源报价（仅支持 quote 的数据源） |
| GET | `/v1/provider/:source/news/:symbol` | 指定数据源新闻（仅支持 news 的数据源） |
| GET | `/v1/provider/fred/series/:seriesId` | FRED 宏观经济序列（如 GDP、FEDFUNDS） |
| GET | `/healthz` | 健康检查，返回各数据源状态（见下方 schema） |

**`/healthz` 响应 schema：**

```typescript
{
  "status": "ok",                // 只要服务本身运行正常就返回 "ok"
  "providers": {
    "finnhub": {
      "enabled": true,
      "capabilities": ["fetchQuote", "fetchNews"]
    },
    "fred": {
      "enabled": true,
      "capabilities": ["fetchEconomicSeries"]
    },
    "alphavantage": {
      "enabled": false,
      "capabilities": []
    }
    // ...其余数据源
  }
}
```

注意：`/healthz` 不主动探活各数据源（不发出网络请求），仅反映配置状态，避免拖慢健康检查响应时间。

---

## 6. Docker 集成

### 6.1 Dockerfile（多阶段构建）

```dockerfile
FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
# config.yaml 不打进镜像，通过 compose volume mount 注入（避免 API Key 泄露到镜像层）
EXPOSE 3000
CMD ["node", "dist/index.js"]
```

### 6.2 接入 daily_stock_analysis docker-compose

```yaml
services:
  market-data-gateway:
    build: ./market-data-gateway
    ports:
      - "3000:3000"
    volumes:
      - ./market-data-gateway/config.yaml:/app/config.yaml:ro
```

---

## 7. 关键依赖

| 包 | 用途 |
|---|---|
| `hono` | HTTP 框架，TypeScript-first |
| `zod` | 配置文件校验 + 响应 schema 验证 |
| `ky` | HTTP 客户端，基于 Fetch API |
| `js-yaml` | 解析 config.yaml |
| `bottleneck` | Provider 级别请求限流，防止触发各数据源 rate limit（如 Alpha Vantage 5 req/min） |
| `typescript` | 编译器 |
| `tsx` | 开发时直接运行 TS |
