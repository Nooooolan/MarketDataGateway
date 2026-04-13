import ky from 'ky'
import Bottleneck from 'bottleneck'
import { z } from 'zod'
import type { Provider, QuoteResult, OHLCVBar, FundamentalsResult, FinancialStatement, InsiderTransaction, NewsItem, StatementFrequency, EpsEstimate, EarningsResult, EarningsEvent, DividendRecord, SplitRecord, ForexQuote, CryptoQuote, CommodityQuote, ETFProfile, TechnicalIndicatorResult, MarketMoversResult, OptionsContract } from './base.js'

const GlobalQuoteSchema = z.object({
  'Global Quote': z.object({
    '01. symbol': z.string(),
    '05. price': z.string(),
    '09. change': z.string(),
    '10. change percent': z.string(),
    '07. latest trading day': z.string(),
  }),
})

const TimeSeriesBarSchema = z.object({
  '1. open': z.string(),
  '2. high': z.string(),
  '3. low': z.string(),
  '4. close': z.string(),
  '5. adjusted close': z.string(),
  '6. volume': z.string(),
})

const TimeSeriesDailySchema = z.object({
  'Time Series (Daily)': z.record(z.string(), TimeSeriesBarSchema),
})

const OverviewSchema = z.record(z.string(), z.any())

const FinancialReportSchema = z.object({
  fiscalDateEnding: z.string(),
}).catchall(z.string())

const BalanceSheetResponseSchema = z.object({
  symbol: z.string(),
  quarterlyReports: z.array(FinancialReportSchema).default([]),
  annualReports: z.array(FinancialReportSchema).default([]),
})

const NewsFeedItemSchema = z.object({
  title: z.string(),
  url: z.string(),
  time_published: z.string(),
  summary: z.string().optional(),
  source: z.string().optional(),
})

const NewsSentimentResponseSchema = z.object({
  feed: z.array(NewsFeedItemSchema).default([]),
})

const AVEarningsEstimatesSchema = z.object({
  quarterlyEstimates: z.array(z.object({
    fiscalDateEnding: z.string(),
    numberOfAnalysts: z.string(),
    estimatedEPS: z.string().optional(),
    estimatedEPSHigh: z.string().optional(),
    estimatedEPSLow: z.string().optional(),
  })).default([]),
})

const AVEarningsSchema = z.object({
  quarterlyEarnings: z.array(z.object({
    fiscalDateEnding: z.string(),
    reportedEPS: z.string().optional(),
    estimatedEPS: z.string().optional(),
    surprise: z.string().optional(),
    surprisePercentage: z.string().optional(),
  })).default([]),
})

const AVEarningsCalendarSchema = z.object({
  data: z.array(z.object({
    symbol: z.string(),
    reportDate: z.string(),
    estimate: z.string().nullable().default(null),
  })).default([]),
})

const AVDividendsSchema = z.object({
  data: z.array(z.object({
    ex_dividend_date: z.string(),
    amount: z.string(),
    payment_date: z.string().default(''),
    declaration_date: z.string().default(''),
  })).default([]),
})

const AVSplitsSchema = z.object({
  data: z.array(z.object({
    effective_date: z.string(),
    split_factor: z.string(),
  })).default([]),
})

const AVExchangeRateSchema = z.object({
  'Realtime Currency Exchange Rate': z.object({
    '1. From_Currency Code': z.string(),
    '3. To_Currency Code': z.string(),
    '5. Exchange Rate': z.string(),
    '8. Bid Price': z.string().optional(),
    '9. Ask Price': z.string().optional(),
    '6. Last Refreshed': z.string(),
  }),
})

const AVFxDailySchema = z.object({
  'Time Series FX (Daily)': z.record(z.string(), z.object({
    '1. open': z.string(), '2. high': z.string(), '3. low': z.string(), '4. close': z.string(),
  })).default({}),
})

const AVCryptoDailySchema = z.object({
  'Time Series (Digital Currency Daily)': z.record(z.string(), z.record(z.string(), z.string())).default({}),
})

const AVCommoditySchema = z.object({
  data: z.array(z.object({ date: z.string(), value: z.string() })).default([]),
})

const AVETFProfileSchema = z.record(z.string(), z.any())

const AVTechnicalIndicatorResponseSchema = z.record(z.string(), z.any())

const AVMarketMoverItemSchema = z.object({
  ticker: z.string(),
  price: z.string(),
  change_amount: z.string(),
  change_percentage: z.string(),
  volume: z.string(),
})

const AVMarketMoversResponseSchema = z.object({
  top_gainers: z.array(AVMarketMoverItemSchema).default([]),
  top_losers: z.array(AVMarketMoverItemSchema).default([]),
  most_actively_traded: z.array(AVMarketMoverItemSchema).default([]),
})

const AVOptionsContractSchema = z.object({
  contractID: z.string(),
  symbol: z.string(),
  type: z.string(),
  strike: z.string(),
  expiration: z.string(),
  last: z.string(),
  bid: z.string().optional(),
  ask: z.string().optional(),
  volume: z.string().optional(),
  open_interest: z.string().optional(),
  implied_volatility: z.string().optional(),
})

const AVOptionsChainResponseSchema = z.object({
  data: z.array(AVOptionsContractSchema).default([]),
})

export function createAlphaVantageProvider(
  apiKey: string,
  baseUrl: string,
  options?: { rateLimitMinTime?: number },
): Provider {
  const limiter = new Bottleneck({
    minTime: options?.rateLimitMinTime ?? 12000, // 5 req/min
    maxConcurrent: 1,
  })

  const splitPair = (pair: string) => { const [from, to] = pair.split('/'); return { from: from!, to: to! } }

  return {
    name: 'alphavantage',

    fetchQuote: (symbol: string): Promise<QuoteResult> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/query`, {
            searchParams: { function: 'GLOBAL_QUOTE', symbol, apikey: apiKey },
          })
          .json()
        const data = GlobalQuoteSchema.parse(raw)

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

    fetchOHLCV: (symbol: string, startDate: string, endDate: string): Promise<OHLCVBar[]> =>
      limiter.schedule(async () => {
        const start = new Date(startDate)
        const daysDiff = (Date.now() - start.getTime()) / (1000 * 60 * 60 * 24)
        // AV compact mode covers last 100 data points (~5 months of trading days)
        const outputsize = daysDiff <= 100 ? 'compact' : 'full'

        const raw = await ky
          .get(`${baseUrl}/query`, {
            searchParams: {
              function: 'TIME_SERIES_DAILY_ADJUSTED',
              symbol,
              outputsize,
              apikey: apiKey,
            },
          })
          .json()

        const parsed = TimeSeriesDailySchema.parse(raw)

        return Object.entries(parsed['Time Series (Daily)'])
          .filter(([date]) => date >= startDate && date <= endDate)
          .map(([date, bar]) => {
            const rawClose = parseFloat(bar['4. close'])
            const adjClose = parseFloat(bar['5. adjusted close'])
            const adjFactor = rawClose === 0 ? 1 : adjClose / rawClose
            return {
              date,
              open: parseFloat(bar['1. open']) * adjFactor,
              high: parseFloat(bar['2. high']) * adjFactor,
              low: parseFloat(bar['3. low']) * adjFactor,
              close: adjClose,
              volume: parseFloat(bar['6. volume']),
              source: 'alphavantage',
            }
          })
          .sort((a, b) => a.date.localeCompare(b.date))
      }),

    fetchFundamentals: (symbol: string, _currDate?: string): Promise<FundamentalsResult> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/query`, {
            searchParams: { function: 'OVERVIEW', symbol, apikey: apiKey },
          })
          .json()
        const data = OverviewSchema.parse(raw)
        return { symbol, ...data, source: 'alphavantage' } as FundamentalsResult
      }),

    fetchBalanceSheet: (symbol: string, freq: StatementFrequency = 'quarterly', currDate?: string): Promise<FinancialStatement> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/query`, {
            searchParams: { function: 'BALANCE_SHEET', symbol, apikey: apiKey },
          })
          .json()
        const data = BalanceSheetResponseSchema.parse(raw)
        const reports = freq === 'quarterly' ? data.quarterlyReports : data.annualReports
        const filtered = currDate ? reports.filter(r => r.fiscalDateEnding <= currDate) : reports
        return { symbol, freq, reports: filtered, source: 'alphavantage' }
      }),

    fetchCashFlow: (symbol: string, freq: StatementFrequency = 'quarterly', currDate?: string): Promise<FinancialStatement> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/query`, {
            searchParams: { function: 'CASH_FLOW', symbol, apikey: apiKey },
          })
          .json()
        const data = BalanceSheetResponseSchema.parse(raw)
        const reports = freq === 'quarterly' ? data.quarterlyReports : data.annualReports
        const filtered = currDate ? reports.filter(r => r.fiscalDateEnding <= currDate) : reports
        return { symbol, freq, reports: filtered, source: 'alphavantage' }
      }),

    fetchIncomeStatement: (symbol: string, freq: StatementFrequency = 'quarterly', currDate?: string): Promise<FinancialStatement> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/query`, {
            searchParams: { function: 'INCOME_STATEMENT', symbol, apikey: apiKey },
          })
          .json()
        const data = BalanceSheetResponseSchema.parse(raw)
        const reports = freq === 'quarterly' ? data.quarterlyReports : data.annualReports
        const filtered = currDate ? reports.filter(r => r.fiscalDateEnding <= currDate) : reports
        return { symbol, freq, reports: filtered, source: 'alphavantage' }
      }),

    fetchInsiderTransactions: (symbol: string): Promise<InsiderTransaction[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/query`, {
            searchParams: { function: 'INSIDER_TRANSACTIONS', symbol, apikey: apiKey },
          })
          .json()
        const InsiderSchema = z.object({
          data: z.array(z.object({
            transaction_date: z.string(),
            executive: z.string(),
            executive_title: z.string().optional().default(''),
            transaction_type: z.string(),
            shares: z.string(),
            value: z.string().optional().default('0'),
          })).default([]),
        })
        const data = InsiderSchema.parse(raw)
        return data.data.map(t => ({
          date: t.transaction_date,
          insider: t.executive,
          title: t.executive_title,
          transactionType: t.transaction_type,
          shares: parseFloat(t.shares) || 0,
          value: parseFloat(t.value) || 0,
          source: 'alphavantage',
        }))
      }),

    fetchNews: (symbol: string, startDate?: string, endDate?: string, limit = 10): Promise<NewsItem[]> =>
      limiter.schedule(async () => {
        const params: Record<string, string> = {
          function: 'NEWS_SENTIMENT',
          tickers: symbol,
          limit: String(Math.min(limit, 50)),
          apikey: apiKey,
        }
        if (startDate) params.time_from = startDate.replace(/-/g, '') + 'T0000'
        if (endDate) params.time_to = endDate.replace(/-/g, '') + 'T2359'

        const raw = await ky.get(`${baseUrl}/query`, { searchParams: params }).json()
        const data = NewsSentimentResponseSchema.parse(raw)
        return data.feed.slice(0, limit).map(item => ({
          title: item.title,
          url: item.url,
          publishedAt: new Date(
            item.time_published.replace(/(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})/, '$1-$2-$3T$4:$5:$6Z')
          ).toISOString(),
          summary: item.summary,
          source: 'alphavantage',
        }))
      }),

    fetchGlobalNews: (currDate: string, lookbackDays = 7, limit = 10): Promise<NewsItem[]> =>
      limiter.schedule(async () => {
        const endDt = new Date(currDate)
        const startDt = new Date(currDate)
        startDt.setDate(startDt.getDate() - lookbackDays)
        const timeTo = endDt.toISOString().replace(/[-:T]/g, '').slice(0, 8) + 'T2359'
        const timeFrom = startDt.toISOString().replace(/[-:T]/g, '').slice(0, 8) + 'T0000'

        const raw = await ky
          .get(`${baseUrl}/query`, {
            searchParams: {
              function: 'NEWS_SENTIMENT',
              topics: 'financial_markets,economy_macro,economy_monetary',
              time_from: timeFrom,
              time_to: timeTo,
              limit: String(Math.min(limit, 50)),
              apikey: apiKey,
            },
          })
          .json()
        const data = NewsSentimentResponseSchema.parse(raw)
        return data.feed.slice(0, limit).map(item => ({
          title: item.title,
          url: item.url,
          publishedAt: new Date(
            item.time_published.replace(/(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})/, '$1-$2-$3T$4:$5:$6Z')
          ).toISOString(),
          summary: item.summary,
          source: 'alphavantage',
        }))
      }),

    fetchEpsEstimates: (symbol: string): Promise<EpsEstimate[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/query`, {
            searchParams: { function: 'EARNINGS_ESTIMATES', symbol, apikey: apiKey },
          })
          .json()
        const data = AVEarningsEstimatesSchema.parse(raw)
        return data.quarterlyEstimates.map(e => ({
          period: e.fiscalDateEnding,
          epsAvg: parseFloat(e.estimatedEPS ?? '') || 0,
          epsHigh: parseFloat(e.estimatedEPSHigh ?? '') || 0,
          epsLow: parseFloat(e.estimatedEPSLow ?? '') || 0,
          numberAnalysts: parseFloat(e.numberOfAnalysts) || 0,
          source: 'alphavantage',
        }))
      }),

    fetchEarnings: (symbol: string): Promise<EarningsResult[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/query`, {
            searchParams: { function: 'EARNINGS', symbol, apikey: apiKey },
          })
          .json()
        const data = AVEarningsSchema.parse(raw)
        return data.quarterlyEarnings.map(e => ({
          date: e.fiscalDateEnding,
          epsActual: e.reportedEPS != null ? parseFloat(e.reportedEPS) || null : null,
          epsEstimate: e.estimatedEPS != null ? parseFloat(e.estimatedEPS) || null : null,
          surprise: e.surprise != null ? parseFloat(e.surprise) || null : null,
          surprisePercent: e.surprisePercentage != null ? parseFloat(e.surprisePercentage) || null : null,
          source: 'alphavantage',
        }))
      }),

    fetchEarningsCalendar: (from?: string, to?: string, symbol?: string): Promise<EarningsEvent[]> =>
      limiter.schedule(async () => {
        const params: Record<string, string> = {
          function: 'EARNINGS_CALENDAR',
          horizon: '3month',
          datatype: 'json',
          apikey: apiKey,
        }
        if (symbol) params.symbol = symbol
        const raw = await ky.get(`${baseUrl}/query`, { searchParams: params }).json()
        const data = AVEarningsCalendarSchema.parse(raw)
        return data.data
          .filter(e => {
            if (from && e.reportDate < from) return false
            if (to && e.reportDate > to) return false
            return true
          })
          .map(e => ({
            symbol: e.symbol,
            date: e.reportDate,
            epsEstimate: e.estimate != null ? parseFloat(e.estimate) || null : null,
            revenueEstimate: null,
            source: 'alphavantage',
          }))
      }),

    fetchDividends: (symbol: string, from?: string, to?: string): Promise<DividendRecord[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/query`, {
            searchParams: { function: 'DIVIDENDS', symbol, apikey: apiKey },
          })
          .json()
        const data = AVDividendsSchema.parse(raw)
        return data.data
          .filter(d => {
            if (from && d.ex_dividend_date < from) return false
            if (to && d.ex_dividend_date > to) return false
            return true
          })
          .map(d => ({
            exDate: d.ex_dividend_date,
            amount: parseFloat(d.amount),
            paymentDate: d.payment_date || undefined,
            declarationDate: d.declaration_date || undefined,
            source: 'alphavantage',
          }))
      }),

    fetchSplits: (symbol: string, from?: string, to?: string): Promise<SplitRecord[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/query`, {
            searchParams: { function: 'SPLITS', symbol, apikey: apiKey },
          })
          .json()
        const data = AVSplitsSchema.parse(raw)
        return data.data
          .filter(s => {
            if (from && s.effective_date < from) return false
            if (to && s.effective_date > to) return false
            return true
          })
          .map(s => {
            const [toStr, fromStr] = s.split_factor.split(':')
            return {
              date: s.effective_date,
              toFactor: parseFloat(toStr),
              fromFactor: parseFloat(fromStr),
              source: 'alphavantage',
            }
          })
      }),

    fetchForexQuote: (pair: string): Promise<ForexQuote> =>
      limiter.schedule(async () => {
        const { from, to } = splitPair(pair)
        const raw = await ky
          .get(`${baseUrl}/query`, {
            searchParams: { function: 'CURRENCY_EXCHANGE_RATE', from_currency: from, to_currency: to, apikey: apiKey },
          })
          .json()
        const data = AVExchangeRateSchema.parse(raw)
        const r = data['Realtime Currency Exchange Rate']
        return {
          pair,
          rate: parseFloat(r['5. Exchange Rate']),
          bid: r['8. Bid Price'] != null ? parseFloat(r['8. Bid Price']!) : undefined,
          ask: r['9. Ask Price'] != null ? parseFloat(r['9. Ask Price']!) : undefined,
          timestamp: r['6. Last Refreshed'],
          source: 'alphavantage',
        }
      }),

    fetchForexOHLCV: (pair: string, startDate: string, endDate: string): Promise<OHLCVBar[]> =>
      limiter.schedule(async () => {
        const { from, to } = splitPair(pair)
        const raw = await ky
          .get(`${baseUrl}/query`, {
            searchParams: { function: 'FX_DAILY', from_symbol: from, to_symbol: to, outputsize: 'full', apikey: apiKey },
          })
          .json()
        const data = AVFxDailySchema.parse(raw)
        return Object.entries(data['Time Series FX (Daily)'])
          .filter(([date]) => date >= startDate && date <= endDate)
          .map(([date, bar]) => ({
            date,
            open: parseFloat(bar['1. open']),
            high: parseFloat(bar['2. high']),
            low: parseFloat(bar['3. low']),
            close: parseFloat(bar['4. close']),
            volume: 0,
            source: 'alphavantage',
          }))
          .sort((a, b) => a.date.localeCompare(b.date))
      }),

    fetchCryptoQuote: (pair: string): Promise<CryptoQuote> =>
      limiter.schedule(async () => {
        const { from, to } = splitPair(pair)
        const raw = await ky
          .get(`${baseUrl}/query`, {
            searchParams: { function: 'CURRENCY_EXCHANGE_RATE', from_currency: from, to_currency: to, apikey: apiKey },
          })
          .json()
        const data = AVExchangeRateSchema.parse(raw)
        const r = data['Realtime Currency Exchange Rate']
        return {
          pair,
          price: parseFloat(r['5. Exchange Rate']),
          timestamp: r['6. Last Refreshed'],
          source: 'alphavantage',
        }
      }),

    fetchCryptoOHLCV: (pair: string, startDate: string, endDate: string): Promise<OHLCVBar[]> =>
      limiter.schedule(async () => {
        const { from, to } = splitPair(pair)
        const raw = await ky
          .get(`${baseUrl}/query`, {
            searchParams: { function: 'DIGITAL_CURRENCY_DAILY', symbol: from, market: to, apikey: apiKey },
          })
          .json()
        const data = AVCryptoDailySchema.parse(raw)
        return Object.entries(data['Time Series (Digital Currency Daily)'])
          .filter(([date]) => date >= startDate && date <= endDate)
          .map(([date, bar]) => {
            const getVal = (aKey: string, fallback: string) => {
              const v = bar[aKey] ?? bar[fallback]
              return parseFloat(v ?? '0') || 0
            }
            return {
              date,
              open: getVal('1a. open (USD)', '1. open'),
              high: getVal('2a. high (USD)', '2. high'),
              low: getVal('3a. low (USD)', '3. low'),
              close: getVal('4a. close (USD)', '4. close'),
              volume: getVal('5. volume', '5. volume'),
              source: 'alphavantage',
            }
          })
          .sort((a, b) => a.date.localeCompare(b.date))
      }),

    fetchCommodityQuote: (symbol: string): Promise<CommodityQuote> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/query`, {
            searchParams: { function: symbol, apikey: apiKey },
          })
          .json()
        const data = AVCommoditySchema.parse(raw)
        const latest = data.data[0]!
        return {
          symbol,
          price: parseFloat(latest.value),
          timestamp: latest.date,
          source: 'alphavantage',
        }
      }),

    fetchCommodityOHLCV: (symbol: string, startDate: string, endDate: string): Promise<OHLCVBar[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/query`, {
            searchParams: { function: symbol, interval: 'daily', apikey: apiKey },
          })
          .json()
        const data = AVCommoditySchema.parse(raw)
        return data.data
          .filter(d => d.date >= startDate && d.date <= endDate)
          .map(d => {
            const price = parseFloat(d.value)
            return {
              date: d.date,
              open: price,
              high: price,
              low: price,
              close: price,
              volume: 0,
              source: 'alphavantage',
            }
          })
          .sort((a, b) => a.date.localeCompare(b.date))
      }),

    fetchETFProfile: (symbol: string): Promise<ETFProfile> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/query`, {
            searchParams: { function: 'ETF_PROFILE', symbol, apikey: apiKey },
          })
          .json()
        const data = AVETFProfileSchema.parse(raw)
        return {
          symbol: data['symbol'] as string ?? symbol,
          name: data['name'] as string ?? '',
          expenseRatio: data['expense_ratio'] != null ? parseFloat(data['expense_ratio'] as string) : undefined,
          aum: data['net_assets'] != null ? parseFloat(data['net_assets'] as string) : undefined,
          holdingsCount: data['holdings_count'] != null ? parseInt(data['holdings_count'] as string, 10) : undefined,
          source: 'alphavantage',
          ...Object.fromEntries(
            Object.entries(data).filter(([k]) => !['symbol', 'name', 'expense_ratio', 'net_assets', 'holdings_count'].includes(k))
          ),
        }
      }),

    fetchTechnicalIndicator: (symbol: string, indicator: string, timePeriod = 20, startDate?: string, endDate?: string): Promise<TechnicalIndicatorResult[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/query`, {
            searchParams: {
              function: indicator,
              symbol,
              interval: 'daily',
              time_period: String(timePeriod),
              series_type: 'close',
              apikey: apiKey,
            },
          })
          .json()
        const data = AVTechnicalIndicatorResponseSchema.parse(raw)
        const analysisKey = `Technical Analysis: ${indicator}`
        const series = (data[analysisKey] ?? {}) as Record<string, Record<string, string>>
        return Object.entries(series)
          .filter(([date]) => {
            if (startDate && date < startDate) return false
            if (endDate && date > endDate) return false
            return true
          })
          .map(([date, entry]) => {
            const val = entry[indicator] ?? Object.values(entry)[0]
            return {
              date,
              value: parseFloat(val ?? '0') || 0,
              source: 'alphavantage',
            }
          })
          .sort((a, b) => a.date.localeCompare(b.date))
      }),

    fetchMarketMovers: (): Promise<MarketMoversResult> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/query`, {
            searchParams: { function: 'TOP_GAINERS_LOSERS', apikey: apiKey },
          })
          .json()
        const data = AVMarketMoversResponseSchema.parse(raw)
        const mapMover = (item: z.infer<typeof AVMarketMoverItemSchema>) => ({
          symbol: item.ticker,
          price: parseFloat(item.price),
          change: parseFloat(item.change_amount),
          changePercent: parseFloat(item.change_percentage.replace('%', '')),
          volume: parseFloat(item.volume) || undefined,
          source: 'alphavantage',
        })
        return {
          gainers: data.top_gainers.map(mapMover),
          losers: data.top_losers.map(mapMover),
          mostActive: data.most_actively_traded.map(mapMover),
          source: 'alphavantage',
        }
      }),

    fetchOptionsChain: (symbol: string, expirationDate?: string): Promise<OptionsContract[]> =>
      limiter.schedule(async () => {
        const params: Record<string, string> = {
          function: 'HISTORICAL_OPTIONS',
          symbol,
          apikey: apiKey,
        }
        if (expirationDate) params.date = expirationDate

        const raw = await ky
          .get(`${baseUrl}/query`, { searchParams: params })
          .json()
        const data = AVOptionsChainResponseSchema.parse(raw)
        return data.data.map(c => ({
          contractId: c.contractID,
          symbol: c.symbol,
          type: c.type as 'call' | 'put',
          strike: parseFloat(c.strike),
          expiration: c.expiration,
          lastPrice: parseFloat(c.last),
          bid: c.bid != null ? parseFloat(c.bid) : undefined,
          ask: c.ask != null ? parseFloat(c.ask) : undefined,
          volume: c.volume != null ? parseFloat(c.volume) : undefined,
          openInterest: c.open_interest != null ? parseFloat(c.open_interest) : undefined,
          impliedVolatility: c.implied_volatility != null ? parseFloat(c.implied_volatility) : undefined,
          source: 'alphavantage',
        }))
      }),
  }
}
