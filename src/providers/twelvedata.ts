import ky from 'ky'
import Bottleneck from 'bottleneck'
import { z } from 'zod'
import type { Provider, QuoteResult, NewsItem, OHLCVBar, FundamentalsResult, FinancialStatement, InsiderTransaction, StatementFrequency, AnalystRating, PriceTarget, EpsEstimate, EarningsResult, EarningsEvent, DividendRecord, SplitRecord, ForexQuote, CryptoQuote, CommodityQuote, ETFProfile, ETFHolding, TechnicalIndicatorResult, InstitutionalHolder } from './base.js'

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

const TwelveDataRecommendationsSchema = z.object({
  recommendations: z.array(z.object({
    period: z.string(), buy: z.number(), hold: z.number(), sell: z.number(),
    strongBuy: z.number().default(0), strongSell: z.number().default(0),
  })).default([]),
})

const TwelveDataPriceTargetSchema = z.object({
  high: z.number(), low: z.number(), median: z.number(), average: z.number(),
})

const TwelveDataEarningEstimateSchema = z.object({
  earning_estimate: z.array(z.object({
    date: z.string(), epsAvg: z.number().nullable().default(null),
    epsHigh: z.number().nullable().default(null), epsLow: z.number().nullable().default(null),
    numberAnalysts: z.number().default(0),
  })).default([]),
})

const TwelveDataEarningsResultSchema = z.object({
  earnings: z.array(z.object({
    date: z.string(), eps_actual: z.number().nullable().default(null),
    eps_estimate: z.number().nullable().default(null),
  })).default([]),
})

const TwelveDataEarningsCalendarSchema = z.object({
  earnings: z.array(z.object({
    symbol: z.string(), date: z.string(),
    eps_estimate: z.number().nullable().default(null),
    revenue_estimate: z.number().nullable().default(null),
  })).default([]),
})

const TwelveDataDividendsSchema = z.object({
  dividends: z.array(z.object({
    payment_date: z.string(), amount: z.number(),
  })).default([]),
})

const TwelveDataSplitsSchema = z.object({
  splits: z.array(z.object({
    date: z.string(), ratio: z.string(),
  })).default([]),
})

const TwelveDataExchangeRateSchema = z.object({
  symbol: z.string(), rate: z.number(), timestamp: z.number(),
})

const TwelveDataETFAllDataSchema = z.record(z.string(), z.any())

const TwelveDataETFCompositionSchema = z.object({
  composition: z.array(z.object({
    symbol: z.string(), name: z.string().default(''),
    weight: z.number().default(0), shares: z.number().default(0),
  })).default([]),
})

const TwelveDataTechnicalIndicatorSchema = z.object({
  values: z.array(z.object({ datetime: z.string() }).passthrough()).default([]),
})

const TwelveDataInstitutionalHoldersSchema = z.object({
  institutional_holders: z.array(z.object({
    entity_name: z.string(),
    shares: z.number().default(0),
    date_reported: z.string(),
    change: z.number().optional(),
    value: z.number().optional(),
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

    fetchNews: (symbol: string, _startDate?: string, _endDate?: string, limit?: number): Promise<NewsItem[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/press_releases`, {
            searchParams: { symbol, size: String(limit ?? 10), apikey: apiKey },
          })
          .json()
        // Response may be bare array or wrapped in { press_releases: [...] }
        const arrayRaw = Array.isArray(raw) ? raw : (raw as any).press_releases ?? raw
        const data = TwelveDataPressReleaseSchema.parse(arrayRaw)
        return data.slice(0, limit ?? 10).map(item => ({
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

    fetchAnalystRatings: (symbol: string): Promise<AnalystRating[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/recommendations`, { searchParams: { symbol, apikey: apiKey } })
          .json()
        const data = TwelveDataRecommendationsSchema.parse(raw)
        return data.recommendations.map(r => ({
          period: r.period,
          buy: r.buy,
          hold: r.hold,
          sell: r.sell,
          strongBuy: r.strongBuy,
          strongSell: r.strongSell,
          source: 'twelvedata',
        }))
      }),

    fetchPriceTarget: (symbol: string): Promise<PriceTarget> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/price_target`, { searchParams: { symbol, apikey: apiKey } })
          .json()
        const data = TwelveDataPriceTargetSchema.parse(raw)
        return {
          symbol,
          targetHigh: data.high,
          targetLow: data.low,
          targetMedian: data.median,
          targetMean: data.average,
          source: 'twelvedata',
        }
      }),

    fetchEpsEstimates: (symbol: string): Promise<EpsEstimate[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/earning_estimate`, { searchParams: { symbol, apikey: apiKey } })
          .json()
        const data = TwelveDataEarningEstimateSchema.parse(raw)
        return data.earning_estimate.map(e => ({
          period: e.date,
          epsAvg: e.epsAvg ?? 0,
          epsHigh: e.epsHigh ?? 0,
          epsLow: e.epsLow ?? 0,
          numberAnalysts: e.numberAnalysts,
          source: 'twelvedata',
        }))
      }),

    fetchEarnings: (symbol: string): Promise<EarningsResult[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/earnings`, { searchParams: { symbol, apikey: apiKey } })
          .json()
        const data = TwelveDataEarningsResultSchema.parse(raw)
        return data.earnings.map(e => {
          const surprise =
            e.eps_actual !== null && e.eps_estimate !== null
              ? e.eps_actual - e.eps_estimate
              : null
          const surprisePercent =
            surprise !== null && e.eps_estimate !== null && e.eps_estimate !== 0
              ? (surprise / e.eps_estimate) * 100
              : null
          return {
            date: e.date,
            epsActual: e.eps_actual,
            epsEstimate: e.eps_estimate,
            surprise,
            surprisePercent,
            source: 'twelvedata',
          }
        })
      }),

    fetchEarningsCalendar: (from?: string, to?: string, symbol?: string): Promise<EarningsEvent[]> =>
      limiter.schedule(async () => {
        const params: Record<string, string> = { symbol: symbol ?? '', apikey: apiKey }
        if (from) params.start_date = from
        if (to) params.end_date = to
        const raw = await ky
          .get(`${baseUrl}/earnings_calendar`, { searchParams: params })
          .json()
        const data = TwelveDataEarningsCalendarSchema.parse(raw)
        return data.earnings.map(e => ({
          symbol: e.symbol,
          date: e.date,
          epsEstimate: e.eps_estimate,
          revenueEstimate: e.revenue_estimate,
          source: 'twelvedata',
        }))
      }),

    fetchDividends: (symbol: string, from?: string, to?: string): Promise<DividendRecord[]> =>
      limiter.schedule(async () => {
        const params: Record<string, string> = { symbol, apikey: apiKey }
        if (from) params.start_date = from
        if (to) params.end_date = to
        const raw = await ky
          .get(`${baseUrl}/dividends`, { searchParams: params })
          .json()
        const data = TwelveDataDividendsSchema.parse(raw)
        return data.dividends.map(d => ({
          exDate: d.payment_date,
          amount: d.amount,
          source: 'twelvedata',
        }))
      }),

    fetchSplits: (symbol: string, from?: string, to?: string): Promise<SplitRecord[]> =>
      limiter.schedule(async () => {
        const params: Record<string, string> = { symbol, apikey: apiKey }
        if (from) params.start_date = from
        if (to) params.end_date = to
        const raw = await ky
          .get(`${baseUrl}/splits`, { searchParams: params })
          .json()
        const data = TwelveDataSplitsSchema.parse(raw)
        return data.splits.map(s => {
          const parts = s.ratio.split(/[:/]/)
          return {
            date: s.date,
            fromFactor: parseFloat(parts[1] ?? '1'),
            toFactor: parseFloat(parts[0] ?? '1'),
            source: 'twelvedata',
          }
        })
      }),

    fetchForexQuote: (pair: string): Promise<ForexQuote> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/exchange_rate`, { searchParams: { symbol: pair, apikey: apiKey } })
          .json()
        const data = TwelveDataExchangeRateSchema.parse(raw)
        return {
          pair: data.symbol,
          rate: data.rate,
          timestamp: String(data.timestamp),
          source: 'twelvedata',
        }
      }),

    fetchForexOHLCV: (pair: string, startDate: string, endDate: string): Promise<OHLCVBar[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/time_series`, {
            searchParams: {
              symbol: pair,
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

    fetchCryptoQuote: (pair: string): Promise<CryptoQuote> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/exchange_rate`, { searchParams: { symbol: pair, apikey: apiKey } })
          .json()
        const data = TwelveDataExchangeRateSchema.parse(raw)
        return {
          pair: data.symbol,
          price: data.rate,
          timestamp: String(data.timestamp),
          source: 'twelvedata',
        }
      }),

    fetchCryptoOHLCV: (pair: string, startDate: string, endDate: string): Promise<OHLCVBar[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/time_series`, {
            searchParams: {
              symbol: pair,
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

    fetchCommodityQuote: (symbol: string): Promise<CommodityQuote> =>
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

    fetchCommodityOHLCV: (symbol: string, startDate: string, endDate: string): Promise<OHLCVBar[]> =>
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

    fetchETFProfile: (symbol: string): Promise<ETFProfile> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/etf/all_data`, { searchParams: { symbol, apikey: apiKey } })
          .json()
        const data = TwelveDataETFAllDataSchema.parse(raw)
        return {
          symbol: data['symbol'] as string ?? symbol,
          name: data['name'] as string ?? '',
          expenseRatio: data['expense_ratio'] as number | undefined,
          aum: data['total_assets'] as number | undefined,
          holdingsCount: data['holdings_count'] as number | undefined,
          source: 'twelvedata',
        }
      }),

    fetchETFHoldings: (symbol: string): Promise<ETFHolding[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/etf/composition`, { searchParams: { symbol, apikey: apiKey } })
          .json()
        const data = TwelveDataETFCompositionSchema.parse(raw)
        return data.composition.map(h => ({
          symbol: h.symbol,
          name: h.name,
          weight: h.weight,
          shares: h.shares,
          source: 'twelvedata',
        }))
      }),

    fetchTechnicalIndicator: (symbol: string, indicator: string, timePeriod?: number, startDate?: string, endDate?: string): Promise<TechnicalIndicatorResult[]> =>
      limiter.schedule(async () => {
        const params: Record<string, string> = {
          symbol,
          interval: '1day',
          time_period: String(timePeriod ?? 20),
          apikey: apiKey,
        }
        if (startDate) params.start_date = startDate
        if (endDate) params.end_date = endDate
        const raw = await ky
          .get(`${baseUrl}/${indicator}`, { searchParams: params })
          .json()
        const data = TwelveDataTechnicalIndicatorSchema.parse(raw)
        const key = indicator.toLowerCase()
        return data.values
          .map(entry => ({
            date: entry.datetime,
            value: parseFloat(String(entry[key] ?? '0')),
            source: 'twelvedata',
          }))
          .sort((a, b) => a.date.localeCompare(b.date))
      }),

    fetchInstitutionalHolders: (symbol: string): Promise<InstitutionalHolder[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/institutional_holders`, { searchParams: { symbol, apikey: apiKey } })
          .json()
        const data = TwelveDataInstitutionalHoldersSchema.parse(raw)
        return data.institutional_holders.map(h => ({
          holder: h.entity_name,
          shares: h.shares,
          dateReported: h.date_reported,
          change: h.change,
          value: h.value,
          source: 'twelvedata',
        }))
      }),
  }
}
