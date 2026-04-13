import { vi, describe, it, expect, beforeEach } from 'vitest'

vi.mock('ky')
import ky from 'ky'

import { createFmpProvider } from '../../src/providers/fmp.js'
import type { OHLCVBar, FundamentalsResult, FinancialStatement, InsiderTransaction, AnalystRating, PriceTarget, EpsEstimate, EarningsResult, EarningsEvent, DividendRecord, SplitRecord, ForexQuote, CryptoQuote, CommodityQuote, ETFProfile, ETFHolding } from '../../src/providers/base.js'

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

  it('fetchNews passes from/to searchParams when dates provided', async () => {
    const jsonFn = vi.fn().mockResolvedValue([
      { title: 'Test news', url: 'https://example.com/1', publishedDate: '2026-04-10 10:00:00', text: 'Body' },
    ])
    vi.mocked(ky.get).mockReturnValue({ json: jsonFn } as any)

    const provider = createFmpProvider('test-key', 'https://financialmodelingprep.com/api/v3', {
      rateLimitMinTime: 0,
    })
    await provider.fetchNews!('AAPL', '2026-04-01', '2026-04-10', 5)

    expect(ky.get).toHaveBeenCalledWith(
      expect.stringContaining('/stock_news'),
      expect.objectContaining({
        searchParams: expect.objectContaining({ from: '2026-04-01', to: '2026-04-10' }),
      }),
    )
  })

  it('fetchGlobalNews returns news without tickers param', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue([
        { title: 'Global news', url: 'https://example.com/3', publishedDate: '2026-04-10 08:00:00', text: 'Summary' },
      ]),
    } as any)

    const provider = createFmpProvider('test-key', 'https://financialmodelingprep.com/api/v3', {
      rateLimitMinTime: 0,
    })
    const result = await provider.fetchGlobalNews!('2026-04-10')

    expect(result).toHaveLength(1)
    expect(result[0].title).toBe('Global news')
    expect(result[0].source).toBe('fmp')

    // Should NOT have tickers param
    const callArgs = vi.mocked(ky.get).mock.calls[0]
    const searchParams = (callArgs[1] as any)?.searchParams ?? {}
    expect(searchParams).not.toHaveProperty('tickers')
  })

  it('fetchOHLCV returns bars with adjClose used as close', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        historical: [
          { date: '2026-04-10', open: 170, high: 175, low: 169, close: 172, adjClose: 171.5, volume: 1000000 },
          { date: '2026-04-09', open: 168, high: 171, low: 167, close: 169, adjClose: 168.5, volume: 900000 },
        ],
      }),
    } as any)

    const provider = createFmpProvider('test-key', 'https://financialmodelingprep.com/api/v3', {
      rateLimitMinTime: 0,
    })
    const result: OHLCVBar[] = await provider.fetchOHLCV!('AAPL', '2026-04-09', '2026-04-10')

    expect(result).toHaveLength(2)
    // Should be sorted ascending by date
    expect(result[0].date).toBe('2026-04-09')
    expect(result[1].date).toBe('2026-04-10')
    // adjClose used as close
    expect(result[0].close).toBe(168.5)
    expect(result[1].close).toBe(171.5)
    expect(result[0].source).toBe('fmp')
  })

  it('fetchFundamentals merges profile[0] and metrics[0]', async () => {
    vi.mocked(ky.get)
      .mockReturnValueOnce({
        json: vi.fn().mockResolvedValue([
          { symbol: 'AAPL', companyName: 'Apple Inc.', sector: 'Technology' },
        ]),
      } as any)
      .mockReturnValueOnce({
        json: vi.fn().mockResolvedValue([
          { peRatio: 28.5, priceToBook: 40.2, debtToEquity: 1.5 },
        ]),
      } as any)

    const provider = createFmpProvider('test-key', 'https://financialmodelingprep.com/api/v3', {
      rateLimitMinTime: 0,
    })
    const result: FundamentalsResult = await provider.fetchFundamentals!('AAPL')

    expect(result.symbol).toBe('AAPL')
    expect(result.companyName).toBe('Apple Inc.')
    expect(result.peRatio).toBe(28.5)
    expect(result.source).toBe('fmp')
  })

  it('fetchBalanceSheet returns reports with fiscalDateEnding', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue([
        { date: '2026-03-31', totalAssets: 500000, totalLiabilities: 200000 },
      ]),
    } as any)

    const provider = createFmpProvider('test-key', 'https://financialmodelingprep.com/api/v3', {
      rateLimitMinTime: 0,
    })
    const result: FinancialStatement = await provider.fetchBalanceSheet!('AAPL', 'quarterly')

    expect(result.symbol).toBe('AAPL')
    expect(result.freq).toBe('quarterly')
    expect(result.source).toBe('fmp')
    expect(result.reports).toHaveLength(1)
    expect(result.reports[0].fiscalDateEnding).toBe('2026-03-31')
    expect(result.reports[0].totalAssets).toBe(500000)
  })

  it('fetchCashFlow returns reports', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue([
        { date: '2026-03-31', operatingCashFlow: 30000, capitalExpenditure: -5000 },
      ]),
    } as any)

    const provider = createFmpProvider('test-key', 'https://financialmodelingprep.com/api/v3', {
      rateLimitMinTime: 0,
    })
    const result: FinancialStatement = await provider.fetchCashFlow!('AAPL', 'annual')

    expect(result.symbol).toBe('AAPL')
    expect(result.freq).toBe('annual')
    expect(result.source).toBe('fmp')
    expect(result.reports).toHaveLength(1)
    expect(result.reports[0].fiscalDateEnding).toBe('2026-03-31')
  })

  it('fetchIncomeStatement returns reports', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue([
        { date: '2026-03-31', revenue: 100000, netIncome: 20000 },
      ]),
    } as any)

    const provider = createFmpProvider('test-key', 'https://financialmodelingprep.com/api/v3', {
      rateLimitMinTime: 0,
    })
    const result: FinancialStatement = await provider.fetchIncomeStatement!('AAPL', 'quarterly')

    expect(result.symbol).toBe('AAPL')
    expect(result.freq).toBe('quarterly')
    expect(result.reports[0].fiscalDateEnding).toBe('2026-03-31')
    expect(result.reports[0].revenue).toBe(100000)
  })

  it('fetchInsiderTransactions returns mapped transactions with value=shares*price', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue([
        {
          transactionDate: '2026-04-01',
          reportingName: 'Tim Cook',
          transactionType: 'S-Sale',
          securitiesTransacted: 1000,
          price: 175.0,
        },
      ]),
    } as any)

    const provider = createFmpProvider('test-key', 'https://financialmodelingprep.com/api/v3', {
      rateLimitMinTime: 0,
    })
    const result: InsiderTransaction[] = await provider.fetchInsiderTransactions!('AAPL')

    expect(result).toHaveLength(1)
    expect(result[0].date).toBe('2026-04-01')
    expect(result[0].insider).toBe('Tim Cook')
    expect(result[0].transactionType).toBe('S-Sale')
    expect(result[0].shares).toBe(1000)
    expect(result[0].value).toBe(175000)
    expect(result[0].source).toBe('fmp')
  })

  it('fetchAnalystRatings aggregates grades into per-month counts', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue([
        { date: '2026-04-01', gradingCompany: 'Morgan Stanley', newGrade: 'Overweight', previousGrade: 'Equal-Weight' },
        { date: '2026-04-15', gradingCompany: 'Goldman Sachs', newGrade: 'Buy', previousGrade: 'Neutral' },
      ]),
    } as any)

    const provider = createFmpProvider('test-key', 'https://financialmodelingprep.com/api/v3', {
      rateLimitMinTime: 0,
    })
    const result: AnalystRating[] = await provider.fetchAnalystRatings!('AAPL')

    expect(result).toHaveLength(1)
    expect(result[0].period).toBe('2026-04')
    // 'Overweight' contains no Buy/Outperform but does contain neither Hold/Neutral/Sell → defaults hold
    // 'Buy' contains 'Buy' → buy
    expect(result[0].buy).toBe(1)
    expect(result[0].source).toBe('fmp')
  })

  it('fetchPriceTarget maps targetConsensus to targetMean', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue([
        { targetHigh: 220, targetLow: 150, targetMedian: 185, targetConsensus: 190 },
      ]),
    } as any)

    const provider = createFmpProvider('test-key', 'https://financialmodelingprep.com/api/v3', {
      rateLimitMinTime: 0,
    })
    const result: PriceTarget = await provider.fetchPriceTarget!('AAPL')

    expect(result.targetMean).toBe(190)
    expect(result.targetHigh).toBe(220)
    expect(result.targetLow).toBe(150)
    expect(result.targetMedian).toBe(185)
    expect(result.source).toBe('fmp')
  })

  it('fetchEpsEstimates maps estimatedEpsAvg to epsAvg and numberAnalystsEstimatedEps to numberAnalysts', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue([
        { date: '2026-06-30', estimatedEpsAvg: 1.52, estimatedEpsHigh: 1.65, estimatedEpsLow: 1.40, numberAnalystsEstimatedEps: 30 },
      ]),
    } as any)

    const provider = createFmpProvider('test-key', 'https://financialmodelingprep.com/api/v3', {
      rateLimitMinTime: 0,
    })
    const result: EpsEstimate[] = await provider.fetchEpsEstimates!('AAPL')

    expect(result).toHaveLength(1)
    expect(result[0].period).toBe('2026-06-30')
    expect(result[0].epsAvg).toBe(1.52)
    expect(result[0].epsHigh).toBe(1.65)
    expect(result[0].epsLow).toBe(1.40)
    expect(result[0].numberAnalysts).toBe(30)
    expect(result[0].source).toBe('fmp')
  })

  it('fetchEarnings maps actualEarningResult/estimatedEarning and computes surprise', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue([
        { date: '2026-03-31', actualEarningResult: 1.58, estimatedEarning: 1.52 },
      ]),
    } as any)

    const provider = createFmpProvider('test-key', 'https://financialmodelingprep.com/api/v3', {
      rateLimitMinTime: 0,
    })
    const result: EarningsResult[] = await provider.fetchEarnings!('AAPL')

    expect(result).toHaveLength(1)
    expect(result[0].date).toBe('2026-03-31')
    expect(result[0].epsActual).toBe(1.58)
    expect(result[0].epsEstimate).toBe(1.52)
    expect(result[0].surprise).toBeCloseTo(0.06)
    expect(result[0].surprisePercent).toBeCloseTo((0.06 / 1.52) * 100)
    expect(result[0].source).toBe('fmp')
  })

  it('fetchEarningsCalendar maps eps to epsEstimate and revenue to revenueEstimate', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue([
        { symbol: 'AAPL', date: '2026-07-25', eps: 1.55, revenue: 95000000000 },
      ]),
    } as any)

    const provider = createFmpProvider('test-key', 'https://financialmodelingprep.com/api/v3', {
      rateLimitMinTime: 0,
    })
    const result: EarningsEvent[] = await provider.fetchEarningsCalendar!('2026-07-01', '2026-07-31')

    expect(result).toHaveLength(1)
    expect(result[0].symbol).toBe('AAPL')
    expect(result[0].date).toBe('2026-07-25')
    expect(result[0].epsEstimate).toBe(1.55)
    expect(result[0].revenueEstimate).toBe(95000000000)
    expect(result[0].source).toBe('fmp')
  })

  it('fetchDividends maps date to exDate and dividend to amount', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        historical: [
          { date: '2026-02-10', dividend: 0.25, paymentDate: '2026-02-14', declarationDate: '2026-01-28' },
        ],
      }),
    } as any)

    const provider = createFmpProvider('test-key', 'https://financialmodelingprep.com/api/v3', {
      rateLimitMinTime: 0,
    })
    const result: DividendRecord[] = await provider.fetchDividends!('AAPL')

    expect(result).toHaveLength(1)
    expect(result[0].exDate).toBe('2026-02-10')
    expect(result[0].amount).toBe(0.25)
    expect(result[0].paymentDate).toBe('2026-02-14')
    expect(result[0].declarationDate).toBe('2026-01-28')
    expect(result[0].source).toBe('fmp')
  })

  it('fetchSplits maps numerator to toFactor and denominator to fromFactor', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        historical: [
          { date: '2025-08-01', numerator: 4, denominator: 1 },
        ],
      }),
    } as any)

    const provider = createFmpProvider('test-key', 'https://financialmodelingprep.com/api/v3', {
      rateLimitMinTime: 0,
    })
    const result: SplitRecord[] = await provider.fetchSplits!('AAPL')

    expect(result).toHaveLength(1)
    expect(result[0].date).toBe('2025-08-01')
    expect(result[0].fromFactor).toBe(1)
    expect(result[0].toFactor).toBe(4)
    expect(result[0].source).toBe('fmp')
  })

  it('fetchForexQuote converts pair to symbol and maps price to rate', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue([
        { symbol: 'EURUSD', price: 1.0823, change: 0.001, changesPercentage: 0.09, timestamp: 1712836800 },
      ]),
    } as any)

    const provider = createFmpProvider('test-key', 'https://financialmodelingprep.com/api/v3', {
      rateLimitMinTime: 0,
    })
    const result: ForexQuote = await provider.fetchForexQuote!('EUR/USD')

    expect(result.pair).toBe('EUR/USD')
    expect(result.rate).toBe(1.0823)
    expect(result.source).toBe('fmp')
    // Verify the API was called with EURUSD (slash removed)
    expect(ky.get).toHaveBeenCalledWith(
      expect.stringContaining('/quote/EURUSD'),
      expect.any(Object),
    )
  })

  it('fetchForexOHLCV converts pair to symbol and returns OHLCV bars', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        historical: [
          { date: '2026-04-10', open: 1.08, high: 1.09, low: 1.07, close: 1.082, adjClose: 1.082, volume: 50000 },
          { date: '2026-04-09', open: 1.07, high: 1.085, low: 1.065, close: 1.08, adjClose: 1.08, volume: 45000 },
        ],
      }),
    } as any)

    const provider = createFmpProvider('test-key', 'https://financialmodelingprep.com/api/v3', {
      rateLimitMinTime: 0,
    })
    const result: OHLCVBar[] = await provider.fetchForexOHLCV!('EUR/USD', '2026-04-09', '2026-04-10')

    expect(result).toHaveLength(2)
    expect(result[0].date).toBe('2026-04-09')
    expect(result[1].date).toBe('2026-04-10')
    expect(result[0].source).toBe('fmp')
    expect(ky.get).toHaveBeenCalledWith(
      expect.stringContaining('/historical-price-full/EURUSD'),
      expect.any(Object),
    )
  })

  it('fetchCryptoQuote converts pair to symbol and maps price', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue([
        { symbol: 'BTCUSD', price: 62500.0, change: 500, changesPercentage: 0.8, timestamp: 1712836800 },
      ]),
    } as any)

    const provider = createFmpProvider('test-key', 'https://financialmodelingprep.com/api/v3', {
      rateLimitMinTime: 0,
    })
    const result: CryptoQuote = await provider.fetchCryptoQuote!('BTC/USD')

    expect(result.pair).toBe('BTC/USD')
    expect(result.price).toBe(62500.0)
    expect(result.source).toBe('fmp')
    expect(ky.get).toHaveBeenCalledWith(
      expect.stringContaining('/quote/BTCUSD'),
      expect.any(Object),
    )
  })

  it('fetchCryptoOHLCV converts pair to symbol and returns OHLCV bars', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        historical: [
          { date: '2026-04-10', open: 62000, high: 63500, low: 61500, close: 62800, adjClose: 62800, volume: 1200000000 },
        ],
      }),
    } as any)

    const provider = createFmpProvider('test-key', 'https://financialmodelingprep.com/api/v3', {
      rateLimitMinTime: 0,
    })
    const result: OHLCVBar[] = await provider.fetchCryptoOHLCV!('BTC/USD', '2026-04-10', '2026-04-10')

    expect(result).toHaveLength(1)
    expect(result[0].date).toBe('2026-04-10')
    expect(result[0].close).toBe(62800)
    expect(result[0].source).toBe('fmp')
    expect(ky.get).toHaveBeenCalledWith(
      expect.stringContaining('/historical-price-full/BTCUSD'),
      expect.any(Object),
    )
  })

  it('fetchCommodityQuote maps price, change, and changePercent', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue([
        { symbol: 'GCUSD', price: 2350.5, change: 12.3, changesPercentage: 0.52, timestamp: 1712836800 },
      ]),
    } as any)

    const provider = createFmpProvider('test-key', 'https://financialmodelingprep.com/api/v3', {
      rateLimitMinTime: 0,
    })
    const result: CommodityQuote = await provider.fetchCommodityQuote!('GCUSD')

    expect(result.symbol).toBe('GCUSD')
    expect(result.price).toBe(2350.5)
    expect(result.change).toBe(12.3)
    expect(result.changePercent).toBe(0.52)
    expect(result.source).toBe('fmp')
  })

  it('fetchCommodityOHLCV returns sorted OHLCV bars', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        historical: [
          { date: '2026-04-10', open: 2340, high: 2360, low: 2330, close: 2350, adjClose: 2350, volume: 500000 },
          { date: '2026-04-09', open: 2320, high: 2345, low: 2315, close: 2340, adjClose: 2340, volume: 480000 },
        ],
      }),
    } as any)

    const provider = createFmpProvider('test-key', 'https://financialmodelingprep.com/api/v3', {
      rateLimitMinTime: 0,
    })
    const result: OHLCVBar[] = await provider.fetchCommodityOHLCV!('GCUSD', '2026-04-09', '2026-04-10')

    expect(result).toHaveLength(2)
    expect(result[0].date).toBe('2026-04-09')
    expect(result[1].date).toBe('2026-04-10')
    expect(result[0].source).toBe('fmp')
  })

  it('fetchETFProfile maps profile[0] to ETFProfile with name from companyName', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue([
        { symbol: 'SPY', companyName: 'SPDR S&P 500 ETF Trust', mktCap: 550000000000 },
      ]),
    } as any)

    const provider = createFmpProvider('test-key', 'https://financialmodelingprep.com/api/v3', {
      rateLimitMinTime: 0,
    })
    const result: ETFProfile = await provider.fetchETFProfile!('SPY')

    expect(result.symbol).toBe('SPY')
    expect(result.name).toBe('SPDR S&P 500 ETF Trust')
    expect(result.source).toBe('fmp')
    expect(result.mktCap).toBe(550000000000)
  })

  it('fetchETFHoldings maps asset to symbol and weightPercentage to weight', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue([
        { asset: 'AAPL', name: 'Apple Inc', weightPercentage: 7.2, sharesNumber: 170000000 },
      ]),
    } as any)

    const provider = createFmpProvider('test-key', 'https://financialmodelingprep.com/api/v3', {
      rateLimitMinTime: 0,
    })
    const result: ETFHolding[] = await provider.fetchETFHoldings!('SPY')

    expect(result).toHaveLength(1)
    expect(result[0].symbol).toBe('AAPL')
    expect(result[0].name).toBe('Apple Inc')
    expect(result[0].weight).toBe(7.2)
    expect(result[0].shares).toBe(170000000)
    expect(result[0].source).toBe('fmp')
  })
})

describe('FmpProvider.fetchTechnicalIndicator', () => {
  it('returns parsed SMA indicator results', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue([
        { date: '2026-04-10', sma: 181.3 },
        { date: '2026-04-11', sma: 182.5 },
      ]),
    } as any)
    const provider = createFmpProvider('test-key', 'https://financialmodelingprep.com/api/v3', { rateLimitMinTime: 0 })
    const result = await provider.fetchTechnicalIndicator!('AAPL', 'sma', 20)
    expect(result).toHaveLength(2)
    expect(result[0].date).toBe('2026-04-10')
    expect(result[0].value).toBe(181.3)
    expect(result[0].source).toBe('fmp')
  })
})

describe('FmpProvider.fetchInstitutionalHolders', () => {
  it('returns parsed holders', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue([
        { holder: 'Vanguard Group', shares: 1200000, dateReported: '2026-03-31', change: 50000, value: 219000000 },
      ]),
    } as any)
    const provider = createFmpProvider('test-key', 'https://financialmodelingprep.com/api/v3', { rateLimitMinTime: 0 })
    const result = await provider.fetchInstitutionalHolders!('AAPL')
    expect(result).toHaveLength(1)
    expect(result[0].holder).toBe('Vanguard Group')
    expect(result[0].shares).toBe(1200000)
    expect(result[0].source).toBe('fmp')
  })
})

describe('FmpProvider.fetchSECFilings', () => {
  it('returns parsed filings', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue([
        { type: '10-K', fillingDate: '2026-02-01', acceptedDate: '2026-02-02', link: 'https://sec.gov/filing/1' },
      ]),
    } as any)
    const provider = createFmpProvider('test-key', 'https://financialmodelingprep.com/api/v3', { rateLimitMinTime: 0 })
    const result = await provider.fetchSECFilings!('AAPL')
    expect(result).toHaveLength(1)
    expect(result[0].form).toBe('10-K')
    expect(result[0].filedDate).toBe('2026-02-01')
    expect(result[0].url).toBe('https://sec.gov/filing/1')
    expect(result[0].source).toBe('fmp')
  })
})

describe('FmpProvider.fetchMarketMovers', () => {
  it('returns gainers, losers, and most active', async () => {
    vi.mocked(ky.get)
      .mockReturnValueOnce({ json: vi.fn().mockResolvedValue([
        { symbol: 'AAPL', name: 'Apple', price: 182.5, change: 5, changesPercentage: 2.82 },
      ]) } as any)
      .mockReturnValueOnce({ json: vi.fn().mockResolvedValue([
        { symbol: 'TSLA', name: 'Tesla', price: 150, change: -3, changesPercentage: -1.96 },
      ]) } as any)
      .mockReturnValueOnce({ json: vi.fn().mockResolvedValue([
        { symbol: 'NVDA', name: 'Nvidia', price: 800, change: 10, changesPercentage: 1.27, volume: 2000000 },
      ]) } as any)
    const provider = createFmpProvider('test-key', 'https://financialmodelingprep.com/api/v3', { rateLimitMinTime: 0 })
    const result = await provider.fetchMarketMovers!()
    expect(result.gainers).toHaveLength(1)
    expect(result.gainers[0].symbol).toBe('AAPL')
    expect(result.losers[0].symbol).toBe('TSLA')
    expect(result.mostActive[0].symbol).toBe('NVDA')
    expect(result.source).toBe('fmp')
  })
})

describe('FmpProvider.fetchESGScores', () => {
  it('returns parsed ESG scores from v4 endpoint', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue([
        {
          symbol: 'AAPL',
          date: '2026-01-01',
          environmentScore: 68.0,
          socialScore: 75.0,
          governanceScore: 74.5,
          ESGScore: 72.5,
        },
      ]),
    } as any)
    const provider = createFmpProvider('test-key', 'https://financialmodelingprep.com/api/v3', { rateLimitMinTime: 0 })
    const result = await provider.fetchESGScores!('AAPL')
    expect(result.symbol).toBe('AAPL')
    expect(result.totalScore).toBe(72.5)
    expect(result.environmentScore).toBe(68)
    expect(result.date).toBe('2026-01-01')
    expect(result.source).toBe('fmp')
  })
})
