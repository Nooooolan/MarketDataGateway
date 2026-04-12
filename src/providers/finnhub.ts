import ky from 'ky'
import Bottleneck from 'bottleneck'
import { z } from 'zod'
import type { Provider, QuoteResult, NewsItem, OHLCVBar, FundamentalsResult, FinancialStatement, InsiderTransaction, StatementFrequency } from './base.js'

const FinnhubQuoteSchema = z.object({
  c: z.number(),
  d: z.number(),
  dp: z.number(),
  t: z.number(),
})

const FinnhubNewsSchema = z.array(z.object({
  headline: z.string(),
  url: z.string(),
  datetime: z.number(),
  summary: z.string(),
}))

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

const FinnhubMetricSchema = z.object({ metric: z.record(z.string(), z.any()) })

const FinnhubFinancialsSchema = z.object({ financials: z.array(z.record(z.string(), z.any())).default([]) })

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
        const raw = await ky
          .get(`${baseUrl}/quote`, { searchParams: { symbol, token: apiKey } })
          .json()
        const data = FinnhubQuoteSchema.parse(raw)
        return {
          symbol,
          price: data.c,
          change: data.d,
          changePercent: data.dp,
          timestamp: new Date(data.t * 1000).toISOString(),
          source: 'finnhub',
        }
      }),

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

    fetchGlobalNews: (_currDate: string, _lookbackDays = 7, limit = 10): Promise<NewsItem[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/news`, { searchParams: { category: 'general', token: apiKey } })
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
        const profileRaw = await ky
          .get(`${baseUrl}/stock/profile2`, { searchParams: { symbol, token: apiKey } })
          .json()
        const profile = FinnhubProfileSchema.parse(profileRaw)
        const metricRaw = await ky
          .get(`${baseUrl}/stock/metric`, { searchParams: { symbol, metric: 'all', token: apiKey } })
          .json()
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
          .get(`${baseUrl}/stock/insider-transactions`, { searchParams: { symbol, token: apiKey } })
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
  }
}
