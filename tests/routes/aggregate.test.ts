import { describe, it, expect } from 'vitest'
import { Hono } from 'hono'
import { createAggregateRouter } from '../../src/routes/aggregate.js'
import type { Provider } from '../../src/providers/base.js'

const stubProvider: Provider = {
  name: 'stub',
  fetchQuote: async symbol => ({
    symbol, price: 150, change: 0, changePercent: 0, timestamp: '2026-04-11', source: 'stub',
  }),
  fetchNews: async () => [
    { title: 'Stub news', url: 'https://example.com', publishedAt: '2026-04-11', source: 'stub' },
  ],
}

describe('GET /v1/aggregate/quote/:symbol', () => {
  it('returns 200 with data and errors arrays', async () => {
    const app = new Hono()
    app.route('/v1/aggregate', createAggregateRouter([stubProvider]))

    const res = await app.request('/v1/aggregate/quote/AAPL')
    expect(res.status).toBe(200)
    const body = await res.json() as { data: unknown[]; errors: unknown[] }
    expect(body.data).toHaveLength(1)
    expect(body.errors).toHaveLength(0)
  })
})

describe('GET /v1/aggregate/news/:symbol', () => {
  it('returns 200 with news items', async () => {
    const app = new Hono()
    app.route('/v1/aggregate', createAggregateRouter([stubProvider]))

    const res = await app.request('/v1/aggregate/news/AAPL')
    expect(res.status).toBe(200)
    const body = await res.json() as { data: unknown[] }
    expect(body.data).toHaveLength(1)
  })
})

describe('GET /v1/aggregate/ohlcv/:symbol', () => {
  it('returns 200 with OHLCV data', async () => {
    const p: Provider = { name: 'a', fetchOHLCV: async () => [{ date: '2026-04-11', open: 100, high: 105, low: 99, close: 102, volume: 5000000, source: 'a' }] }
    const app = new Hono()
    app.route('/v1/aggregate', createAggregateRouter([p]))
    const res = await app.request('/v1/aggregate/ohlcv/AAPL?start=2026-04-01&end=2026-04-12')
    expect(res.status).toBe(200)
    const body = await res.json() as any
    expect(body.data).toHaveLength(1)
  })
})

describe('GET /v1/aggregate/fundamentals/:symbol', () => {
  it('returns 200 with fundamentals', async () => {
    const p: Provider = { name: 'a', fetchFundamentals: async (s) => ({ symbol: s, peRatio: 28.5, source: 'a' }) }
    const app = new Hono()
    app.route('/v1/aggregate', createAggregateRouter([p]))
    const res = await app.request('/v1/aggregate/fundamentals/AAPL')
    expect(res.status).toBe(200)
    const body = await res.json() as any
    expect(body.data).toHaveLength(1)
  })
})

describe('GET /v1/aggregate/economic-series/:seriesId', () => {
  it('returns 200 with economic data', async () => {
    const p: Provider = { name: 'fred', fetchEconomicSeries: async (id) => [{ seriesId: id, value: 28500, date: '2026-01-01', source: 'fred' }] }
    const app = new Hono()
    app.route('/v1/aggregate', createAggregateRouter([p]))
    const res = await app.request('/v1/aggregate/economic-series/GDP')
    expect(res.status).toBe(200)
    const body = await res.json() as any
    expect(body.data).toHaveLength(1)
  })
})
