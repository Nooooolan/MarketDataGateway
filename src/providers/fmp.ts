import ky from 'ky'
import Bottleneck from 'bottleneck'
import { z } from 'zod'
import type { Provider, QuoteResult, NewsItem, OHLCVBar, FundamentalsResult, FinancialStatement, InsiderTransaction, StatementFrequency, AnalystRating, PriceTarget, EpsEstimate, EarningsResult, EarningsEvent, DividendRecord, SplitRecord, ForexQuote, CryptoQuote, CommodityQuote, ETFProfile, ETFHolding, TechnicalIndicatorResult, InstitutionalHolder, SECFiling, MarketMover, MarketMoversResult, ESGScore } from './base.js'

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

const FmpGradeSchema = z.array(z.object({
  date: z.string(), gradingCompany: z.string(),
  newGrade: z.string(), previousGrade: z.string().default(''),
}))
const FmpPriceTargetSchema = z.array(z.object({
  targetHigh: z.number(), targetLow: z.number(),
  targetMedian: z.number(), targetConsensus: z.number(),
}))
const FmpEpsEstimateSchema = z.array(z.object({
  date: z.string(), estimatedEpsAvg: z.number().nullable(),
  estimatedEpsHigh: z.number().nullable(), estimatedEpsLow: z.number().nullable(),
  numberAnalystsEstimatedEps: z.number(),
}))
const FmpEarningsSurpriseSchema = z.array(z.object({
  date: z.string(), actualEarningResult: z.number().nullable(),
  estimatedEarning: z.number().nullable(),
}))
const FmpEarningsCalendarSchema = z.array(z.object({
  symbol: z.string(), date: z.string(),
  eps: z.number().nullable().default(null),
  revenue: z.number().nullable().default(null),
}))
const FmpDividendHistSchema = z.object({
  historical: z.array(z.object({
    date: z.string(), dividend: z.number(),
    paymentDate: z.string().default(''), declarationDate: z.string().default(''),
  })).default([]),
})
const FmpSplitHistSchema = z.object({
  historical: z.array(z.object({
    date: z.string(), numerator: z.number(), denominator: z.number(),
  })).default([]),
})

const FmpETFHolderSchema = z.array(z.object({
  asset: z.string(), name: z.string().default(''),
  weightPercentage: z.number().default(0), sharesNumber: z.number().default(0),
}))

const FmpTechnicalIndicatorSchema = z.array(z.object({
  date: z.string(),
}).passthrough())

const FmpInstitutionalHolderSchema = z.array(z.object({
  holder: z.string(),
  shares: z.number(),
  dateReported: z.string(),
  change: z.number().optional(),
  value: z.number().optional(),
}))

const FmpSECFilingSchema = z.array(z.object({
  type: z.string(),
  fillingDate: z.string(),
  acceptedDate: z.string().optional(),
  link: z.string(),
}))

const FmpMarketMoverSchema = z.array(z.object({
  symbol: z.string(),
  name: z.string().optional(),
  price: z.number(),
  change: z.number(),
  changesPercentage: z.number(),
  volume: z.number().optional(),
}))

const FmpESGSchema = z.array(z.object({
  symbol: z.string(),
  date: z.string().optional(),
  environmentScore: z.number().optional(),
  socialScore: z.number().optional(),
  governanceScore: z.number().optional(),
  ESGScore: z.number().optional(),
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

  const pairToSymbol = (pair: string) => pair.replace('/', '')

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

    fetchAnalystRatings: (symbol: string): Promise<AnalystRating[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/grade/${symbol}`, { searchParams: { apikey: apiKey } })
          .json()
        const grades = FmpGradeSchema.parse(raw)
        const monthMap = new Map<string, { buy: number; hold: number; sell: number; strongBuy: number; strongSell: number }>()
        for (const g of grades) {
          const period = g.date.slice(0, 7)
          if (!monthMap.has(period)) monthMap.set(period, { buy: 0, hold: 0, sell: 0, strongBuy: 0, strongSell: 0 })
          const counts = monthMap.get(period)!
          const grade = g.newGrade
          if (/Strong Buy/i.test(grade)) counts.strongBuy++
          else if (/Strong Sell/i.test(grade)) counts.strongSell++
          else if (/Buy|Outperform/i.test(grade)) counts.buy++
          else if (/Sell|Underperform|Underweight/i.test(grade)) counts.sell++
          else if (/Hold|Neutral|Equal/i.test(grade)) counts.hold++
          else counts.hold++
        }
        return Array.from(monthMap.entries()).map(([period, counts]) => ({
          period,
          ...counts,
          source: 'fmp',
        }))
      }),

    fetchPriceTarget: (symbol: string): Promise<PriceTarget> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/price-target-consensus/${symbol}`, { searchParams: { apikey: apiKey } })
          .json()
        const items = FmpPriceTargetSchema.parse(raw)
        const item = items[0]
        if (!item) throw new Error(`FMP returned no price target data for symbol: ${symbol}`)
        return {
          symbol,
          targetHigh: item.targetHigh,
          targetLow: item.targetLow,
          targetMean: item.targetConsensus,
          targetMedian: item.targetMedian,
          source: 'fmp',
        }
      }),

    fetchEpsEstimates: (symbol: string): Promise<EpsEstimate[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/analyst-estimates/${symbol}`, { searchParams: { apikey: apiKey } })
          .json()
        const items = FmpEpsEstimateSchema.parse(raw)
        return items.map(item => ({
          period: item.date,
          epsAvg: item.estimatedEpsAvg ?? 0,
          epsHigh: item.estimatedEpsHigh ?? 0,
          epsLow: item.estimatedEpsLow ?? 0,
          numberAnalysts: item.numberAnalystsEstimatedEps,
          source: 'fmp',
        }))
      }),

    fetchEarnings: (symbol: string): Promise<EarningsResult[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/earnings-surprises/${symbol}`, { searchParams: { apikey: apiKey } })
          .json()
        const items = FmpEarningsSurpriseSchema.parse(raw)
        return items.map(item => {
          const actual = item.actualEarningResult
          const estimated = item.estimatedEarning
          const surprise = actual != null && estimated != null ? actual - estimated : null
          const surprisePercent = surprise != null && estimated != null && estimated !== 0
            ? (surprise / Math.abs(estimated)) * 100
            : null
          return {
            date: item.date,
            epsActual: actual,
            epsEstimate: estimated,
            surprise,
            surprisePercent,
            source: 'fmp',
          }
        })
      }),

    fetchEarningsCalendar: (from?: string, to?: string, _symbol?: string): Promise<EarningsEvent[]> =>
      limiter.schedule(async () => {
        const params: Record<string, string> = { apikey: apiKey }
        if (from) params.from = from
        if (to) params.to = to
        const raw = await ky
          .get(`${baseUrl}/earning_calendar`, { searchParams: params })
          .json()
        const items = FmpEarningsCalendarSchema.parse(raw)
        return items.map(item => ({
          symbol: item.symbol,
          date: item.date,
          epsEstimate: item.eps,
          revenueEstimate: item.revenue,
          source: 'fmp',
        }))
      }),

    fetchDividends: (symbol: string, from?: string, to?: string): Promise<DividendRecord[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/historical-price-full/stock_dividend/${symbol}`, { searchParams: { apikey: apiKey } })
          .json()
        const parsed = FmpDividendHistSchema.parse(raw)
        let records = parsed.historical
        if (from) records = records.filter(r => r.date >= from)
        if (to) records = records.filter(r => r.date <= to)
        return records.map(r => ({
          exDate: r.date,
          amount: r.dividend,
          paymentDate: r.paymentDate || undefined,
          declarationDate: r.declarationDate || undefined,
          source: 'fmp',
        }))
      }),

    fetchSplits: (symbol: string, from?: string, to?: string): Promise<SplitRecord[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/historical-price-full/stock_split/${symbol}`, { searchParams: { apikey: apiKey } })
          .json()
        const parsed = FmpSplitHistSchema.parse(raw)
        let records = parsed.historical
        if (from) records = records.filter(r => r.date >= from)
        if (to) records = records.filter(r => r.date <= to)
        return records.map(r => ({
          date: r.date,
          fromFactor: r.denominator,
          toFactor: r.numerator,
          source: 'fmp',
        }))
      }),

    fetchForexQuote: (pair: string): Promise<ForexQuote> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/quote/${pairToSymbol(pair)}`, { searchParams: { apikey: apiKey } })
          .json()
        const items = FmpQuoteSchema.parse(raw)
        const item = items[0]
        if (!item) throw new Error(`FMP returned no data for pair: ${pair}`)
        return {
          pair,
          rate: item.price,
          timestamp: new Date(item.timestamp * 1000).toISOString(),
          source: 'fmp',
        }
      }),

    fetchForexOHLCV: (pair: string, startDate: string, endDate: string): Promise<OHLCVBar[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/historical-price-full/${pairToSymbol(pair)}`, {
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

    fetchCryptoQuote: (pair: string): Promise<CryptoQuote> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/quote/${pairToSymbol(pair)}`, { searchParams: { apikey: apiKey } })
          .json()
        const items = FmpQuoteSchema.parse(raw)
        const item = items[0]
        if (!item) throw new Error(`FMP returned no data for pair: ${pair}`)
        return {
          pair,
          price: item.price,
          timestamp: new Date(item.timestamp * 1000).toISOString(),
          source: 'fmp',
        }
      }),

    fetchCryptoOHLCV: (pair: string, startDate: string, endDate: string): Promise<OHLCVBar[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/historical-price-full/${pairToSymbol(pair)}`, {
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

    fetchCommodityQuote: (symbol: string): Promise<CommodityQuote> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/quote/${symbol}`, { searchParams: { apikey: apiKey } })
          .json()
        const items = FmpQuoteSchema.parse(raw)
        const item = items[0]
        if (!item) throw new Error(`FMP returned no data for symbol: ${symbol}`)
        return {
          symbol,
          price: item.price,
          change: item.change,
          changePercent: item.changesPercentage,
          timestamp: new Date(item.timestamp * 1000).toISOString(),
          source: 'fmp',
        }
      }),

    fetchCommodityOHLCV: (symbol: string, startDate: string, endDate: string): Promise<OHLCVBar[]> =>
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

    fetchETFProfile: (symbol: string): Promise<ETFProfile> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/profile/${symbol}`, { searchParams: { apikey: apiKey } })
          .json()
        const profile = FmpProfileSchema.parse(raw)
        const profileData = profile[0] ?? {}
        return {
          ...profileData,
          symbol: (profileData.symbol as string) ?? symbol,
          name: (profileData.companyName as string) ?? '',
          source: 'fmp',
        }
      }),

    fetchETFHoldings: (symbol: string): Promise<ETFHolding[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/etf-holder/${symbol}`, { searchParams: { apikey: apiKey } })
          .json()
        const holdings = FmpETFHolderSchema.parse(raw)
        return holdings.map(h => ({
          symbol: h.asset,
          name: h.name,
          weight: h.weightPercentage,
          shares: h.sharesNumber,
          source: 'fmp',
        }))
      }),

    fetchTechnicalIndicator: (symbol: string, indicator: string, timePeriod = 20, startDate?: string, endDate?: string): Promise<TechnicalIndicatorResult[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/technical_indicator/daily/${symbol}`, {
            searchParams: { period: timePeriod, type: indicator, apikey: apiKey },
          })
          .json()
        const items = FmpTechnicalIndicatorSchema.parse(raw)
        const results: TechnicalIndicatorResult[] = []
        for (const item of items) {
          const rec = item as Record<string, unknown>
          const val = rec[indicator]
          if (val == null || typeof val !== 'number') continue
          const entry: TechnicalIndicatorResult = { date: item.date, value: val, source: 'fmp' }
          if (startDate && entry.date < startDate) continue
          if (endDate && entry.date > endDate) continue
          results.push(entry)
        }
        return results.sort((a, b) => a.date.localeCompare(b.date))
      }),

    fetchInstitutionalHolders: (symbol: string): Promise<InstitutionalHolder[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/institutional-holder/${symbol}`, { searchParams: { apikey: apiKey } })
          .json()
        const items = FmpInstitutionalHolderSchema.parse(raw)
        return items.map(item => ({
          holder: item.holder,
          shares: item.shares,
          dateReported: item.dateReported,
          change: item.change,
          value: item.value,
          source: 'fmp',
        }))
      }),

    fetchSECFilings: (symbol: string, form?: string, limit = 20): Promise<SECFiling[]> =>
      limiter.schedule(async () => {
        const params: Record<string, string | number> = { limit, apikey: apiKey }
        if (form) params.type = form
        const raw = await ky
          .get(`${baseUrl}/sec_filings/${symbol}`, { searchParams: params })
          .json()
        const items = FmpSECFilingSchema.parse(raw)
        return items.map(item => ({
          form: item.type,
          filedDate: item.fillingDate,
          acceptedDate: item.acceptedDate,
          url: item.link,
          source: 'fmp',
        }))
      }),

    fetchMarketMovers: (): Promise<MarketMoversResult> =>
      limiter.schedule(async () => {
        const [gainersRaw, losersRaw, activesRaw] = await Promise.all([
          ky.get(`${baseUrl}/stock_market/gainers`, { searchParams: { apikey: apiKey } }).json(),
          ky.get(`${baseUrl}/stock_market/losers`, { searchParams: { apikey: apiKey } }).json(),
          ky.get(`${baseUrl}/stock_market/actives`, { searchParams: { apikey: apiKey } }).json(),
        ])
        const mapMover = (item: z.infer<typeof FmpMarketMoverSchema>[number]): MarketMover => ({
          symbol: item.symbol,
          name: item.name,
          price: item.price,
          change: item.change,
          changePercent: item.changesPercentage,
          volume: item.volume,
          source: 'fmp',
        })
        const gainers = FmpMarketMoverSchema.parse(gainersRaw).map(mapMover)
        const losers = FmpMarketMoverSchema.parse(losersRaw).map(mapMover)
        const mostActive = FmpMarketMoverSchema.parse(activesRaw).map(mapMover)
        return { gainers, losers, mostActive, source: 'fmp' }
      }),

    fetchESGScores: (symbol: string): Promise<ESGScore> =>
      limiter.schedule(async () => {
        // FMP ESG endpoint is on v4; derive the v4 base URL from the v3 baseUrl
        const v4BaseUrl = baseUrl.replace('/v3', '/v4')
        const raw = await ky
          .get(`${v4BaseUrl}/esg-environmental-social-governance-data`, {
            searchParams: { symbol, apikey: apiKey },
          })
          .json()
        const items = FmpESGSchema.parse(raw)
        const item = items[0]
        if (!item) throw new Error(`FMP returned no ESG data for symbol: ${symbol}`)
        return {
          symbol: item.symbol,
          totalScore: item.ESGScore ?? 0,
          environmentScore: item.environmentScore,
          socialScore: item.socialScore,
          governanceScore: item.governanceScore,
          date: item.date,
          source: 'fmp',
        }
      }),
  }
}
