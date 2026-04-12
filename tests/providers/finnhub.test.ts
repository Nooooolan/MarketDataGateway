import { vi, describe, it, expect, beforeEach } from 'vitest'

vi.mock('ky')
import ky from 'ky'

import { createFinnhubProvider } from '../../src/providers/finnhub.js'
import type { OHLCVBar, FundamentalsResult, FinancialStatement, InsiderTransaction, NewsItem } from '../../src/providers/base.js'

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
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue([
        {
          headline: 'Global headline',
          url: 'https://example.com/global',
          datetime: 1712836800,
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
})
