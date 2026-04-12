import { describe, it, expect, vi } from 'vitest'
import { Hono } from 'hono'
import { createProviderRouter } from '../../src/routes/provider.js'
import type { Provider } from '../../src/providers/base.js'

const quoteProvider: Provider = {
  name: 'alpha',
  fetchQuote: async symbol => ({
    symbol, price: 150, change: 0, changePercent: 0, timestamp: '2026-04-11', source: 'alpha',
  }),
}

const fredProvider: Provider = {
  name: 'fred',
  fetchEconomicSeries: async seriesId => [
    { seriesId, value: 28500, date: '2026-01-01', source: 'fred' },
  ],
}

const fullFredProvider: Provider = {
  name: 'fred',
  fetchEconomicSeries: async seriesId => [
    { seriesId, value: 28500, date: '2026-01-01', source: 'fred' },
  ],
  fetchSeriesSearch: async (query, limit) => [
    { seriesId: 'GDP', title: 'Gross Domestic Product', frequency: 'Quarterly', units: 'Billions of Dollars', seasonalAdjustment: 'SA', lastUpdated: '2026-03-28', observationStart: '1947-01-01', observationEnd: '2025-10-01', source: 'fred' },
  ],
  fetchSeriesMetadata: async (seriesId) => ({
    seriesId, title: 'GDP', frequency: 'Quarterly', units: 'Billions', seasonalAdjustment: 'SA', lastUpdated: '2026-03-28', observationStart: '1947-01-01', observationEnd: '2025-10-01', source: 'fred',
  }),
  fetchCategories: async (categoryId) => ({
    id: categoryId ?? 0, name: 'Root', parentId: null, children: [], source: 'fred',
  }),
  fetchReleases: async () => [
    { id: 53, name: 'GDP', pressRelease: true, lastUpdated: '2026-03-27', source: 'fred' },
  ],
}

describe('GET /v1/provider/:source/quote/:symbol', () => {
  it('returns 200 from named provider', async () => {
    const app = new Hono()
    app.route('/v1/provider', createProviderRouter([quoteProvider]))

    const res = await app.request('/v1/provider/alpha/quote/AAPL')
    expect(res.status).toBe(200)
    const body = await res.json() as { price: number }
    expect(body.price).toBe(150)
  })

  it('returns 404 for unknown provider', async () => {
    const app = new Hono()
    app.route('/v1/provider', createProviderRouter([quoteProvider]))

    const res = await app.request('/v1/provider/unknown/quote/AAPL')
    expect(res.status).toBe(404)
  })

  it('returns 400 when provider does not support quotes', async () => {
    const newsOnly: Provider = { name: 'newsonly', fetchNews: async () => [] }
    const app = new Hono()
    app.route('/v1/provider', createProviderRouter([newsOnly]))

    const res = await app.request('/v1/provider/newsonly/quote/AAPL')
    expect(res.status).toBe(400)
  })
})

describe('GET /v1/provider/fred/series/:seriesId', () => {
  it('returns FRED series data', async () => {
    const app = new Hono()
    app.route('/v1/provider', createProviderRouter([fredProvider]))

    const res = await app.request('/v1/provider/fred/series/GDP')
    expect(res.status).toBe(200)
    const body = await res.json() as Array<{ value: number }>
    expect(body[0].value).toBe(28500)
  })
})

describe('GET /v1/provider/:source/ohlcv/:symbol', () => {
  it('returns 200 with OHLCVBar array', async () => {
    const p: Provider = {
      name: 'test',
      fetchOHLCV: async () => [{
        date: '2026-04-11', open: 100, high: 105, low: 99,
        close: 102.5, volume: 5000000, source: 'test',
      }],
    }
    const app = new Hono()
    app.route('/v1/provider', createProviderRouter([p]))

    const res = await app.request('/v1/provider/test/ohlcv/AAPL?start=2026-04-01&end=2026-04-12')
    expect(res.status).toBe(200)
    const body = await res.json() as any[]
    expect(body[0].close).toBe(102.5)
  })

  it('returns 400 when provider does not support fetchOHLCV', async () => {
    const p: Provider = { name: 'test' }
    const app = new Hono()
    app.route('/v1/provider', createProviderRouter([p]))

    const res = await app.request('/v1/provider/test/ohlcv/AAPL?start=2026-04-01&end=2026-04-12')
    expect(res.status).toBe(400)
  })

  it('returns 400 when start or end params are missing', async () => {
    const p: Provider = {
      name: 'test',
      fetchOHLCV: async () => [],
    }
    const app = new Hono()
    app.route('/v1/provider', createProviderRouter([p]))

    const res = await app.request('/v1/provider/test/ohlcv/AAPL?start=2026-04-01')
    expect(res.status).toBe(400)
  })
})

describe('GET /v1/provider/:source/fundamentals/:symbol', () => {
  it('returns 200 with FundamentalsResult', async () => {
    const p: Provider = {
      name: 'test',
      fetchFundamentals: async (symbol) => ({ symbol, PERatio: '28.5', source: 'test' }),
    }
    const app = new Hono()
    app.route('/v1/provider', createProviderRouter([p]))

    const res = await app.request('/v1/provider/test/fundamentals/AAPL')
    expect(res.status).toBe(200)
    const body = await res.json() as any
    expect(body.PERatio).toBe('28.5')
  })
})

describe('GET /v1/provider/:source/balance-sheet/:symbol', () => {
  it('passes freq and currDate query params to fetchBalanceSheet', async () => {
    const mockFetch = vi.fn().mockResolvedValue({ symbol: 'AAPL', freq: 'annual', reports: [], source: 'test' })
    const p: Provider = { name: 'test', fetchBalanceSheet: mockFetch }
    const app = new Hono()
    app.route('/v1/provider', createProviderRouter([p]))

    await app.request('/v1/provider/test/balance-sheet/AAPL?freq=annual&currDate=2026-04-12')
    expect(mockFetch).toHaveBeenCalledWith('AAPL', 'annual', '2026-04-12')
  })
})

describe('GET /v1/provider/:source/cash-flow/:symbol', () => {
  it('passes freq and currDate query params to fetchCashFlow', async () => {
    const mockFetch = vi.fn().mockResolvedValue({ symbol: 'AAPL', freq: 'quarterly', reports: [], source: 'test' })
    const p: Provider = { name: 'test', fetchCashFlow: mockFetch }
    const app = new Hono()
    app.route('/v1/provider', createProviderRouter([p]))

    await app.request('/v1/provider/test/cash-flow/AAPL?freq=quarterly&currDate=2026-04-12')
    expect(mockFetch).toHaveBeenCalledWith('AAPL', 'quarterly', '2026-04-12')
  })
})

describe('GET /v1/provider/:source/income-statement/:symbol', () => {
  it('passes freq and currDate query params to fetchIncomeStatement', async () => {
    const mockFetch = vi.fn().mockResolvedValue({ symbol: 'AAPL', freq: 'annual', reports: [], source: 'test' })
    const p: Provider = { name: 'test', fetchIncomeStatement: mockFetch }
    const app = new Hono()
    app.route('/v1/provider', createProviderRouter([p]))

    await app.request('/v1/provider/test/income-statement/AAPL?freq=annual&currDate=2026-04-12')
    expect(mockFetch).toHaveBeenCalledWith('AAPL', 'annual', '2026-04-12')
  })
})

describe('GET /v1/provider/:source/insider-transactions/:symbol', () => {
  it('returns 200 with insider transactions', async () => {
    const p: Provider = {
      name: 'test',
      fetchInsiderTransactions: async () => [{
        date: '2026-04-01', insider: 'Tim Cook', title: 'CEO',
        transactionType: 'S', shares: 10000, value: 1750000, source: 'test',
      }],
    }
    const app = new Hono()
    app.route('/v1/provider', createProviderRouter([p]))

    const res = await app.request('/v1/provider/test/insider-transactions/AAPL')
    expect(res.status).toBe(200)
    const body = await res.json() as any[]
    expect(body[0].insider).toBe('Tim Cook')
  })

  it('returns 400 when provider does not support fetchInsiderTransactions', async () => {
    const p: Provider = { name: 'test' }
    const app = new Hono()
    app.route('/v1/provider', createProviderRouter([p]))

    const res = await app.request('/v1/provider/test/insider-transactions/AAPL')
    expect(res.status).toBe(400)
  })
})

describe('GET /v1/provider/:source/global-news', () => {
  it('passes currDate, lookback, limit to fetchGlobalNews', async () => {
    const mockFetch = vi.fn().mockResolvedValue([])
    const p: Provider = { name: 'test', fetchGlobalNews: mockFetch }
    const app = new Hono()
    app.route('/v1/provider', createProviderRouter([p]))

    await app.request('/v1/provider/test/global-news?currDate=2026-04-12&lookback=7&limit=5')
    expect(mockFetch).toHaveBeenCalledWith('2026-04-12', 7, 5)
  })
})

describe('GET /v1/provider/fred/series-search', () => {
  it('returns search results', async () => {
    const app = new Hono()
    app.route('/v1/provider', createProviderRouter([fullFredProvider]))

    const res = await app.request('/v1/provider/fred/series-search?q=GDP&limit=10')
    expect(res.status).toBe(200)
    const body = await res.json() as any[]
    expect(body[0].seriesId).toBe('GDP')
  })
})

describe('GET /v1/provider/fred/series-metadata/:seriesId', () => {
  it('returns metadata', async () => {
    const app = new Hono()
    app.route('/v1/provider', createProviderRouter([fullFredProvider]))

    const res = await app.request('/v1/provider/fred/series-metadata/GDP')
    expect(res.status).toBe(200)
    const body = await res.json() as any
    expect(body.seriesId).toBe('GDP')
    expect(body.title).toBe('GDP')
  })
})

describe('GET /v1/provider/fred/categories/:categoryId', () => {
  it('returns category with children', async () => {
    const app = new Hono()
    app.route('/v1/provider', createProviderRouter([fullFredProvider]))

    const res = await app.request('/v1/provider/fred/categories/32991')
    expect(res.status).toBe(200)
    const body = await res.json() as any
    expect(body.id).toBe(32991)
    expect(body.name).toBe('Root')
  })

  it('returns root category when categoryId omitted', async () => {
    const app = new Hono()
    app.route('/v1/provider', createProviderRouter([fullFredProvider]))

    const res = await app.request('/v1/provider/fred/categories')
    expect(res.status).toBe(200)
    const body = await res.json() as any
    expect(body.id).toBe(0)
  })
})

describe('GET /v1/provider/fred/releases', () => {
  it('returns releases list', async () => {
    const app = new Hono()
    app.route('/v1/provider', createProviderRouter([fullFredProvider]))

    const res = await app.request('/v1/provider/fred/releases?limit=10')
    expect(res.status).toBe(200)
    const body = await res.json() as any[]
    expect(body[0].id).toBe(53)
    expect(body[0].name).toBe('GDP')
  })
})

const batch2Provider: Provider = {
  name: 'test',
  fetchAnalystRatings: async () => [{ period: '2026-04-01', buy: 20, hold: 5, sell: 2, strongBuy: 8, strongSell: 1, source: 'test' }],
  fetchPriceTarget: async (symbol) => ({ symbol, targetHigh: 220, targetLow: 150, targetMean: 190, targetMedian: 185, source: 'test' }),
  fetchEpsEstimates: async () => [{ period: '2026-06-30', epsAvg: 1.52, epsHigh: 1.65, epsLow: 1.40, numberAnalysts: 30, source: 'test' }],
  fetchEarnings: async () => [{ date: '2026-03-31', epsActual: 1.58, epsEstimate: 1.52, surprise: 0.06, surprisePercent: 3.95, source: 'test' }],
  fetchEarningsCalendar: async () => [{ symbol: 'AAPL', date: '2026-07-25', epsEstimate: 1.55, revenueEstimate: null, source: 'test' }],
  fetchDividends: async () => [{ exDate: '2026-02-10', amount: 0.25, source: 'test' }],
  fetchSplits: async () => [{ date: '2025-08-01', fromFactor: 1, toFactor: 4, source: 'test' }],
}

describe('GET /v1/provider/:source/analyst-ratings/:symbol', () => {
  it('returns 200 with analyst ratings', async () => {
    const app = new Hono()
    app.route('/v1/provider', createProviderRouter([batch2Provider]))

    const res = await app.request('/v1/provider/test/analyst-ratings/AAPL')
    expect(res.status).toBe(200)
    const body = await res.json() as any[]
    expect(body[0].buy).toBe(20)
  })

  it('returns 400 when provider does not support fetchAnalystRatings', async () => {
    const p: Provider = { name: 'test' }
    const app = new Hono()
    app.route('/v1/provider', createProviderRouter([p]))

    const res = await app.request('/v1/provider/test/analyst-ratings/AAPL')
    expect(res.status).toBe(400)
  })
})

describe('GET /v1/provider/:source/price-target/:symbol', () => {
  it('returns 200 with price target', async () => {
    const app = new Hono()
    app.route('/v1/provider', createProviderRouter([batch2Provider]))

    const res = await app.request('/v1/provider/test/price-target/AAPL')
    expect(res.status).toBe(200)
    const body = await res.json() as any
    expect(body.targetMean).toBe(190)
  })
})

describe('GET /v1/provider/:source/eps-estimates/:symbol', () => {
  it('returns 200 with EPS estimates', async () => {
    const app = new Hono()
    app.route('/v1/provider', createProviderRouter([batch2Provider]))

    const res = await app.request('/v1/provider/test/eps-estimates/AAPL')
    expect(res.status).toBe(200)
    const body = await res.json() as any[]
    expect(body[0].epsAvg).toBe(1.52)
  })
})

describe('GET /v1/provider/:source/earnings/:symbol', () => {
  it('returns 200 with earnings', async () => {
    const app = new Hono()
    app.route('/v1/provider', createProviderRouter([batch2Provider]))

    const res = await app.request('/v1/provider/test/earnings/AAPL')
    expect(res.status).toBe(200)
    const body = await res.json() as any[]
    expect(body[0].epsActual).toBe(1.58)
  })
})

describe('GET /v1/provider/:source/earnings-calendar', () => {
  it('returns 200 with earnings calendar', async () => {
    const app = new Hono()
    app.route('/v1/provider', createProviderRouter([batch2Provider]))

    const res = await app.request('/v1/provider/test/earnings-calendar?from=2026-07-01&to=2026-08-01')
    expect(res.status).toBe(200)
    const body = await res.json() as any[]
    expect(body[0].symbol).toBe('AAPL')
  })
})

describe('GET /v1/provider/:source/dividends/:symbol', () => {
  it('returns 200 with dividends', async () => {
    const app = new Hono()
    app.route('/v1/provider', createProviderRouter([batch2Provider]))

    const res = await app.request('/v1/provider/test/dividends/AAPL?from=2026-01-01&to=2026-12-31')
    expect(res.status).toBe(200)
    const body = await res.json() as any[]
    expect(body[0].amount).toBe(0.25)
  })
})

describe('GET /v1/provider/:source/splits/:symbol', () => {
  it('returns 200 with splits', async () => {
    const app = new Hono()
    app.route('/v1/provider', createProviderRouter([batch2Provider]))

    const res = await app.request('/v1/provider/test/splits/AAPL')
    expect(res.status).toBe(200)
    const body = await res.json() as any[]
    expect(body[0].toFactor).toBe(4)
  })
})
