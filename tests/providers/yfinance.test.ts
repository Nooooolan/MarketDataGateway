import { vi, describe, it, expect, beforeEach } from 'vitest'

// vi.hoisted ensures mockYF is created before vi.mock factory runs (mock hoisting order)
const mockYF = vi.hoisted(() => ({
  quote: vi.fn(),
  historical: vi.fn(),
  quoteSummary: vi.fn(),
  fundamentalsTimeSeries: vi.fn(),
  search: vi.fn(),
}))

vi.mock('yahoo-finance2', () => ({
  default: vi.fn(() => mockYF),
}))

import { createYFinanceProvider } from '../../src/providers/yfinance.js'

beforeEach(() => {
  mockYF.quote.mockReset()
  mockYF.historical.mockReset()
  mockYF.quoteSummary.mockReset()
  mockYF.fundamentalsTimeSeries.mockReset()
  mockYF.search.mockReset()
})

describe('YFinanceProvider.fetchQuote', () => {
  it('maps quote response to QuoteResult', async () => {
    mockYF.quote.mockResolvedValue({
      regularMarketPrice: 150.25,
      regularMarketChange: 2.50,
      regularMarketChangePercent: 1.69,
      regularMarketTime: new Date('2026-04-11T20:00:00Z'),
    })

    const provider = createYFinanceProvider()
    const result = await provider.fetchQuote!('AAPL')

    expect(result).toEqual({
      symbol: 'AAPL',
      price: 150.25,
      change: 2.50,
      changePercent: 1.69,
      timestamp: '2026-04-11T20:00:00.000Z',
      source: 'yfinance',
    })
  })
})

describe('YFinanceProvider.fetchOHLCV', () => {
  it('uses adjClose as close and applies adjustment factor to open/high/low', async () => {
    mockYF.historical.mockResolvedValue([
      {
        date: new Date('2026-04-11'),
        open: 100,
        high: 105,
        low: 99,
        close: 103,
        adjClose: 102.5,
        volume: 5000000,
      },
    ])

    const provider = createYFinanceProvider()
    const result = await provider.fetchOHLCV!('AAPL', '2026-04-10', '2026-04-11')

    expect(result[0].date).toBe('2026-04-11')
    expect(result[0].close).toBeCloseTo(102.5, 2)
    const adjFactor = 102.5 / 103
    expect(result[0].open).toBeCloseTo(100 * adjFactor, 2)
    expect(result[0].high).toBeCloseTo(105 * adjFactor, 2)
    expect(result[0].low).toBeCloseTo(99 * adjFactor, 2)
    expect(result[0].volume).toBe(5000000)
    expect(result[0].source).toBe('yfinance')
  })

  it('passes period1 and period2 to yahooFinance.historical', async () => {
    mockYF.historical.mockResolvedValue([])
    const provider = createYFinanceProvider()
    await provider.fetchOHLCV!('AAPL', '2026-04-01', '2026-04-12')
    expect(mockYF.historical).toHaveBeenCalledWith('AAPL', {
      period1: '2026-04-01',
      period2: '2026-04-12',
    })
  })
})

describe('YFinanceProvider.fetchFundamentals', () => {
  it('flattens quoteSummary modules into a single object', async () => {
    mockYF.quoteSummary.mockResolvedValue({
      summaryDetail: { trailingPE: 28.5, dividendYield: 0.005 },
      financialData: { totalRevenue: { raw: 394000000000, fmt: '394B' } },
      defaultKeyStatistics: { beta: 1.23 },
    })

    const provider = createYFinanceProvider()
    const result = await provider.fetchFundamentals!('AAPL')

    expect(result.symbol).toBe('AAPL')
    expect(result['trailingPE']).toBe(28.5)
    expect(result['totalRevenue']).toBe(394000000000) // raw extracted
    expect(result['beta']).toBe(1.23)
    expect(result.source).toBe('yfinance')
  })
})

describe('YFinanceProvider.fetchBalanceSheet', () => {
  it('returns quarterly statements from fundamentalsTimeSeries filtered by currDate', async () => {
    mockYF.fundamentalsTimeSeries.mockResolvedValue([
      {
        TYPE: 'BALANCE_SHEET',
        date: new Date('2026-01-31'),
        periodType: '3M',
        totalAssets: 500000000,
        totalLiab: 300000000,
      },
      {
        TYPE: 'BALANCE_SHEET',
        date: new Date('2026-04-30'), // future — should be filtered
        periodType: '3M',
        totalAssets: 520000000,
        totalLiab: 310000000,
      },
    ])

    const provider = createYFinanceProvider()
    const result = await provider.fetchBalanceSheet!('AAPL', 'quarterly', '2026-04-12')

    expect(result.freq).toBe('quarterly')
    expect(result.reports).toHaveLength(1)
    expect(result.reports[0].fiscalDateEnding).toBe('2026-01-31')
    expect(result.reports[0]['totalAssets']).toBe(500000000)
    expect(result.reports[0]).not.toHaveProperty('TYPE')
    expect(result.reports[0]).not.toHaveProperty('periodType')
    expect(result.source).toBe('yfinance')
  })
})

describe('YFinanceProvider.fetchCashFlow', () => {
  it('returns cash flow from fundamentalsTimeSeries', async () => {
    mockYF.fundamentalsTimeSeries.mockResolvedValue([
      {
        TYPE: 'CASH_FLOW',
        date: new Date('2026-01-31'),
        periodType: '3M',
        netIncome: 24780000000,
        operatingCashFlow: 30000000000,
      },
    ])

    const provider = createYFinanceProvider()
    const result = await provider.fetchCashFlow!('AAPL', 'quarterly')

    expect(result.reports).toHaveLength(1)
    expect(result.reports[0]['netIncome']).toBe(24780000000)
    expect(result.reports[0]).not.toHaveProperty('TYPE')
  })
})

describe('YFinanceProvider.fetchIncomeStatement', () => {
  it('uses financials module for income statement', async () => {
    mockYF.fundamentalsTimeSeries.mockResolvedValue([
      {
        TYPE: 'FINANCIALS',
        date: new Date('2026-01-31'),
        periodType: '3M',
        totalRevenue: 120000000000,
        netIncome: 24780000000,
      },
    ])

    const provider = createYFinanceProvider()
    const result = await provider.fetchIncomeStatement!('AAPL', 'quarterly')

    expect(result.reports).toHaveLength(1)
    expect(result.reports[0]['totalRevenue']).toBe(120000000000)
    expect(mockYF.fundamentalsTimeSeries).toHaveBeenCalledWith(
      'AAPL',
      expect.objectContaining({ module: 'financials' }),
    )
  })
})
