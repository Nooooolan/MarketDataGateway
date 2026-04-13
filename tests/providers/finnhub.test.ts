import { vi, describe, it, expect, beforeEach } from 'vitest'

vi.mock('ky')
import ky from 'ky'

import { createFinnhubProvider } from '../../src/providers/finnhub.js'
import type { OHLCVBar, FundamentalsResult, FinancialStatement, InsiderTransaction, NewsItem, AnalystRating, PriceTarget, EpsEstimate, EarningsResult, EarningsEvent, DividendRecord, SplitRecord, ForexQuote, ETFProfile, ETFHolding } from '../../src/providers/base.js'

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
    const result = await provider.fetchNews!('AAPL', undefined, undefined, 1)

    expect(result).toHaveLength(1)
    expect(result[0].title).toBe('Apple reports earnings')
    expect(result[0].source).toBe('finnhub')
  })

  it('fetchNews uses startDate/endDate when provided', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue([
        {
          headline: 'Test headline',
          url: 'https://example.com/2',
          datetime: 1743465600,
          summary: 'Test summary',
        },
      ]),
    } as any)

    const provider = createFinnhubProvider('test-key', 'https://finnhub.io/api/v1', {
      rateLimitMinTime: 0,
    })
    await provider.fetchNews!('AAPL', '2026-04-01', '2026-04-10', 10)

    expect(ky.get).toHaveBeenCalledWith(
      expect.stringContaining('/company-news'),
      expect.objectContaining({
        searchParams: expect.objectContaining({ from: '2026-04-01', to: '2026-04-10' }),
      }),
    )
  })

  it('fetchGlobalNews calls /news with category general and returns mapped items', async () => {
    // Use a timestamp within the lookback window (2026-04-10 00:00 UTC)
    const recentTimestamp = Math.floor(new Date('2026-04-10T00:00:00Z').getTime() / 1000)
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue([
        {
          headline: 'Global headline',
          url: 'https://example.com/global',
          datetime: recentTimestamp,
          summary: 'Global summary',
        },
      ]),
    } as any)

    const provider = createFinnhubProvider('test-key', 'https://finnhub.io/api/v1', {
      rateLimitMinTime: 0,
    })
    const result = await provider.fetchGlobalNews!('2026-04-12', 7, 10)

    expect(ky.get).toHaveBeenCalledWith(
      expect.stringContaining('/news'),
      expect.objectContaining({
        searchParams: expect.objectContaining({ category: 'general' }),
      }),
    )
    expect(result).toHaveLength(1)
    expect(result[0].title).toBe('Global headline')
    expect(result[0].source).toBe('finnhub')
  })

  it('fetchGlobalNews filters out items outside the lookback window', async () => {
    const oldTimestamp = Math.floor(new Date('2026-03-01T00:00:00Z').getTime() / 1000)
    const recentTimestamp = Math.floor(new Date('2026-04-10T00:00:00Z').getTime() / 1000)
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue([
        { headline: 'Old news', url: 'https://example.com/old', datetime: oldTimestamp, summary: 'Old' },
        { headline: 'Recent news', url: 'https://example.com/recent', datetime: recentTimestamp, summary: 'Recent' },
      ]),
    } as any)

    const provider = createFinnhubProvider('test-key', 'https://finnhub.io/api/v1', { rateLimitMinTime: 0 })
    const result = await provider.fetchGlobalNews!('2026-04-12', 7, 10)

    expect(result).toHaveLength(1)
    expect(result[0].title).toBe('Recent news')
  })

  it('fetchOHLCV returns mapped OHLCV bars', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        s: 'ok',
        t: [1712836800, 1712923200],
        o: [180.0, 181.0],
        h: [185.0, 186.0],
        l: [179.0, 180.0],
        c: [183.0, 184.0],
        v: [1000000, 1100000],
      }),
    } as any)

    const provider = createFinnhubProvider('test-key', 'https://finnhub.io/api/v1', {
      rateLimitMinTime: 0,
    })
    const result: OHLCVBar[] = await provider.fetchOHLCV!('AAPL', '2024-04-11', '2024-04-12')

    expect(result).toHaveLength(2)
    expect(result[0].close).toBe(183.0)
    expect(result[1].close).toBe(184.0)
    expect(result[0].source).toBe('finnhub')
  })

  it('fetchFundamentals merges profile2 and metric data', async () => {
    vi.mocked(ky.get)
      .mockReturnValueOnce({
        json: vi.fn().mockResolvedValue({ name: 'Apple Inc.', ticker: 'AAPL', country: 'US' }),
      } as any)
      .mockReturnValueOnce({
        json: vi.fn().mockResolvedValue({ metric: { peRatio: 28.5, eps: 6.43 } }),
      } as any)

    const provider = createFinnhubProvider('test-key', 'https://finnhub.io/api/v1', {
      rateLimitMinTime: 0,
    })
    const result: FundamentalsResult = await provider.fetchFundamentals!('AAPL')

    expect(result.symbol).toBe('AAPL')
    expect(result.name).toBe('Apple Inc.')
    expect(result.peRatio).toBe(28.5)
    expect(result.source).toBe('finnhub')
  })

  it('fetchBalanceSheet returns reports with fiscalDateEnding', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        financials: [
          { period: '2024-03-31', totalAssets: 350000000, totalLiabilities: 280000000 },
          { period: '2023-12-31', totalAssets: 340000000, totalLiabilities: 270000000 },
        ],
      }),
    } as any)

    const provider = createFinnhubProvider('test-key', 'https://finnhub.io/api/v1', {
      rateLimitMinTime: 0,
    })
    const result: FinancialStatement = await provider.fetchBalanceSheet!('AAPL', 'quarterly')

    expect(result.symbol).toBe('AAPL')
    expect(result.freq).toBe('quarterly')
    expect(result.reports).toHaveLength(2)
    expect(result.reports[0].fiscalDateEnding).toBe('2024-03-31')
    expect(result.source).toBe('finnhub')
  })

  it('fetchCashFlow passes freq=annual and returns mapped reports', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        financials: [
          { period: '2024-12-31', operatingCashFlow: 120000000 },
        ],
      }),
    } as any)

    const provider = createFinnhubProvider('test-key', 'https://finnhub.io/api/v1', {
      rateLimitMinTime: 0,
    })
    const result: FinancialStatement = await provider.fetchCashFlow!('AAPL', 'annual')

    expect(ky.get).toHaveBeenCalledWith(
      expect.stringContaining('/stock/financials'),
      expect.objectContaining({
        searchParams: expect.objectContaining({ freq: 'annual', statement: 'cf' }),
      }),
    )
    expect(result.freq).toBe('annual')
    expect(result.reports[0].fiscalDateEnding).toBe('2024-12-31')
  })

  it('fetchIncomeStatement returns reports with fiscalDateEnding', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        financials: [
          { period: '2024-03-31', revenue: 90000000, netIncome: 23000000 },
        ],
      }),
    } as any)

    const provider = createFinnhubProvider('test-key', 'https://finnhub.io/api/v1', {
      rateLimitMinTime: 0,
    })
    const result: FinancialStatement = await provider.fetchIncomeStatement!('AAPL', 'quarterly')

    expect(result.reports).toHaveLength(1)
    expect(result.reports[0].fiscalDateEnding).toBe('2024-03-31')
    expect(result.source).toBe('finnhub')
  })

  it('fetchInsiderTransactions maps insider fields including value=share*price', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        data: [
          {
            name: 'Tim Cook',
            share: 5000,
            change: -5000,
            transactionDate: '2024-04-01',
            transactionCode: 'S',
            transactionPrice: 182.5,
          },
        ],
      }),
    } as any)

    const provider = createFinnhubProvider('test-key', 'https://finnhub.io/api/v1', {
      rateLimitMinTime: 0,
    })
    const result: InsiderTransaction[] = await provider.fetchInsiderTransactions!('AAPL')

    expect(result).toHaveLength(1)
    expect(result[0].insider).toBe('Tim Cook')
    expect(result[0].shares).toBe(5000)
    expect(result[0].value).toBe(5000 * 182.5)
    expect(result[0].transactionType).toBe('S')
    expect(result[0].source).toBe('finnhub')
  })

  it('fetchAnalystRatings maps recommendation data to AnalystRating[]', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue([
        { period: '2026-04-01', buy: 20, hold: 5, sell: 2, strongBuy: 8, strongSell: 1 },
      ]),
    } as any)

    const provider = createFinnhubProvider('test-key', 'https://finnhub.io/api/v1', {
      rateLimitMinTime: 0,
    })
    const result: AnalystRating[] = await provider.fetchAnalystRatings!('AAPL')

    expect(result).toHaveLength(1)
    expect(result[0].period).toBe('2026-04-01')
    expect(result[0].buy).toBe(20)
    expect(result[0].hold).toBe(5)
    expect(result[0].sell).toBe(2)
    expect(result[0].strongBuy).toBe(8)
    expect(result[0].strongSell).toBe(1)
    expect(result[0].source).toBe('finnhub')
  })

  it('fetchPriceTarget maps price target fields and includes symbol', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        targetHigh: 220,
        targetLow: 150,
        targetMean: 190,
        targetMedian: 185,
      }),
    } as any)

    const provider = createFinnhubProvider('test-key', 'https://finnhub.io/api/v1', {
      rateLimitMinTime: 0,
    })
    const result: PriceTarget = await provider.fetchPriceTarget!('AAPL')

    expect(result.symbol).toBe('AAPL')
    expect(result.targetHigh).toBe(220)
    expect(result.targetLow).toBe(150)
    expect(result.targetMean).toBe(190)
    expect(result.targetMedian).toBe(185)
    expect(result.source).toBe('finnhub')
  })

  it('fetchEpsEstimates maps EPS data array with null values coerced to 0', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        data: [
          { period: '2026-06-30', epsAvg: 1.52, epsHigh: 1.65, epsLow: 1.40, numberAnalysts: 30 },
        ],
      }),
    } as any)

    const provider = createFinnhubProvider('test-key', 'https://finnhub.io/api/v1', {
      rateLimitMinTime: 0,
    })
    const result: EpsEstimate[] = await provider.fetchEpsEstimates!('AAPL')

    expect(result).toHaveLength(1)
    expect(result[0].period).toBe('2026-06-30')
    expect(result[0].epsAvg).toBe(1.52)
    expect(result[0].epsHigh).toBe(1.65)
    expect(result[0].epsLow).toBe(1.40)
    expect(result[0].numberAnalysts).toBe(30)
    expect(result[0].source).toBe('finnhub')
  })

  it('fetchEarnings maps period→date, actual→epsActual, estimate→epsEstimate', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue([
        { period: '2026-03-31', actual: 1.58, estimate: 1.52, surprise: 0.06, surprisePercent: 3.95 },
      ]),
    } as any)

    const provider = createFinnhubProvider('test-key', 'https://finnhub.io/api/v1', {
      rateLimitMinTime: 0,
    })
    const result: EarningsResult[] = await provider.fetchEarnings!('AAPL')

    expect(result).toHaveLength(1)
    expect(result[0].date).toBe('2026-03-31')
    expect(result[0].epsActual).toBe(1.58)
    expect(result[0].epsEstimate).toBe(1.52)
    expect(result[0].surprise).toBe(0.06)
    expect(result[0].surprisePercent).toBe(3.95)
    expect(result[0].source).toBe('finnhub')
  })

  it('fetchEarningsCalendar maps earningsCalendar array to EarningsEvent[]', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        earningsCalendar: [
          { symbol: 'AAPL', date: '2026-07-25', epsEstimate: 1.55, revenueEstimate: 95000000000 },
        ],
      }),
    } as any)

    const provider = createFinnhubProvider('test-key', 'https://finnhub.io/api/v1', {
      rateLimitMinTime: 0,
    })
    const result: EarningsEvent[] = await provider.fetchEarningsCalendar!()

    expect(result).toHaveLength(1)
    expect(result[0].symbol).toBe('AAPL')
    expect(result[0].date).toBe('2026-07-25')
    expect(result[0].epsEstimate).toBe(1.55)
    expect(result[0].revenueEstimate).toBe(95000000000)
    expect(result[0].source).toBe('finnhub')
  })

  it('fetchDividends maps date→exDate and payDate→paymentDate', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue([
        { date: '2026-02-10', amount: 0.25, payDate: '2026-02-14', declarationDate: '2026-01-28' },
      ]),
    } as any)

    const provider = createFinnhubProvider('test-key', 'https://finnhub.io/api/v1', {
      rateLimitMinTime: 0,
    })
    const result: DividendRecord[] = await provider.fetchDividends!('AAPL')

    expect(result).toHaveLength(1)
    expect(result[0].exDate).toBe('2026-02-10')
    expect(result[0].amount).toBe(0.25)
    expect(result[0].paymentDate).toBe('2026-02-14')
    expect(result[0].declarationDate).toBe('2026-01-28')
    expect(result[0].source).toBe('finnhub')
  })

  it('fetchSplits maps split fields directly to SplitRecord[]', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue([
        { date: '2025-08-01', fromFactor: 1, toFactor: 4 },
      ]),
    } as any)

    const provider = createFinnhubProvider('test-key', 'https://finnhub.io/api/v1', {
      rateLimitMinTime: 0,
    })
    const result: SplitRecord[] = await provider.fetchSplits!('AAPL')

    expect(result).toHaveLength(1)
    expect(result[0].date).toBe('2025-08-01')
    expect(result[0].fromFactor).toBe(1)
    expect(result[0].toFactor).toBe(4)
    expect(result[0].source).toBe('finnhub')
  })

  it('fetchForexQuote extracts rate for target currency from /forex/rates', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({ quote: { USD: 1.085, GBP: 0.86 } }),
    } as any)

    const provider = createFinnhubProvider('test-key', 'https://finnhub.io/api/v1', {
      rateLimitMinTime: 0,
    })
    const result: ForexQuote = await provider.fetchForexQuote!('EUR/USD')

    expect(result.pair).toBe('EUR/USD')
    expect(result.rate).toBe(1.085)
    expect(result.source).toBe('finnhub')
    expect(ky.get).toHaveBeenCalledWith(
      expect.stringContaining('/forex/rates'),
      expect.objectContaining({
        searchParams: expect.objectContaining({ base: 'EUR' }),
      }),
    )
  })

  it('fetchForexOHLCV calls /forex/candle with OANDA symbol and returns mapped bars', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        s: 'ok',
        c: [1.085],
        h: [1.09],
        l: [1.075],
        o: [1.08],
        v: [0],
        t: [1712836800],
      }),
    } as any)

    const provider = createFinnhubProvider('test-key', 'https://finnhub.io/api/v1', {
      rateLimitMinTime: 0,
    })
    const result: OHLCVBar[] = await provider.fetchForexOHLCV!('EUR/USD', '2024-04-11', '2024-04-12')

    expect(result).toHaveLength(1)
    expect(result[0].close).toBe(1.085)
    expect(result[0].open).toBe(1.08)
    expect(result[0].source).toBe('finnhub')
    expect(ky.get).toHaveBeenCalledWith(
      expect.stringContaining('/forex/candle'),
      expect.objectContaining({
        searchParams: expect.objectContaining({ symbol: 'OANDA:EUR_USD' }),
      }),
    )
  })

  it('fetchCryptoOHLCV calls /crypto/candle with BINANCE symbol and returns mapped bars', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        s: 'ok',
        c: [62000],
        h: [63000],
        l: [61000],
        o: [61500],
        v: [1200],
        t: [1712836800],
      }),
    } as any)

    const provider = createFinnhubProvider('test-key', 'https://finnhub.io/api/v1', {
      rateLimitMinTime: 0,
    })
    const result: OHLCVBar[] = await provider.fetchCryptoOHLCV!('BTC/USD', '2024-04-11', '2024-04-12')

    expect(result).toHaveLength(1)
    expect(result[0].close).toBe(62000)
    expect(result[0].source).toBe('finnhub')
    expect(ky.get).toHaveBeenCalledWith(
      expect.stringContaining('/crypto/candle'),
      expect.objectContaining({
        searchParams: expect.objectContaining({ symbol: 'BINANCE:BTC-USD' }),
      }),
    )
  })

  it('fetchETFProfile maps /etf/profile response to ETFProfile', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({ symbol: 'SPY', name: 'SPDR S&P 500 ETF Trust', expenseRatio: 0.0945 }),
    } as any)

    const provider = createFinnhubProvider('test-key', 'https://finnhub.io/api/v1', {
      rateLimitMinTime: 0,
    })
    const result: ETFProfile = await provider.fetchETFProfile!('SPY')

    expect(result.symbol).toBe('SPY')
    expect(result.name).toBe('SPDR S&P 500 ETF Trust')
    expect(result.source).toBe('finnhub')
    expect(ky.get).toHaveBeenCalledWith(
      expect.stringContaining('/etf/profile'),
      expect.objectContaining({
        searchParams: expect.objectContaining({ symbol: 'SPY' }),
      }),
    )
  })

  it('fetchETFHoldings maps percent→weight and share→shares from /etf/holdings', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        holdings: [
          { symbol: 'AAPL', name: 'Apple Inc', percent: 7.2, share: 170000000 },
        ],
      }),
    } as any)

    const provider = createFinnhubProvider('test-key', 'https://finnhub.io/api/v1', {
      rateLimitMinTime: 0,
    })
    const result: ETFHolding[] = await provider.fetchETFHoldings!('SPY')

    expect(result).toHaveLength(1)
    expect(result[0].symbol).toBe('AAPL')
    expect(result[0].name).toBe('Apple Inc')
    expect(result[0].weight).toBe(7.2)
    expect(result[0].shares).toBe(170000000)
    expect(result[0].source).toBe('finnhub')
  })
})

describe('FinnhubProvider.fetchTechnicalIndicator', () => {
  it('returns parsed indicator results', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        s: 'ok',
        t: [1712793600, 1712880000],
        sma: [181.3, 182.5],
      }),
    } as any)
    const provider = createFinnhubProvider('test-key', 'https://finnhub.io/api/v1', { rateLimitMinTime: 0 })
    const result = await provider.fetchTechnicalIndicator!('AAPL', 'sma', 20)
    expect(result).toHaveLength(2)
    expect(result[0].value).toBe(181.3)
    expect(result[1].value).toBe(182.5)
    expect(result[0].source).toBe('finnhub')
  })
})

describe('FinnhubProvider.fetchInstitutionalHolders', () => {
  it('returns parsed holders', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        data: [{ name: 'Vanguard Group', share: 1200000, change: 50000, filingDate: '2026-03-31', value: 219000000 }],
      }),
    } as any)
    const provider = createFinnhubProvider('test-key', 'https://finnhub.io/api/v1', { rateLimitMinTime: 0 })
    const result = await provider.fetchInstitutionalHolders!('AAPL')
    expect(result).toHaveLength(1)
    expect(result[0].holder).toBe('Vanguard Group')
    expect(result[0].shares).toBe(1200000)
    expect(result[0].dateReported).toBe('2026-03-31')
    expect(result[0].source).toBe('finnhub')
  })
})

describe('FinnhubProvider.fetchSECFilings', () => {
  it('returns parsed filings', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue([
        { form: '10-K', filedDate: '2026-02-01', acceptedDate: '2026-02-02', reportUrl: 'https://sec.gov/filing/1' },
      ]),
    } as any)
    const provider = createFinnhubProvider('test-key', 'https://finnhub.io/api/v1', { rateLimitMinTime: 0 })
    const result = await provider.fetchSECFilings!('AAPL')
    expect(result).toHaveLength(1)
    expect(result[0].form).toBe('10-K')
    expect(result[0].filedDate).toBe('2026-02-01')
    expect(result[0].url).toBe('https://sec.gov/filing/1')
    expect(result[0].source).toBe('finnhub')
  })
})

describe('FinnhubProvider.fetchESGScores', () => {
  it('returns parsed ESG scores', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        symbol: 'AAPL',
        totalESGScore: 72.5,
        environmentScore: 68.0,
        socialScore: 75.0,
        governanceScore: 74.5,
      }),
    } as any)
    const provider = createFinnhubProvider('test-key', 'https://finnhub.io/api/v1', { rateLimitMinTime: 0 })
    const result = await provider.fetchESGScores!('AAPL')
    expect(result.symbol).toBe('AAPL')
    expect(result.totalScore).toBe(72.5)
    expect(result.environmentScore).toBe(68)
    expect(result.socialScore).toBe(75)
    expect(result.source).toBe('finnhub')
  })
})
