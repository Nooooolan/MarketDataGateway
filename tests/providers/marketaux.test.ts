import { vi, describe, it, expect, beforeEach } from 'vitest'

vi.mock('ky')
import ky from 'ky'

import { createMarketauxProvider } from '../../src/providers/marketaux.js'

describe('MarketauxProvider', () => {
  beforeEach(() => vi.clearAllMocks())

  it('fetchNews maps Marketaux response to NewsItem[]', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        data: [
          {
            title: 'AAPL Market News',
            url: 'https://example.com/3',
            published_at: '2026-04-11T10:00:00.000Z',
            description: 'Description text',
          },
        ],
      }),
    } as any)

    const provider = createMarketauxProvider('test-key', 'https://api.marketaux.com/v1', {
      rateLimitMinTime: 0,
    })
    const result = await provider.fetchNews!('AAPL', 1)

    expect(result).toHaveLength(1)
    expect(result[0].title).toBe('AAPL Market News')
    expect(result[0].publishedAt).toBe('2026-04-11T10:00:00.000Z')
    expect(result[0].source).toBe('marketaux')
  })

  it('fetchNews passes date params when provided', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        data: [
          {
            title: 'AAPL Date News',
            url: 'https://example.com/4',
            published_at: '2026-04-10T08:00:00.000Z',
            description: 'Date filtered news',
          },
        ],
      }),
    } as any)

    const provider = createMarketauxProvider('test-key', 'https://api.marketaux.com/v1', {
      rateLimitMinTime: 0,
    })
    await provider.fetchNews!('AAPL', '2026-04-01', '2026-04-10')

    expect(ky.get).toHaveBeenCalledWith(
      'https://api.marketaux.com/v1/news/all',
      expect.objectContaining({
        searchParams: expect.objectContaining({
          published_after: '2026-04-01',
          published_before: '2026-04-10',
        }),
      }),
    )
  })

  it('fetchGlobalNews returns news without symbol filter', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        data: [
          {
            title: 'Global Market News',
            url: 'https://example.com/5',
            published_at: '2026-04-11T12:00:00.000Z',
            description: 'Global news description',
          },
        ],
      }),
    } as any)

    const provider = createMarketauxProvider('test-key', 'https://api.marketaux.com/v1', {
      rateLimitMinTime: 0,
    })
    const result = await provider.fetchGlobalNews!('2026-04-12')

    expect(result).toHaveLength(1)
    expect(result[0].title).toBe('Global Market News')
    expect(result[0].source).toBe('marketaux')

    const callArgs = vi.mocked(ky.get).mock.calls[0]
    expect(callArgs[1]).toEqual(
      expect.objectContaining({
        searchParams: expect.not.objectContaining({ symbols: expect.anything() }),
      }),
    )
  })

  it('does not expose fetchQuote', () => {
    const provider = createMarketauxProvider('test-key', 'https://api.marketaux.com/v1')
    expect(provider.fetchQuote).toBeUndefined()
  })
})

describe('MarketauxProvider.fetchEntityStats', () => {
  it('returns parsed entity stats', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        data: [
          {
            key: 'AAPL',
            entity_name: 'Apple Inc.',
            type: 'equity',
            statistics: {
              sentiment_avg: 0.65,
              total_documents: 150,
              positive_documents: 90,
              negative_documents: 30,
            },
          },
        ],
      }),
    } as any)
    const provider = createMarketauxProvider('test-key', 'https://api.marketaux.com/v1', { rateLimitMinTime: 0 })
    const result = await provider.fetchEntityStats!('AAPL')
    expect(result.symbol).toBe('AAPL')
    expect(result.sentimentAvg).toBe(0.65)
    expect(result.sentimentCount).toBe(150)
    expect(result.source).toBe('marketaux')
  })
})
