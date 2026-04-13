import ky from 'ky'
import Bottleneck from 'bottleneck'
import { z } from 'zod'
import type { Provider, QuoteResult, NewsItem, OHLCVBar, FundamentalsResult, FinancialStatement, InsiderTransaction, StatementFrequency, AnalystRating, PriceTarget, EpsEstimate, EarningsResult, EarningsEvent, DividendRecord, SplitRecord, ForexQuote, ETFProfile, ETFHolding, TechnicalIndicatorResult, InstitutionalHolder, SECFiling, ESGScore } from './base.js'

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

const FinnhubRecommendationSchema = z.array(z.object({
  period: z.string(), buy: z.number(), hold: z.number(), sell: z.number(),
  strongBuy: z.number(), strongSell: z.number(),
}))

const FinnhubPriceTargetSchema = z.object({
  targetHigh: z.number(), targetLow: z.number(),
  targetMean: z.number(), targetMedian: z.number(),
})

const FinnhubEpsEstimateSchema = z.object({
  data: z.array(z.object({
    period: z.string(), epsAvg: z.number().nullable(),
    epsHigh: z.number().nullable(), epsLow: z.number().nullable(),
    numberAnalysts: z.number(),
  })).default([]),
})

const FinnhubEarningsSchema = z.array(z.object({
  period: z.string(), actual: z.number().nullable(), estimate: z.number().nullable(),
  surprise: z.number().nullable(), surprisePercent: z.number().nullable(),
}))

const FinnhubEarningsCalendarSchema = z.object({
  earningsCalendar: z.array(z.object({
    symbol: z.string(), date: z.string(),
    epsEstimate: z.number().nullable().default(null),
    revenueEstimate: z.number().nullable().default(null),
  })).default([]),
})

const FinnhubDividendSchema = z.array(z.object({
  date: z.string(), amount: z.number(),
  payDate: z.string().default(''), declarationDate: z.string().default(''),
}))

const FinnhubSplitSchema = z.array(z.object({
  date: z.string(), fromFactor: z.number(), toFactor: z.number(),
}))

const FinnhubForexRatesSchema = z.object({
  quote: z.record(z.string(), z.number()),
})

const FinnhubETFProfileSchema = z.record(z.string(), z.any())

const FinnhubETFHoldingsSchema = z.object({
  holdings: z.array(z.object({
    symbol: z.string(), name: z.string().default(''),
    percent: z.number(), share: z.number().default(0),
  })).default([]),
})

const FinnhubIndicatorSchema = z.object({
  t: z.array(z.number()).default([]),
}).passthrough()

const FinnhubInstitutionalSchema = z.object({
  data: z.array(z.object({
    name: z.string(),
    share: z.number(),
    change: z.number().default(0),
    filingDate: z.string(),
    value: z.number().default(0),
  })).default([]),
})

const FinnhubFilingsSchema = z.array(z.object({
  form: z.string(),
  filedDate: z.string(),
  acceptedDate: z.string().optional(),
  reportUrl: z.string(),
}))

const FinnhubESGSchema = z.object({
  symbol: z.string().optional(),
  totalESGScore: z.number().optional(),
  environmentScore: z.number().optional(),
  socialScore: z.number().optional(),
  governanceScore: z.number().optional(),
  data: z.array(z.object({
    totalESGScore: z.number().optional(),
    environmentScore: z.number().optional(),
    socialScore: z.number().optional(),
    governanceScore: z.number().optional(),
    date: z.string().optional(),
  })).optional(),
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

  const splitPair = (pair: string) => { const [from, to] = pair.split('/'); return { from: from!, to: to! } }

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

    fetchGlobalNews: (currDate: string, lookbackDays = 7, limit = 10): Promise<NewsItem[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/news`, { searchParams: { category: 'general', token: apiKey } })
          .json()
        const items = FinnhubNewsSchema.parse(raw)
        // Client-side date filtering (Finnhub /news endpoint doesn't support date params)
        const cutoff = new Date(currDate)
        cutoff.setDate(cutoff.getDate() - lookbackDays)
        const cutoffTs = cutoff.getTime()
        return items
          .filter(item => item.datetime * 1000 >= cutoffTs)
          .slice(0, limit)
          .map(item => ({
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

    fetchAnalystRatings: (symbol: string): Promise<AnalystRating[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/stock/recommendation`, { searchParams: { symbol, token: apiKey } })
          .json()
        const data = FinnhubRecommendationSchema.parse(raw)
        return data.map(r => ({
          period: r.period,
          buy: r.buy,
          hold: r.hold,
          sell: r.sell,
          strongBuy: r.strongBuy,
          strongSell: r.strongSell,
          source: 'finnhub',
        }))
      }),

    fetchPriceTarget: (symbol: string): Promise<PriceTarget> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/stock/price-target`, { searchParams: { symbol, token: apiKey } })
          .json()
        const data = FinnhubPriceTargetSchema.parse(raw)
        return {
          symbol,
          targetHigh: data.targetHigh,
          targetLow: data.targetLow,
          targetMean: data.targetMean,
          targetMedian: data.targetMedian,
          source: 'finnhub',
        }
      }),

    fetchEpsEstimates: (symbol: string): Promise<EpsEstimate[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/stock/eps-estimate`, { searchParams: { symbol, freq: 'quarterly', token: apiKey } })
          .json()
        const data = FinnhubEpsEstimateSchema.parse(raw)
        return data.data.map(e => ({
          period: e.period,
          epsAvg: e.epsAvg ?? 0,
          epsHigh: e.epsHigh ?? 0,
          epsLow: e.epsLow ?? 0,
          numberAnalysts: e.numberAnalysts,
          source: 'finnhub',
        }))
      }),

    fetchEarnings: (symbol: string): Promise<EarningsResult[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/stock/earnings`, { searchParams: { symbol, token: apiKey } })
          .json()
        const data = FinnhubEarningsSchema.parse(raw)
        return data.map(e => ({
          date: e.period,
          epsActual: e.actual,
          epsEstimate: e.estimate,
          surprise: e.surprise,
          surprisePercent: e.surprisePercent,
          source: 'finnhub',
        }))
      }),

    fetchEarningsCalendar: (from?: string, to?: string, _symbol?: string): Promise<EarningsEvent[]> =>
      limiter.schedule(async () => {
        const params: Record<string, string> = { token: apiKey }
        if (from) params.from = from
        if (to) params.to = to
        const raw = await ky
          .get(`${baseUrl}/calendar/earnings`, { searchParams: params })
          .json()
        const data = FinnhubEarningsCalendarSchema.parse(raw)
        return data.earningsCalendar.map(e => ({
          symbol: e.symbol,
          date: e.date,
          epsEstimate: e.epsEstimate,
          revenueEstimate: e.revenueEstimate,
          source: 'finnhub',
        }))
      }),

    fetchDividends: (symbol: string, from?: string, to?: string): Promise<DividendRecord[]> =>
      limiter.schedule(async () => {
        const fromDate = from ?? '2000-01-01'
        const toDate = to ?? new Date().toISOString().slice(0, 10)
        const raw = await ky
          .get(`${baseUrl}/stock/dividend`, {
            searchParams: { symbol, from: fromDate, to: toDate, token: apiKey },
          })
          .json()
        const data = FinnhubDividendSchema.parse(raw)
        return data.map(d => ({
          exDate: d.date,
          amount: d.amount,
          paymentDate: d.payDate,
          declarationDate: d.declarationDate,
          source: 'finnhub',
        }))
      }),

    fetchSplits: (symbol: string, from?: string, to?: string): Promise<SplitRecord[]> =>
      limiter.schedule(async () => {
        const fromDate = from ?? '2000-01-01'
        const toDate = to ?? new Date().toISOString().slice(0, 10)
        const raw = await ky
          .get(`${baseUrl}/stock/split`, {
            searchParams: { symbol, from: fromDate, to: toDate, token: apiKey },
          })
          .json()
        const data = FinnhubSplitSchema.parse(raw)
        return data.map(s => ({
          date: s.date,
          fromFactor: s.fromFactor,
          toFactor: s.toFactor,
          source: 'finnhub',
        }))
      }),

    fetchForexQuote: (pair: string): Promise<ForexQuote> =>
      limiter.schedule(async () => {
        const { from, to } = splitPair(pair)
        const raw = await ky
          .get(`${baseUrl}/forex/rates`, { searchParams: { base: from, token: apiKey } })
          .json()
        const data = FinnhubForexRatesSchema.parse(raw)
        return {
          pair,
          rate: data.quote[to] ?? 0,
          timestamp: new Date().toISOString(),
          source: 'finnhub',
        }
      }),

    fetchForexOHLCV: (pair: string, startDate: string, endDate: string): Promise<OHLCVBar[]> =>
      limiter.schedule(async () => {
        const { from, to } = splitPair(pair)
        const unixStart = Math.floor(new Date(startDate).getTime() / 1000)
        const unixEnd = Math.floor(new Date(endDate).getTime() / 1000) + 86400
        const raw = await ky
          .get(`${baseUrl}/forex/candle`, {
            searchParams: { symbol: `OANDA:${from}_${to}`, resolution: 'D', from: unixStart, to: unixEnd, token: apiKey },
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

    fetchCryptoOHLCV: (pair: string, startDate: string, endDate: string): Promise<OHLCVBar[]> =>
      limiter.schedule(async () => {
        const { from, to } = splitPair(pair)
        const unixStart = Math.floor(new Date(startDate).getTime() / 1000)
        const unixEnd = Math.floor(new Date(endDate).getTime() / 1000) + 86400
        const raw = await ky
          .get(`${baseUrl}/crypto/candle`, {
            searchParams: { symbol: `BINANCE:${from}-${to}`, resolution: 'D', from: unixStart, to: unixEnd, token: apiKey },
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

    fetchETFProfile: (symbol: string): Promise<ETFProfile> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/etf/profile`, { searchParams: { symbol, token: apiKey } })
          .json()
        const data = FinnhubETFProfileSchema.parse(raw)
        return {
          symbol: (data.symbol as string | undefined) ?? symbol,
          name: (data.name as string | undefined) ?? '',
          expenseRatio: data.expenseRatio as number | undefined,
          aum: data.aum as number | undefined,
          holdingsCount: data.holdingsCount as number | undefined,
          ...data,
          source: 'finnhub',
        }
      }),

    fetchETFHoldings: (symbol: string): Promise<ETFHolding[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/etf/holdings`, { searchParams: { symbol, token: apiKey } })
          .json()
        const data = FinnhubETFHoldingsSchema.parse(raw)
        return data.holdings.map(h => ({
          symbol: h.symbol,
          name: h.name,
          weight: h.percent,
          shares: h.share,
          source: 'finnhub',
        }))
      }),

    fetchTechnicalIndicator: (symbol: string, indicator: string, timePeriod = 20, startDate?: string, endDate?: string): Promise<TechnicalIndicatorResult[]> =>
      limiter.schedule(async () => {
        const now = Math.floor(Date.now() / 1000)
        const from = startDate ? Math.floor(new Date(startDate).getTime() / 1000) : now - 365 * 86400
        const to = endDate ? Math.floor(new Date(endDate).getTime() / 1000) + 86400 : now
        const raw = await ky
          .get(`${baseUrl}/indicator`, {
            searchParams: {
              symbol,
              resolution: 'D',
              from,
              to,
              indicator,
              indicatorFields: JSON.stringify({ timeperiod: timePeriod }),
              token: apiKey,
            },
          })
          .json()
        const data = FinnhubIndicatorSchema.parse(raw)
        const key = indicator.toLowerCase()
        const values = (data as Record<string, unknown>)[key] as number[] | undefined
        if (!values) return []
        const results: TechnicalIndicatorResult[] = []
        for (let i = 0; i < data.t.length; i++) {
          if (values[i] != null) {
            results.push({
              date: new Date(data.t[i] * 1000).toISOString().slice(0, 10),
              value: values[i],
              source: 'finnhub',
            })
          }
        }
        return results
      }),

    fetchInstitutionalHolders: (symbol: string): Promise<InstitutionalHolder[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/institutional-ownership`, { searchParams: { symbol, token: apiKey } })
          .json()
        const data = FinnhubInstitutionalSchema.parse(raw)
        return data.data.map(h => ({
          holder: h.name,
          shares: h.share,
          dateReported: h.filingDate,
          change: h.change,
          value: h.value,
          source: 'finnhub',
        }))
      }),

    fetchSECFilings: (symbol: string, form?: string, limit = 20): Promise<SECFiling[]> =>
      limiter.schedule(async () => {
        const params: Record<string, string> = { symbol, token: apiKey }
        if (form) params.form = form
        const raw = await ky
          .get(`${baseUrl}/stock/filings`, { searchParams: params })
          .json()
        const data = FinnhubFilingsSchema.parse(raw)
        return data.slice(0, limit).map(f => ({
          form: f.form,
          filedDate: f.filedDate,
          acceptedDate: f.acceptedDate,
          url: f.reportUrl,
          source: 'finnhub',
        }))
      }),

    fetchESGScores: (symbol: string): Promise<ESGScore> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/stock/esg`, { searchParams: { symbol, token: apiKey } })
          .json()
        const data = FinnhubESGSchema.parse(raw)
        // Use top-level scores if available, otherwise fall back to the most recent entry in data[]
        const recent = data.data?.[0]
        return {
          symbol,
          totalScore: data.totalESGScore ?? recent?.totalESGScore ?? 0,
          environmentScore: data.environmentScore ?? recent?.environmentScore,
          socialScore: data.socialScore ?? recent?.socialScore,
          governanceScore: data.governanceScore ?? recent?.governanceScore,
          date: recent?.date,
          source: 'finnhub',
        }
      }),
  }
}
