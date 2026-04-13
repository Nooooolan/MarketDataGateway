import { vi, describe, it, expect, beforeEach } from 'vitest'

vi.mock('ky')
import ky from 'ky'

import { createTwelveDataProvider } from '../../src/providers/twelvedata.js'
import type { OHLCVBar, FundamentalsResult, FinancialStatement, InsiderTransaction, NewsItem, AnalystRating, PriceTarget, EpsEstimate, EarningsResult, EarningsEvent, DividendRecord, SplitRecord, ForexQuote, CryptoQuote, CommodityQuote, ETFProfile, ETFHolding } from '../../src/providers/base.js'

describe('TwelveDataProvider', () => {
  beforeEach(() => vi.clearAllMocks())

  it('fetchQuote maps Twelve Data response to QuoteResult', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        symbol: 'AAPL',
        close: '182.50',
        change: '1.23',
        percent_change: '0.68',
        datetime: '2026-04-11',
      }),
    } as any)

    const provider = createTwelveDataProvider('test-key', 'https://api.twelvedata.com', {
      rateLimitMinTime: 0,
    })
    const result = await provider.fetchQuote!('AAPL')

    expect(result.symbol).toBe('AAPL')
    expect(result.price).toBe(182.5)
    expect(result.changePercent).toBe(0.68)
    expect(result.source).toBe('twelvedata')
  })

  it('fetchOHLCV maps time_series response to OHLCVBar[]', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        values: [
          {
            datetime: '2026-04-11',
            open: '150.0',
            high: '155.0',
            low: '149.0',
            close: '153.0',
            volume: '1000000',
          },
        ],
      }),
    } as any)

    const provider = createTwelveDataProvider('test-key', 'https://api.twelvedata.com', {
      rateLimitMinTime: 0,
    })
    const result = await provider.fetchOHLCV!('AAPL', '2026-04-01', '2026-04-11')

    expect(result).toHaveLength(1)
    const bar = result[0] as OHLCVBar
    expect(bar.date).toBe('2026-04-11')
    expect(bar.open).toBe(150.0)
    expect(bar.high).toBe(155.0)
    expect(bar.low).toBe(149.0)
    expect(bar.close).toBe(153.0)
    expect(bar.volume).toBe(1000000)
    expect(bar.source).toBe('twelvedata')
  })

  it('fetchNews maps press_releases bare array to NewsItem[]', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue([
        {
          title: 'Apple Q2 Results',
          date: '2026-04-11 16:30:00',
          text: 'Earnings summary',
        },
      ]),
    } as any)

    const provider = createTwelveDataProvider('test-key', 'https://api.twelvedata.com', {
      rateLimitMinTime: 0,
    })
    const result = await provider.fetchNews!('AAPL')

    expect(result).toHaveLength(1)
    const item = result[0] as NewsItem
    expect(item.title).toBe('Apple Q2 Results')
    expect(item.publishedAt).toBe('2026-04-11 16:30:00')
    expect(item.url).toBe('')
    expect(item.summary).toBe('Earnings summary')
    expect(item.source).toBe('twelvedata')
  })

  it('fetchFundamentals merges profile and statistics sequentially', async () => {
    vi.mocked(ky.get)
      .mockReturnValueOnce({
        json: vi.fn().mockResolvedValue({
          symbol: 'AAPL',
          name: 'Apple Inc',
          exchange: 'NASDAQ',
        }),
      } as any)
      .mockReturnValueOnce({
        json: vi.fn().mockResolvedValue({
          statistics: {
            pe_ratio: '28.5',
            market_cap: '2800000000000',
          },
        }),
      } as any)

    const provider = createTwelveDataProvider('test-key', 'https://api.twelvedata.com', {
      rateLimitMinTime: 0,
    })
    const result = await provider.fetchFundamentals!('AAPL') as FundamentalsResult

    expect(result.symbol).toBe('AAPL')
    expect(result['name']).toBe('Apple Inc')
    expect(result['exchange']).toBe('NASDAQ')
    expect((result['statistics'] as any)['pe_ratio']).toBe('28.5')
    expect(result.source).toBe('twelvedata')
  })

  it('fetchBalanceSheet maps fiscal_date to fiscalDateEnding', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        balance_sheet: [
          {
            fiscal_date: '2026-03-31',
            total_assets: '500000000',
            total_liabilities: '200000000',
          },
        ],
      }),
    } as any)

    const provider = createTwelveDataProvider('test-key', 'https://api.twelvedata.com', {
      rateLimitMinTime: 0,
    })
    const result = await provider.fetchBalanceSheet!('AAPL', 'quarterly') as FinancialStatement

    expect(result.symbol).toBe('AAPL')
    expect(result.freq).toBe('quarterly')
    expect(result.reports).toHaveLength(1)
    expect(result.reports[0].fiscalDateEnding).toBe('2026-03-31')
    expect(result.source).toBe('twelvedata')
  })

  it('fetchCashFlow maps fiscal_date to fiscalDateEnding', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        cash_flow: [
          {
            fiscal_date: '2025-12-31',
            operating_cash_flow: '100000000',
          },
        ],
      }),
    } as any)

    const provider = createTwelveDataProvider('test-key', 'https://api.twelvedata.com', {
      rateLimitMinTime: 0,
    })
    const result = await provider.fetchCashFlow!('AAPL', 'annual') as FinancialStatement

    expect(result.symbol).toBe('AAPL')
    expect(result.freq).toBe('annual')
    expect(result.reports).toHaveLength(1)
    expect(result.reports[0].fiscalDateEnding).toBe('2025-12-31')
    expect(result.source).toBe('twelvedata')
  })

  it('fetchIncomeStatement maps fiscal_date to fiscalDateEnding', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        income_statement: [
          {
            fiscal_date: '2026-03-31',
            revenue: '95000000000',
            net_income: '24000000000',
          },
        ],
      }),
    } as any)

    const provider = createTwelveDataProvider('test-key', 'https://api.twelvedata.com', {
      rateLimitMinTime: 0,
    })
    const result = await provider.fetchIncomeStatement!('AAPL', 'quarterly') as FinancialStatement

    expect(result.symbol).toBe('AAPL')
    expect(result.freq).toBe('quarterly')
    expect(result.reports).toHaveLength(1)
    expect(result.reports[0].fiscalDateEnding).toBe('2026-03-31')
    expect(result.source).toBe('twelvedata')
  })

  it('fetchInsiderTransactions maps full_name to insider and transaction_date to date', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        insider_transactions: [
          {
            full_name: 'Tim Cook',
            transaction_date: '2026-04-01',
            transaction_type: 'S',
            shares: 10000,
            value: 1750000,
          },
        ],
      }),
    } as any)

    const provider = createTwelveDataProvider('test-key', 'https://api.twelvedata.com', {
      rateLimitMinTime: 0,
    })
    const result = await provider.fetchInsiderTransactions!('AAPL') as InsiderTransaction[]

    expect(result).toHaveLength(1)
    expect(result[0].insider).toBe('Tim Cook')
    expect(result[0].date).toBe('2026-04-01')
    expect(result[0].transactionType).toBe('S')
    expect(result[0].shares).toBe(10000)
    expect(result[0].value).toBe(1750000)
    expect(result[0].title).toBe('')
    expect(result[0].source).toBe('twelvedata')
  })

  it('fetchAnalystRatings maps recommendations array to AnalystRating[]', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        recommendations: [
          { period: '2026-04-01', buy: 20, hold: 5, sell: 2, strongBuy: 8, strongSell: 1 },
        ],
      }),
    } as any)

    const provider = createTwelveDataProvider('test-key', 'https://api.twelvedata.com', {
      rateLimitMinTime: 0,
    })
    const result = await provider.fetchAnalystRatings!('AAPL') as AnalystRating[]

    expect(result).toHaveLength(1)
    expect(result[0].period).toBe('2026-04-01')
    expect(result[0].buy).toBe(20)
    expect(result[0].hold).toBe(5)
    expect(result[0].sell).toBe(2)
    expect(result[0].strongBuy).toBe(8)
    expect(result[0].strongSell).toBe(1)
    expect(result[0].source).toBe('twelvedata')
  })

  it('fetchPriceTarget maps high/low/median/average to PriceTarget shape', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        high: 220, low: 150, median: 185, average: 190,
      }),
    } as any)

    const provider = createTwelveDataProvider('test-key', 'https://api.twelvedata.com', {
      rateLimitMinTime: 0,
    })
    const result = await provider.fetchPriceTarget!('AAPL') as PriceTarget

    expect(result.symbol).toBe('AAPL')
    expect(result.targetHigh).toBe(220)
    expect(result.targetLow).toBe(150)
    expect(result.targetMedian).toBe(185)
    expect(result.targetMean).toBe(190)
    expect(result.source).toBe('twelvedata')
  })

  it('fetchEpsEstimates maps earning_estimate array to EpsEstimate[]', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        earning_estimate: [
          { date: '2026-06-30', epsAvg: 1.52, epsHigh: 1.65, epsLow: 1.40, numberAnalysts: 30 },
        ],
      }),
    } as any)

    const provider = createTwelveDataProvider('test-key', 'https://api.twelvedata.com', {
      rateLimitMinTime: 0,
    })
    const result = await provider.fetchEpsEstimates!('AAPL') as EpsEstimate[]

    expect(result).toHaveLength(1)
    expect(result[0].period).toBe('2026-06-30')
    expect(result[0].epsAvg).toBe(1.52)
    expect(result[0].epsHigh).toBe(1.65)
    expect(result[0].epsLow).toBe(1.40)
    expect(result[0].numberAnalysts).toBe(30)
    expect(result[0].source).toBe('twelvedata')
  })

  it('fetchEarnings maps earnings array and computes surprise values', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        earnings: [
          { date: '2026-03-31', eps_actual: 1.58, eps_estimate: 1.52 },
        ],
      }),
    } as any)

    const provider = createTwelveDataProvider('test-key', 'https://api.twelvedata.com', {
      rateLimitMinTime: 0,
    })
    const result = await provider.fetchEarnings!('AAPL') as EarningsResult[]

    expect(result).toHaveLength(1)
    expect(result[0].date).toBe('2026-03-31')
    expect(result[0].epsActual).toBe(1.58)
    expect(result[0].epsEstimate).toBe(1.52)
    expect(result[0].surprise).toBeCloseTo(0.06, 5)
    expect(result[0].surprisePercent).toBeCloseTo((0.06 / 1.52) * 100, 3)
    expect(result[0].source).toBe('twelvedata')
  })

  it('fetchEarningsCalendar uses symbol param and maps to EarningsEvent[]', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        earnings: [
          { symbol: 'AAPL', date: '2026-07-25', eps_estimate: 1.55, revenue_estimate: 95000000000 },
        ],
      }),
    } as any)

    const provider = createTwelveDataProvider('test-key', 'https://api.twelvedata.com', {
      rateLimitMinTime: 0,
    })
    const result = await provider.fetchEarningsCalendar!(undefined, undefined, 'AAPL') as EarningsEvent[]

    expect(ky.get).toHaveBeenCalledWith(
      'https://api.twelvedata.com/earnings_calendar',
      expect.objectContaining({
        searchParams: expect.objectContaining({ symbol: 'AAPL', apikey: 'test-key' }),
      }),
    )
    expect(result).toHaveLength(1)
    expect(result[0].symbol).toBe('AAPL')
    expect(result[0].date).toBe('2026-07-25')
    expect(result[0].epsEstimate).toBe(1.55)
    expect(result[0].revenueEstimate).toBe(95000000000)
    expect(result[0].source).toBe('twelvedata')
  })

  it('fetchEarningsCalendar passes from/to as start_date/end_date', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({ earnings: [] }),
    } as any)

    const provider = createTwelveDataProvider('test-key', 'https://api.twelvedata.com', { rateLimitMinTime: 0 })
    await provider.fetchEarningsCalendar!('2026-04-01', '2026-04-30', 'AAPL')

    expect(ky.get).toHaveBeenCalledWith(
      'https://api.twelvedata.com/earnings_calendar',
      expect.objectContaining({
        searchParams: expect.objectContaining({ symbol: 'AAPL', start_date: '2026-04-01', end_date: '2026-04-30' }),
      }),
    )
  })

  it('fetchDividends maps payment_date to exDate', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        dividends: [
          { payment_date: '2026-02-10', amount: 0.25 },
        ],
      }),
    } as any)

    const provider = createTwelveDataProvider('test-key', 'https://api.twelvedata.com', {
      rateLimitMinTime: 0,
    })
    const result = await provider.fetchDividends!('AAPL') as DividendRecord[]

    expect(result).toHaveLength(1)
    expect(result[0].exDate).toBe('2026-02-10')
    expect(result[0].amount).toBe(0.25)
    expect(result[0].source).toBe('twelvedata')
  })

  it('fetchDividends passes from/to as start_date/end_date', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({ dividends: [] }),
    } as any)

    const provider = createTwelveDataProvider('test-key', 'https://api.twelvedata.com', { rateLimitMinTime: 0 })
    await provider.fetchDividends!('AAPL', '2025-01-01', '2025-12-31')

    expect(ky.get).toHaveBeenCalledWith(
      'https://api.twelvedata.com/dividends',
      expect.objectContaining({
        searchParams: expect.objectContaining({ symbol: 'AAPL', start_date: '2025-01-01', end_date: '2025-12-31' }),
      }),
    )
  })

  it('fetchSplits parses ratio string into fromFactor and toFactor', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        splits: [
          { date: '2025-08-01', ratio: '4:1' },
        ],
      }),
    } as any)

    const provider = createTwelveDataProvider('test-key', 'https://api.twelvedata.com', {
      rateLimitMinTime: 0,
    })
    const result = await provider.fetchSplits!('AAPL') as SplitRecord[]

    expect(result).toHaveLength(1)
    expect(result[0].date).toBe('2025-08-01')
    expect(result[0].toFactor).toBe(4)
    expect(result[0].fromFactor).toBe(1)
    expect(result[0].source).toBe('twelvedata')
  })

  it('fetchSplits passes from/to as start_date/end_date', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({ splits: [] }),
    } as any)

    const provider = createTwelveDataProvider('test-key', 'https://api.twelvedata.com', { rateLimitMinTime: 0 })
    await provider.fetchSplits!('AAPL', '2024-01-01', '2025-12-31')

    expect(ky.get).toHaveBeenCalledWith(
      'https://api.twelvedata.com/splits',
      expect.objectContaining({
        searchParams: expect.objectContaining({ symbol: 'AAPL', start_date: '2024-01-01', end_date: '2025-12-31' }),
      }),
    )
  })

  it('fetchForexQuote maps exchange_rate response to ForexQuote', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        symbol: 'EUR/USD',
        rate: 1.085,
        timestamp: 1712836800,
      }),
    } as any)

    const provider = createTwelveDataProvider('test-key', 'https://api.twelvedata.com', {
      rateLimitMinTime: 0,
    })
    const result = await provider.fetchForexQuote!('EUR/USD') as ForexQuote

    expect(result.pair).toBe('EUR/USD')
    expect(result.rate).toBe(1.085)
    expect(result.source).toBe('twelvedata')
  })

  it('fetchForexOHLCV maps time_series response to OHLCVBar[]', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        values: [
          {
            datetime: '2026-04-11',
            open: '1.080',
            high: '1.090',
            low: '1.078',
            close: '1.085',
            volume: '0',
          },
        ],
      }),
    } as any)

    const provider = createTwelveDataProvider('test-key', 'https://api.twelvedata.com', {
      rateLimitMinTime: 0,
    })
    const result = await provider.fetchForexOHLCV!('EUR/USD', '2026-04-01', '2026-04-11')

    expect(result).toHaveLength(1)
    const bar = result[0] as OHLCVBar
    expect(bar.date).toBe('2026-04-11')
    expect(bar.open).toBe(1.080)
    expect(bar.close).toBe(1.085)
    expect(bar.source).toBe('twelvedata')
  })

  it('fetchCryptoQuote maps exchange_rate response price from rate', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        symbol: 'BTC/USD',
        rate: 62500.0,
        timestamp: 1712836800,
      }),
    } as any)

    const provider = createTwelveDataProvider('test-key', 'https://api.twelvedata.com', {
      rateLimitMinTime: 0,
    })
    const result = await provider.fetchCryptoQuote!('BTC/USD') as CryptoQuote

    expect(result.pair).toBe('BTC/USD')
    expect(result.price).toBe(62500.0)
    expect(result.source).toBe('twelvedata')
  })

  it('fetchCryptoOHLCV maps time_series response to OHLCVBar[]', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        values: [
          {
            datetime: '2026-04-11',
            open: '62000.0',
            high: '63000.0',
            low: '61500.0',
            close: '62500.0',
            volume: '5000',
          },
        ],
      }),
    } as any)

    const provider = createTwelveDataProvider('test-key', 'https://api.twelvedata.com', {
      rateLimitMinTime: 0,
    })
    const result = await provider.fetchCryptoOHLCV!('BTC/USD', '2026-04-01', '2026-04-11')

    expect(result).toHaveLength(1)
    const bar = result[0] as OHLCVBar
    expect(bar.date).toBe('2026-04-11')
    expect(bar.close).toBe(62500.0)
    expect(bar.source).toBe('twelvedata')
  })

  it('fetchCommodityQuote maps quote response close to price', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        symbol: 'GCUSD',
        close: '2350.50',
        change: '15.00',
        percent_change: '0.64',
        datetime: '2026-04-12',
      }),
    } as any)

    const provider = createTwelveDataProvider('test-key', 'https://api.twelvedata.com', {
      rateLimitMinTime: 0,
    })
    const result = await provider.fetchCommodityQuote!('GCUSD') as CommodityQuote

    expect(result.symbol).toBe('GCUSD')
    expect(result.price).toBe(2350.5)
    expect(result.change).toBe(15.0)
    expect(result.changePercent).toBe(0.64)
    expect(result.source).toBe('twelvedata')
  })

  it('fetchCommodityOHLCV maps time_series response to OHLCVBar[]', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        values: [
          {
            datetime: '2026-04-12',
            open: '2340.0',
            high: '2360.0',
            low: '2335.0',
            close: '2350.5',
            volume: '200000',
          },
        ],
      }),
    } as any)

    const provider = createTwelveDataProvider('test-key', 'https://api.twelvedata.com', {
      rateLimitMinTime: 0,
    })
    const result = await provider.fetchCommodityOHLCV!('GCUSD', '2026-04-01', '2026-04-12')

    expect(result).toHaveLength(1)
    const bar = result[0] as OHLCVBar
    expect(bar.date).toBe('2026-04-12')
    expect(bar.close).toBe(2350.5)
    expect(bar.source).toBe('twelvedata')
  })

  it('fetchETFProfile maps etf/all_data response to ETFProfile', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        symbol: 'SPY',
        name: 'SPDR S&P 500',
        expense_ratio: 0.0945,
        total_assets: 500000000000,
      }),
    } as any)

    const provider = createTwelveDataProvider('test-key', 'https://api.twelvedata.com', {
      rateLimitMinTime: 0,
    })
    const result = await provider.fetchETFProfile!('SPY') as ETFProfile

    expect(result.symbol).toBe('SPY')
    expect(result.name).toBe('SPDR S&P 500')
    expect(result.expenseRatio).toBe(0.0945)
    expect(result.aum).toBe(500000000000)
    expect(result.source).toBe('twelvedata')
  })

  it('fetchETFHoldings maps composition array to ETFHolding[]', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        composition: [
          { symbol: 'AAPL', name: 'Apple Inc', weight: 7.2, shares: 170000000 },
        ],
      }),
    } as any)

    const provider = createTwelveDataProvider('test-key', 'https://api.twelvedata.com', {
      rateLimitMinTime: 0,
    })
    const result = await provider.fetchETFHoldings!('SPY') as ETFHolding[]

    expect(result).toHaveLength(1)
    expect(result[0].symbol).toBe('AAPL')
    expect(result[0].name).toBe('Apple Inc')
    expect(result[0].weight).toBe(7.2)
    expect(result[0].shares).toBe(170000000)
    expect(result[0].source).toBe('twelvedata')
  })
})

describe('TwelveDataProvider.fetchTechnicalIndicator', () => {
  it('returns parsed SMA indicator results', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        values: [
          { datetime: '2026-04-11', sma: '182.50' },
          { datetime: '2026-04-10', sma: '181.30' },
        ],
      }),
    } as any)
    const provider = createTwelveDataProvider('test-key', 'https://api.twelvedata.com', { rateLimitMinTime: 0 })
    const result = await provider.fetchTechnicalIndicator!('AAPL', 'sma', 20)
    expect(result).toHaveLength(2)
    expect(result[0].date).toBe('2026-04-10')
    expect(result[1].date).toBe('2026-04-11')
    expect(result[0].value).toBe(181.3)
    expect(result[0].source).toBe('twelvedata')
  })
})

describe('TwelveDataProvider.fetchInstitutionalHolders', () => {
  it('returns parsed holders', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        institutional_holders: [
          { entity_name: 'Vanguard Group', shares: 1200000, date_reported: '2026-03-31', change: 50000, value: 219000000 },
        ],
      }),
    } as any)
    const provider = createTwelveDataProvider('test-key', 'https://api.twelvedata.com', { rateLimitMinTime: 0 })
    const result = await provider.fetchInstitutionalHolders!('AAPL')
    expect(result).toHaveLength(1)
    expect(result[0].holder).toBe('Vanguard Group')
    expect(result[0].shares).toBe(1200000)
    expect(result[0].dateReported).toBe('2026-03-31')
    expect(result[0].source).toBe('twelvedata')
  })
})
