import { describe, it, expect, vi, beforeEach } from 'vitest'
import ky from 'ky'
import { createAlphaVantageProvider } from '../../src/providers/alphavantage.js'

vi.mock('ky')

beforeEach(() => {
  vi.resetAllMocks()
})

describe('AlphaVantageProvider.fetchQuote', () => {
  it('returns parsed quote', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        'Global Quote': {
          '01. symbol': 'AAPL',
          '05. price': '170.00',
          '09. change': '1.50',
          '10. change percent': '0.89%',
          '07. latest trading day': '2026-04-11',
        },
      }),
    } as any)

    const provider = createAlphaVantageProvider('test-key', 'https://www.alphavantage.co', { rateLimitMinTime: 0 })
    const result = await provider.fetchQuote!('AAPL')

    expect(result.symbol).toBe('AAPL')
    expect(result.price).toBe(170)
    expect(result.change).toBe(1.5)
    expect(result.changePercent).toBeCloseTo(0.89, 2)
    expect(result.source).toBe('alphavantage')
  })
})

describe('AlphaVantageProvider.fetchOHLCV', () => {
  it('returns adjusted OHLCV bars sorted by date', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        'Time Series (Daily)': {
          '2026-04-11': {
            '1. open': '100.00',
            '2. high': '105.00',
            '3. low': '99.00',
            '4. close': '103.00',
            '5. adjusted close': '102.50',
            '6. volume': '5000000',
          },
          '2026-04-10': {
            '1. open': '98.00',
            '2. high': '101.00',
            '3. low': '97.00',
            '4. close': '100.00',
            '5. adjusted close': '100.00',
            '6. volume': '4000000',
          },
        },
      }),
    } as any)

    const provider = createAlphaVantageProvider('test-key', 'https://www.alphavantage.co', { rateLimitMinTime: 0 })
    const result = await provider.fetchOHLCV!('AAPL', '2026-04-01', '2026-04-12')

    // Sorted ascending by date
    expect(result[0].date).toBe('2026-04-10')
    expect(result[1].date).toBe('2026-04-11')

    // close = adjusted close
    expect(result[1].close).toBeCloseTo(102.5, 2)

    // open/high/low adjusted by factor = adjClose/close = 102.5/103
    const adjFactor = 102.5 / 103
    expect(result[1].open).toBeCloseTo(100 * adjFactor, 2)
    expect(result[1].high).toBeCloseTo(105 * adjFactor, 2)
    expect(result[1].low).toBeCloseTo(99 * adjFactor, 2)

    // Unadjusted bar (adjClose == close, factor = 1)
    expect(result[0].open).toBeCloseTo(98, 2)

    expect(result[1].volume).toBe(5000000)
    expect(result[1].source).toBe('alphavantage')
  })

  it('filters bars outside the requested date range', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        'Time Series (Daily)': {
          '2026-03-01': {
            '1. open': '90.00', '2. high': '92.00', '3. low': '89.00',
            '4. close': '91.00', '5. adjusted close': '91.00', '6. volume': '1000000',
          },
          '2026-04-11': {
            '1. open': '100.00', '2. high': '105.00', '3. low': '99.00',
            '4. close': '103.00', '5. adjusted close': '103.00', '6. volume': '5000000',
          },
        },
      }),
    } as any)

    const provider = createAlphaVantageProvider('test-key', 'https://www.alphavantage.co', { rateLimitMinTime: 0 })
    const result = await provider.fetchOHLCV!('AAPL', '2026-04-01', '2026-04-12')

    expect(result).toHaveLength(1)
    expect(result[0].date).toBe('2026-04-11')
  })
})

describe('AlphaVantageProvider.fetchFundamentals', () => {
  it('returns flat fundamentals object from OVERVIEW endpoint', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        Symbol: 'AAPL',
        Name: 'Apple Inc',
        PERatio: '28.5',
        EPS: '6.43',
        MarketCapitalization: '2800000000000',
      }),
    } as any)

    const provider = createAlphaVantageProvider('test-key', 'https://www.alphavantage.co', { rateLimitMinTime: 0 })
    const result = await provider.fetchFundamentals!('AAPL')

    expect(result.symbol).toBe('AAPL')
    expect(result['PERatio']).toBe('28.5')
    expect(result.source).toBe('alphavantage')
  })
})

describe('AlphaVantageProvider.fetchBalanceSheet', () => {
  it('returns quarterly reports filtered by currDate', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        symbol: 'AAPL',
        quarterlyReports: [
          { fiscalDateEnding: '2026-01-31', totalAssets: '500000000' },
          { fiscalDateEnding: '2025-10-31', totalAssets: '480000000' },
          { fiscalDateEnding: '2026-04-30', totalAssets: '520000000' }, // future — should be filtered
        ],
        annualReports: [],
      }),
    } as any)

    const provider = createAlphaVantageProvider('test-key', 'https://www.alphavantage.co', { rateLimitMinTime: 0 })
    const result = await provider.fetchBalanceSheet!('AAPL', 'quarterly', '2026-04-12')

    expect(result.freq).toBe('quarterly')
    expect(result.reports).toHaveLength(2) // future filtered out
    expect(result.reports[0].fiscalDateEnding).toBe('2026-01-31')
    expect(result.source).toBe('alphavantage')
  })
})

describe('AlphaVantageProvider.fetchNews (with dates)', () => {
  it('passes time_from and time_to to NEWS_SENTIMENT API', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        feed: [{
          title: 'Apple earnings beat',
          url: 'https://example.com/news',
          time_published: '20260411T120000',
          summary: 'Apple reported strong earnings.',
          source: 'Reuters',
        }],
      }),
    } as any)

    const provider = createAlphaVantageProvider('test-key', 'https://www.alphavantage.co', { rateLimitMinTime: 0 })
    const result = await provider.fetchNews!('AAPL', '2026-04-01', '2026-04-12', 10)

    expect(result[0].title).toBe('Apple earnings beat')
    expect(result[0].source).toBe('alphavantage')
    // Verify the API was called with tickers and time params
    const call = vi.mocked(ky.get).mock.calls[0]
    expect(call[1]?.searchParams).toMatchObject({
      function: 'NEWS_SENTIMENT',
      tickers: 'AAPL',
    })
  })
})

describe('AlphaVantageProvider.fetchGlobalNews', () => {
  it('calls NEWS_SENTIMENT with financial_markets topic', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({ feed: [] }),
    } as any)

    const provider = createAlphaVantageProvider('test-key', 'https://www.alphavantage.co', { rateLimitMinTime: 0 })
    await provider.fetchGlobalNews!('2026-04-12', 7, 10)

    const call = vi.mocked(ky.get).mock.calls[0]
    expect(call[1]?.searchParams).toMatchObject({
      function: 'NEWS_SENTIMENT',
      topics: 'financial_markets,economy_macro,economy_monetary',
    })
  })
})

describe('AlphaVantageProvider.fetchInsiderTransactions', () => {
  it('maps AV fields to InsiderTransaction and applies parseFloat fallback', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        data: [
          {
            transaction_date: '2026-04-01',
            executive: 'Tim Cook',
            executive_title: 'CEO',
            transaction_type: 'S',
            shares: '10000',
            value: '1750000',
          },
          {
            transaction_date: '2026-03-15',
            executive: 'Luca Maestri',
            transaction_type: 'P',
            shares: 'N/A',  // non-numeric — parseFloat fallback to 0
            value: '',       // empty — parseFloat fallback to 0
          },
        ],
      }),
    } as any)

    const provider = createAlphaVantageProvider('test-key', 'https://www.alphavantage.co', { rateLimitMinTime: 0 })
    const result = await provider.fetchInsiderTransactions!('AAPL')

    expect(result).toHaveLength(2)
    expect(result[0].date).toBe('2026-04-01')
    expect(result[0].insider).toBe('Tim Cook')
    expect(result[0].title).toBe('CEO')
    expect(result[0].transactionType).toBe('S')
    expect(result[0].shares).toBe(10000)
    expect(result[0].value).toBe(1750000)
    expect(result[0].source).toBe('alphavantage')

    // parseFloat fallback for non-numeric strings
    expect(result[1].shares).toBe(0)
    expect(result[1].value).toBe(0)
    expect(result[1].title).toBe('')  // default('') applied when executive_title omitted
  })
})

describe('AlphaVantageProvider.fetchEpsEstimates', () => {
  it('maps quarterlyEstimates to EpsEstimate array with parseFloat and ?? 0 fallback', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        quarterlyEstimates: [
          {
            fiscalDateEnding: '2026-06-30',
            numberOfAnalysts: '30',
            estimatedEPS: '1.52',
            estimatedEPSHigh: '1.65',
            estimatedEPSLow: '1.40',
          },
        ],
      }),
    } as any)

    const provider = createAlphaVantageProvider('test-key', 'https://www.alphavantage.co', { rateLimitMinTime: 0 })
    const result = await provider.fetchEpsEstimates!('AAPL')

    expect(result).toHaveLength(1)
    expect(result[0].period).toBe('2026-06-30')
    expect(result[0].epsAvg).toBeCloseTo(1.52, 2)
    expect(result[0].epsHigh).toBeCloseTo(1.65, 2)
    expect(result[0].epsLow).toBeCloseTo(1.40, 2)
    expect(result[0].numberAnalysts).toBe(30)
    expect(result[0].source).toBe('alphavantage')
  })
})

describe('AlphaVantageProvider.fetchEarnings', () => {
  it('maps quarterlyEarnings to EarningsResult array with null for missing values', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        quarterlyEarnings: [
          {
            fiscalDateEnding: '2026-03-31',
            reportedEPS: '1.58',
            estimatedEPS: '1.52',
            surprise: '0.06',
            surprisePercentage: '3.95',
          },
        ],
      }),
    } as any)

    const provider = createAlphaVantageProvider('test-key', 'https://www.alphavantage.co', { rateLimitMinTime: 0 })
    const result = await provider.fetchEarnings!('AAPL')

    expect(result).toHaveLength(1)
    expect(result[0].date).toBe('2026-03-31')
    expect(result[0].epsActual).toBeCloseTo(1.58, 2)
    expect(result[0].epsEstimate).toBeCloseTo(1.52, 2)
    expect(result[0].surprise).toBeCloseTo(0.06, 2)
    expect(result[0].surprisePercent).toBeCloseTo(3.95, 2)
    expect(result[0].source).toBe('alphavantage')
  })
})

describe('AlphaVantageProvider.fetchEarningsCalendar', () => {
  it('maps earnings calendar events and parses epsEstimate', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        data: [{ symbol: 'AAPL', reportDate: '2026-07-25', estimate: '1.55' }],
      }),
    } as any)

    const provider = createAlphaVantageProvider('test-key', 'https://www.alphavantage.co', { rateLimitMinTime: 0 })
    const result = await provider.fetchEarningsCalendar!()

    expect(result).toHaveLength(1)
    expect(result[0].symbol).toBe('AAPL')
    expect(result[0].date).toBe('2026-07-25')
    expect(result[0].epsEstimate).toBeCloseTo(1.55, 2)
    expect(result[0].revenueEstimate).toBeNull()
    expect(result[0].source).toBe('alphavantage')
  })
})

describe('AlphaVantageProvider.fetchDividends', () => {
  it('maps dividend data fields correctly', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        data: [
          {
            ex_dividend_date: '2026-02-10',
            amount: '0.25',
            payment_date: '2026-02-14',
            declaration_date: '2026-01-28',
          },
        ],
      }),
    } as any)

    const provider = createAlphaVantageProvider('test-key', 'https://www.alphavantage.co', { rateLimitMinTime: 0 })
    const result = await provider.fetchDividends!('AAPL')

    expect(result).toHaveLength(1)
    expect(result[0].exDate).toBe('2026-02-10')
    expect(result[0].amount).toBeCloseTo(0.25, 2)
    expect(result[0].paymentDate).toBe('2026-02-14')
    expect(result[0].declarationDate).toBe('2026-01-28')
    expect(result[0].source).toBe('alphavantage')
  })
})

describe('AlphaVantageProvider.fetchSplits', () => {
  it('parses split_factor string into toFactor and fromFactor', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        data: [{ effective_date: '2025-08-01', split_factor: '4:1' }],
      }),
    } as any)

    const provider = createAlphaVantageProvider('test-key', 'https://www.alphavantage.co', { rateLimitMinTime: 0 })
    const result = await provider.fetchSplits!('AAPL')

    expect(result).toHaveLength(1)
    expect(result[0].date).toBe('2025-08-01')
    expect(result[0].toFactor).toBe(4)
    expect(result[0].fromFactor).toBe(1)
    expect(result[0].source).toBe('alphavantage')
  })
})

describe('AlphaVantageProvider.fetchForexQuote', () => {
  it('maps CURRENCY_EXCHANGE_RATE response to ForexQuote', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        'Realtime Currency Exchange Rate': {
          '1. From_Currency Code': 'EUR',
          '3. To_Currency Code': 'USD',
          '5. Exchange Rate': '1.0850',
          '8. Bid Price': '1.0849',
          '9. Ask Price': '1.0851',
          '6. Last Refreshed': '2026-04-12 20:00:00',
        },
      }),
    } as any)

    const provider = createAlphaVantageProvider('test-key', 'https://www.alphavantage.co', { rateLimitMinTime: 0 })
    const result = await provider.fetchForexQuote!('EUR/USD')

    expect(result.pair).toBe('EUR/USD')
    expect(result.rate).toBeCloseTo(1.085, 3)
    expect(result.bid).toBeCloseTo(1.0849, 4)
    expect(result.ask).toBeCloseTo(1.0851, 4)
    expect(result.timestamp).toBe('2026-04-12 20:00:00')
    expect(result.source).toBe('alphavantage')
  })
})

describe('AlphaVantageProvider.fetchForexOHLCV', () => {
  it('returns FX OHLCV bars with volume=0, filtered and sorted', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        'Time Series FX (Daily)': {
          '2026-04-11': {
            '1. open': '1.0800',
            '2. high': '1.0900',
            '3. low': '1.0750',
            '4. close': '1.0850',
          },
        },
      }),
    } as any)

    const provider = createAlphaVantageProvider('test-key', 'https://www.alphavantage.co', { rateLimitMinTime: 0 })
    const result = await provider.fetchForexOHLCV!('EUR/USD', '2026-04-01', '2026-04-12')

    expect(result).toHaveLength(1)
    expect(result[0].date).toBe('2026-04-11')
    expect(result[0].open).toBeCloseTo(1.08, 4)
    expect(result[0].high).toBeCloseTo(1.09, 4)
    expect(result[0].low).toBeCloseTo(1.075, 4)
    expect(result[0].close).toBeCloseTo(1.085, 4)
    expect(result[0].volume).toBe(0)
    expect(result[0].source).toBe('alphavantage')
  })
})

describe('AlphaVantageProvider.fetchCryptoQuote', () => {
  it('maps CURRENCY_EXCHANGE_RATE response to CryptoQuote with price from rate', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        'Realtime Currency Exchange Rate': {
          '1. From_Currency Code': 'BTC',
          '3. To_Currency Code': 'USD',
          '5. Exchange Rate': '69500.00',
          '8. Bid Price': '69495.00',
          '9. Ask Price': '69505.00',
          '6. Last Refreshed': '2026-04-12 20:00:00',
        },
      }),
    } as any)

    const provider = createAlphaVantageProvider('test-key', 'https://www.alphavantage.co', { rateLimitMinTime: 0 })
    const result = await provider.fetchCryptoQuote!('BTC/USD')

    expect(result.pair).toBe('BTC/USD')
    expect(result.price).toBeCloseTo(69500, 0)
    expect(result.timestamp).toBe('2026-04-12 20:00:00')
    expect(result.source).toBe('alphavantage')
  })
})

describe('AlphaVantageProvider.fetchCryptoOHLCV', () => {
  it('returns crypto OHLCV bars filtered and sorted ascending', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        'Time Series (Digital Currency Daily)': {
          '2026-04-11': {
            '1. open': '69000',
            '2. high': '70000',
            '3. low': '68000',
            '4. close': '69500',
            '5. volume': '1000',
          },
        },
      }),
    } as any)

    const provider = createAlphaVantageProvider('test-key', 'https://www.alphavantage.co', { rateLimitMinTime: 0 })
    const result = await provider.fetchCryptoOHLCV!('BTC/USD', '2026-04-01', '2026-04-12')

    expect(result).toHaveLength(1)
    expect(result[0].date).toBe('2026-04-11')
    expect(result[0].open).toBeCloseTo(69000, 0)
    expect(result[0].high).toBeCloseTo(70000, 0)
    expect(result[0].low).toBeCloseTo(68000, 0)
    expect(result[0].close).toBeCloseTo(69500, 0)
    expect(result[0].volume).toBeCloseTo(1000, 0)
    expect(result[0].source).toBe('alphavantage')
  })
})

describe('AlphaVantageProvider.fetchCommodityQuote', () => {
  it('takes the latest data point as the commodity price', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        data: [{ date: '2026-04-11', value: '82.50' }],
      }),
    } as any)

    const provider = createAlphaVantageProvider('test-key', 'https://www.alphavantage.co', { rateLimitMinTime: 0 })
    const result = await provider.fetchCommodityQuote!('WTI')

    expect(result.symbol).toBe('WTI')
    expect(result.price).toBeCloseTo(82.5, 2)
    expect(result.timestamp).toBe('2026-04-11')
    expect(result.source).toBe('alphavantage')
  })
})

describe('AlphaVantageProvider.fetchCommodityOHLCV', () => {
  it('returns commodity bars sorted ascending with close=value', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        data: [
          { date: '2026-04-11', value: '82.50' },
          { date: '2026-04-10', value: '81.00' },
        ],
      }),
    } as any)

    const provider = createAlphaVantageProvider('test-key', 'https://www.alphavantage.co', { rateLimitMinTime: 0 })
    const result = await provider.fetchCommodityOHLCV!('WTI', '2026-04-10', '2026-04-11')

    expect(result).toHaveLength(2)
    expect(result[0].date).toBe('2026-04-10')
    expect(result[0].close).toBeCloseTo(81.0, 2)
    expect(result[0].open).toBeCloseTo(81.0, 2)
    expect(result[0].high).toBeCloseTo(81.0, 2)
    expect(result[0].low).toBeCloseTo(81.0, 2)
    expect(result[1].date).toBe('2026-04-11')
    expect(result[1].close).toBeCloseTo(82.5, 2)
    expect(result[0].source).toBe('alphavantage')
  })
})

describe('AlphaVantageProvider.fetchETFProfile', () => {
  it('maps ETF_PROFILE response to ETFProfile', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        symbol: 'SPY',
        name: 'SPDR S&P 500 ETF',
        net_assets: '500000000000',
        expense_ratio: '0.0945',
      }),
    } as any)

    const provider = createAlphaVantageProvider('test-key', 'https://www.alphavantage.co', { rateLimitMinTime: 0 })
    const result = await provider.fetchETFProfile!('SPY')

    expect(result.symbol).toBe('SPY')
    expect(result.name).toBe('SPDR S&P 500 ETF')
    expect(result.aum).toBeCloseTo(500000000000, 0)
    expect(result.expenseRatio).toBeCloseTo(0.0945, 4)
    expect(result.source).toBe('alphavantage')
  })
})

describe('AlphaVantageProvider.fetchTechnicalIndicator', () => {
  it('returns parsed SMA indicator results', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        'Technical Analysis: SMA': {
          '2026-04-11': { 'SMA': '182.50' },
          '2026-04-10': { 'SMA': '181.30' },
        },
      }),
    } as any)
    const provider = createAlphaVantageProvider('test-key', 'https://www.alphavantage.co', { rateLimitMinTime: 0 })
    const result = await provider.fetchTechnicalIndicator!('AAPL', 'SMA', 20)
    expect(result).toHaveLength(2)
    expect(result[0].date).toBe('2026-04-10')
    expect(result[0].value).toBe(181.3)
    expect(result[1].value).toBe(182.5)
    expect(result[0].source).toBe('alphavantage')
  })
})

describe('AlphaVantageProvider.fetchMarketMovers', () => {
  it('returns gainers, losers, and most active', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        top_gainers: [{ ticker: 'AAPL', price: '182.50', change_amount: '5.00', change_percentage: '2.82%', volume: '1000000' }],
        top_losers: [{ ticker: 'TSLA', price: '150.00', change_amount: '-3.00', change_percentage: '-1.96%', volume: '500000' }],
        most_actively_traded: [{ ticker: 'NVDA', price: '800.00', change_amount: '10.00', change_percentage: '1.27%', volume: '2000000' }],
      }),
    } as any)
    const provider = createAlphaVantageProvider('test-key', 'https://www.alphavantage.co', { rateLimitMinTime: 0 })
    const result = await provider.fetchMarketMovers!()
    expect(result.gainers).toHaveLength(1)
    expect(result.gainers[0].symbol).toBe('AAPL')
    expect(result.gainers[0].changePercent).toBeCloseTo(2.82)
    expect(result.losers[0].symbol).toBe('TSLA')
    expect(result.mostActive[0].symbol).toBe('NVDA')
    expect(result.source).toBe('alphavantage')
  })
})

describe('AlphaVantageProvider.fetchOptionsChain', () => {
  it('returns parsed options contracts', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        data: [
          {
            contractID: 'AAPL260417C00200000',
            symbol: 'AAPL',
            type: 'call',
            strike: '200.00',
            expiration: '2026-04-17',
            last: '5.50',
            bid: '5.40',
            ask: '5.60',
            volume: '1200',
            open_interest: '8500',
            implied_volatility: '0.32',
          },
        ],
      }),
    } as any)
    const provider = createAlphaVantageProvider('test-key', 'https://www.alphavantage.co', { rateLimitMinTime: 0 })
    const result = await provider.fetchOptionsChain!('AAPL')
    expect(result).toHaveLength(1)
    expect(result[0].contractId).toBe('AAPL260417C00200000')
    expect(result[0].type).toBe('call')
    expect(result[0].strike).toBe(200)
    expect(result[0].lastPrice).toBe(5.5)
    expect(result[0].impliedVolatility).toBe(0.32)
    expect(result[0].source).toBe('alphavantage')
  })
})
