import ky from 'ky'
import Bottleneck from 'bottleneck'
import { z } from 'zod'
import type { Provider, QuoteResult, NewsItem, OHLCVBar, FundamentalsResult, FinancialStatement, InsiderTransaction, StatementFrequency } from './base.js'

const FmpQuoteSchema = z.array(z.object({
  symbol: z.string(),
  price: z.number(),
  change: z.number(),
  changesPercentage: z.number(),
  timestamp: z.number(),
}))

const FmpNewsSchema = z.array(z.object({
  title: z.string(),
  url: z.string(),
  publishedDate: z.string(),
  text: z.string(),
}))

const FmpHistoricalSchema = z.object({
  historical: z.array(z.object({
    date: z.string(), open: z.number(), high: z.number(), low: z.number(),
    close: z.number(), adjClose: z.number().optional(), volume: z.number(),
  })).default([]),
})
const FmpProfileSchema = z.array(z.record(z.string(), z.any()))
const FmpKeyMetricsSchema = z.array(z.record(z.string(), z.any()))
const FmpStatementSchema = z.array(z.record(z.string(), z.any()))
const FmpInsiderSchema = z.array(z.object({
  transactionDate: z.string(), reportingName: z.string(),
  transactionType: z.string().default(''), securitiesTransacted: z.number(),
  price: z.number().default(0),
}))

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
        const raw = await ky
          .get(`${baseUrl}/quote/${symbol}`, { searchParams: { apikey: apiKey } })
          .json()
        const items = FmpQuoteSchema.parse(raw)
        const item = items[0]
        if (!item) throw new Error(`FMP returned no data for symbol: ${symbol}`)
        return {
          symbol: item.symbol,
          price: item.price,
          change: item.change,
          changePercent: item.changesPercentage,
          timestamp: new Date(item.timestamp * 1000).toISOString(),
          source: 'fmp',
        }
      }),

    fetchNews: (symbol: string, startDate?: string, endDate?: string, limit = 10): Promise<NewsItem[]> =>
      limiter.schedule(async () => {
        const params: Record<string, string | number> = { tickers: symbol, limit, apikey: apiKey }
        if (startDate) params.from = startDate
        if (endDate) params.to = endDate
        const raw = await ky.get(`${baseUrl}/stock_news`, { searchParams: params }).json()
        const items = FmpNewsSchema.parse(raw)
        return items.map(item => ({ title: item.title, url: item.url, publishedAt: item.publishedDate, summary: item.text, source: 'fmp' }))
      }),

    fetchGlobalNews: (currDate: string, lookbackDays = 7, limit = 10): Promise<NewsItem[]> =>
      limiter.schedule(async () => {
        const params: Record<string, string | number> = { limit, apikey: apiKey }
        // Compute from date by subtracting lookbackDays from currDate
        const toDate = new Date(currDate)
        const fromDate = new Date(currDate)
        fromDate.setDate(fromDate.getDate() - lookbackDays)
        const fromStr = fromDate.toISOString().slice(0, 10)
        const toStr = toDate.toISOString().slice(0, 10)
        params.from = fromStr
        params.to = toStr
        const raw = await ky.get(`${baseUrl}/stock_news`, { searchParams: params }).json()
        const items = FmpNewsSchema.parse(raw)
        return items.map(item => ({ title: item.title, url: item.url, publishedAt: item.publishedDate, summary: item.text, source: 'fmp' }))
      }),

    fetchOHLCV: (symbol: string, startDate: string, endDate: string): Promise<OHLCVBar[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/historical-price-full/${symbol}`, {
            searchParams: { from: startDate, to: endDate, apikey: apiKey },
          })
          .json()
        const parsed = FmpHistoricalSchema.parse(raw)
        return parsed.historical
          .sort((a, b) => a.date.localeCompare(b.date))
          .map(bar => ({
            date: bar.date,
            open: bar.open,
            high: bar.high,
            low: bar.low,
            close: bar.adjClose ?? bar.close,
            volume: bar.volume,
            source: 'fmp',
          }))
      }),

    fetchFundamentals: (symbol: string): Promise<FundamentalsResult> =>
      limiter.schedule(async () => {
        const profileRaw = await ky
          .get(`${baseUrl}/profile/${symbol}`, { searchParams: { apikey: apiKey } })
          .json()
        const metricsRaw = await ky
          .get(`${baseUrl}/key-metrics/${symbol}`, { searchParams: { limit: 1, apikey: apiKey } })
          .json()
        const profile = FmpProfileSchema.parse(profileRaw)
        const metrics = FmpKeyMetricsSchema.parse(metricsRaw)
        const profileData = profile[0] ?? {}
        const metricsData = metrics[0] ?? {}
        return {
          ...profileData,
          ...metricsData,
          symbol: (profileData.symbol as string) ?? symbol,
          source: 'fmp',
        }
      }),

    fetchBalanceSheet: (symbol: string, freq: StatementFrequency): Promise<FinancialStatement> =>
      limiter.schedule(async () => {
        const period = freq === 'quarterly' ? 'quarter' : 'annual'
        const raw = await ky
          .get(`${baseUrl}/balance-sheet-statement/${symbol}`, {
            searchParams: { period, apikey: apiKey },
          })
          .json()
        const rows = FmpStatementSchema.parse(raw)
        return {
          symbol,
          freq,
          reports: rows.map(({ date, ...rest }) => ({ fiscalDateEnding: date as string, ...rest })),
          source: 'fmp',
        }
      }),

    fetchCashFlow: (symbol: string, freq: StatementFrequency): Promise<FinancialStatement> =>
      limiter.schedule(async () => {
        const period = freq === 'quarterly' ? 'quarter' : 'annual'
        const raw = await ky
          .get(`${baseUrl}/cash-flow-statement/${symbol}`, {
            searchParams: { period, apikey: apiKey },
          })
          .json()
        const rows = FmpStatementSchema.parse(raw)
        return {
          symbol,
          freq,
          reports: rows.map(({ date, ...rest }) => ({ fiscalDateEnding: date as string, ...rest })),
          source: 'fmp',
        }
      }),

    fetchIncomeStatement: (symbol: string, freq: StatementFrequency): Promise<FinancialStatement> =>
      limiter.schedule(async () => {
        const period = freq === 'quarterly' ? 'quarter' : 'annual'
        const raw = await ky
          .get(`${baseUrl}/income-statement/${symbol}`, {
            searchParams: { period, apikey: apiKey },
          })
          .json()
        const rows = FmpStatementSchema.parse(raw)
        return {
          symbol,
          freq,
          reports: rows.map(({ date, ...rest }) => ({ fiscalDateEnding: date as string, ...rest })),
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
        const items = FmpInsiderSchema.parse(raw)
        return items.map(item => ({
          date: item.transactionDate,
          insider: item.reportingName,
          title: '',
          transactionType: item.transactionType,
          shares: item.securitiesTransacted,
          value: item.securitiesTransacted * item.price,
          source: 'fmp',
        }))
      }),
  }
}
