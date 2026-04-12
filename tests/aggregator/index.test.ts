import { describe, it, expect } from 'vitest'
import { HTTPError, TimeoutError } from 'ky'
import { aggregateQuote, aggregateNews, aggregateOHLCV, aggregateFundamentals, aggregateEconomicSeries } from '../../src/aggregator/index.js'
import type { Provider } from '../../src/providers/base.js'

const makeQuoteProvider = (name: string, price: number): Provider => ({
  name,
  fetchQuote: async symbol => ({
    symbol,
    price,
    change: 0,
    changePercent: 0,
    timestamp: '2026-04-11',
    source: name,
  }),
})

const makeFailingProvider = (name: string, error: unknown): Provider => ({
  name,
  fetchQuote: async () => { throw error },
  fetchNews: async () => { throw error },
})

describe('aggregateQuote', () => {
  it('collects results from providers that support fetchQuote', async () => {
    const providers: Provider[] = [
      makeQuoteProvider('alpha', 100),
      makeQuoteProvider('beta', 101),
      { name: 'news-only', fetchNews: async () => [] },
    ]
    const result = await aggregateQuote(providers, 'AAPL')
    expect(result.data).toHaveLength(2)
    expect(result.errors).toHaveLength(0)
  })

  it('classifies HTTP 429 as rate_limit', async () => {
    const res = new Response('', { status: 429 })
    const err = new HTTPError(res, new Request('https://x.com'), {})
    const result = await aggregateQuote([makeFailingProvider('alpha', err)], 'AAPL')
    expect(result.errors[0].reason).toBe('rate_limit')
    expect(result.errors[0].source).toBe('alpha')
  })

  it('classifies HTTP 401 as auth_error', async () => {
    const res = new Response('', { status: 401 })
    const err = new HTTPError(res, new Request('https://x.com'), {})
    const result = await aggregateQuote([makeFailingProvider('alpha', err)], 'AAPL')
    expect(result.errors[0].reason).toBe('auth_error')
  })

  it('classifies TimeoutError as timeout', async () => {
    const err = new TimeoutError(new Request('https://x.com'))
    const result = await aggregateQuote([makeFailingProvider('alpha', err)], 'AAPL')
    expect(result.errors[0].reason).toBe('timeout')
  })

  it('classifies generic errors as unknown', async () => {
    const result = await aggregateQuote([makeFailingProvider('alpha', new Error('boom'))], 'AAPL')
    expect(result.errors[0].reason).toBe('unknown')
    expect(result.errors[0].message).toBe('boom')
  })
})

describe('aggregateNews', () => {
  it('merges news from all capable providers', async () => {
    const p1: Provider = {
      name: 'a',
      fetchNews: async () => [
        { title: 'News A', url: 'https://a.com', publishedAt: '2026-04-11', source: 'a' },
      ],
    }
    const p2: Provider = {
      name: 'b',
      fetchNews: async () => [
        { title: 'News B', url: 'https://b.com', publishedAt: '2026-04-11', source: 'b' },
      ],
    }
    const result = await aggregateNews([p1, p2], 'AAPL')
    expect(result.data).toHaveLength(2)
    expect(result.errors).toHaveLength(0)
  })

  it('caps total results to limit across all providers', async () => {
    const makeNewsProvider = (name: string, count: number): Provider => ({
      name,
      fetchNews: async () =>
        Array.from({ length: count }, (_, i) => ({
          title: `${name} news ${i}`,
          url: `https://${name}.com/${i}`,
          publishedAt: '2026-04-11',
          source: name,
        })),
    })

    // 2 providers each returning 5 items, limit=6 → total should be 6, not 10
    const result = await aggregateNews(
      [makeNewsProvider('a', 5), makeNewsProvider('b', 5)],
      'AAPL',
      6,
    )
    expect(result.data).toHaveLength(6)
  })
})

describe('aggregateOHLCV', () => {
  it('collects OHLCV from capable providers', async () => {
    const providers: Provider[] = [
      { name: 'a', fetchOHLCV: async () => [{ date: '2026-04-11', open: 100, high: 105, low: 99, close: 102, volume: 5000000, source: 'a' }] },
      { name: 'b', fetchOHLCV: async () => [{ date: '2026-04-11', open: 101, high: 106, low: 100, close: 103, volume: 4000000, source: 'b' }] },
      { name: 'c' }, // no OHLCV
    ]
    const result = await aggregateOHLCV(providers, 'AAPL', '2026-04-01', '2026-04-12')
    expect(result.data).toHaveLength(2)
    expect(result.errors).toHaveLength(0)
  })

  it('classifies errors', async () => {
    const failing: Provider = { name: 'fail', fetchOHLCV: async () => { throw new Error('boom') } }
    const result = await aggregateOHLCV([failing], 'AAPL', '2026-04-01', '2026-04-12')
    expect(result.errors[0].reason).toBe('unknown')
  })
})

describe('aggregateFundamentals', () => {
  it('collects fundamentals from capable providers', async () => {
    const result = await aggregateFundamentals([
      { name: 'a', fetchFundamentals: async (s) => ({ symbol: s, peRatio: 28.5, source: 'a' }) },
      { name: 'b', fetchFundamentals: async (s) => ({ symbol: s, peRatio: 29, source: 'b' }) },
      { name: 'c' },
    ], 'AAPL')
    expect(result.data).toHaveLength(2)
  })
})

describe('aggregateEconomicSeries', () => {
  it('collects economic data from capable providers', async () => {
    const result = await aggregateEconomicSeries([
      { name: 'fred', fetchEconomicSeries: async (id) => [{ seriesId: id, value: 28500, date: '2026-01-01', source: 'fred' }] },
      { name: 'no-econ' },
    ], 'GDP')
    expect(result.data).toHaveLength(1)
  })
})
