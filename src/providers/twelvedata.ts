import ky from 'ky'
import Bottleneck from 'bottleneck'
import { z } from 'zod'
import type { Provider, QuoteResult, NewsItem, OHLCVBar, FundamentalsResult, FinancialStatement, InsiderTransaction, StatementFrequency } from './base.js'

const TwelveDataQuoteSchema = z.object({
  symbol: z.string(),
  close: z.string(),
  change: z.string(),
  percent_change: z.string(),
  datetime: z.string(),
})

const TwelveDataTimeSeriesSchema = z.object({
  values: z.array(z.object({
    datetime: z.string(), open: z.string(), high: z.string(),
    low: z.string(), close: z.string(), volume: z.string(),
  })).default([]),
})

const TwelveDataPressReleaseSchema = z.array(z.object({
  title: z.string(), date: z.string(), text: z.string().default(''),
}))

const TwelveDataProfileSchema = z.record(z.string(), z.any())

const TwelveDataStatisticsSchema = z.object({
  statistics: z.record(z.string(), z.any()).default({}),
}).passthrough()

const TwelveDataStatementSchema = z.record(
  z.string(), z.array(z.record(z.string(), z.any())).default([]),
)

const TwelveDataInsiderSchema = z.object({
  insider_transactions: z.array(z.object({
    full_name: z.string(), transaction_date: z.string(),
    transaction_type: z.string().default(''), shares: z.number().default(0),
    value: z.number().default(0),
  })).default([]),
})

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
        const raw = await ky
          .get(`${baseUrl}/quote`, { searchParams: { symbol, apikey: apiKey } })
          .json()
        const data = TwelveDataQuoteSchema.parse(raw)
        return {
          symbol: data.symbol,
          price: parseFloat(data.close),
          change: parseFloat(data.change),
          changePercent: parseFloat(data.percent_change),
          timestamp: data.datetime,
          source: 'twelvedata',
        }
      }),

    fetchOHLCV: (symbol: string, startDate: string, endDate: string): Promise<OHLCVBar[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/time_series`, {
            searchParams: {
              symbol,
              interval: '1day',
              start_date: startDate,
              end_date: endDate,
              apikey: apiKey,
            },
          })
          .json()
        const data = TwelveDataTimeSeriesSchema.parse(raw)
        return data.values
          .map(bar => ({
            date: bar.datetime,
            open: parseFloat(bar.open),
            high: parseFloat(bar.high),
            low: parseFloat(bar.low),
            close: parseFloat(bar.close),
            volume: parseFloat(bar.volume),
            source: 'twelvedata',
          }))
          .sort((a, b) => a.date.localeCompare(b.date))
      }),

    fetchNews: (symbol: string, _startDate?: string, _endDate?: string, _limit?: number): Promise<NewsItem[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/press_releases`, {
            searchParams: { symbol, apikey: apiKey },
          })
          .json()
        // Response may be bare array or wrapped in { press_releases: [...] }
        const arrayRaw = Array.isArray(raw) ? raw : (raw as any).press_releases ?? raw
        const data = TwelveDataPressReleaseSchema.parse(arrayRaw)
        return data.map(item => ({
          title: item.title,
          url: '',
          publishedAt: item.date,
          summary: item.text.slice(0, 500),
          source: 'twelvedata',
        }))
      }),

    fetchFundamentals: (symbol: string, _currDate?: string): Promise<FundamentalsResult> =>
      limiter.schedule(async () => {
        const profileRaw = await ky
          .get(`${baseUrl}/profile`, {
            searchParams: { symbol, apikey: apiKey },
          })
          .json()
        const profile = TwelveDataProfileSchema.parse(profileRaw)

        const statsRaw = await ky
          .get(`${baseUrl}/statistics`, {
            searchParams: { symbol, apikey: apiKey },
          })
          .json()
        const stats = TwelveDataStatisticsSchema.parse(statsRaw)

        return {
          symbol,
          ...profile,
          statistics: stats.statistics,
          source: 'twelvedata',
        } as FundamentalsResult
      }),

    fetchBalanceSheet: (symbol: string, freq: StatementFrequency = 'quarterly', _currDate?: string): Promise<FinancialStatement> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/balance_sheet`, {
            searchParams: { symbol, period: freq, apikey: apiKey },
          })
          .json()
        const data = TwelveDataStatementSchema.parse(raw)
        const rows = (data['balance_sheet'] ?? []) as Array<Record<string, unknown>>
        return {
          symbol,
          freq,
          reports: rows.map(row => ({
            fiscalDateEnding: row['fiscal_date'] as string,
            ...row,
          })),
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
        const rows = (data['cash_flow'] ?? []) as Array<Record<string, unknown>>
        return {
          symbol,
          freq,
          reports: rows.map(row => ({
            fiscalDateEnding: row['fiscal_date'] as string,
            ...row,
          })),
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
        const rows = (data['income_statement'] ?? []) as Array<Record<string, unknown>>
        return {
          symbol,
          freq,
          reports: rows.map(row => ({
            fiscalDateEnding: row['fiscal_date'] as string,
            ...row,
          })),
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
  }
}
