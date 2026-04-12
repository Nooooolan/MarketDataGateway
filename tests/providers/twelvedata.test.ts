import { vi, describe, it, expect, beforeEach } from 'vitest'

vi.mock('ky')
import ky from 'ky'

import { createTwelveDataProvider } from '../../src/providers/twelvedata.js'
import type { OHLCVBar, FundamentalsResult, FinancialStatement, InsiderTransaction, NewsItem } from '../../src/providers/base.js'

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
})
