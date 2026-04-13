import ky from 'ky'
import Bottleneck from 'bottleneck'
import { z } from 'zod'
import type { Provider, NewsItem, EntityStats } from './base.js'

const MarketauxSchema = z.object({
  data: z.array(z.object({
    title: z.string(),
    url: z.string(),
    published_at: z.string(),
    description: z.string(),
  })),
})

const EntityStatsSchema = z.object({
  data: z.array(z.object({
    key: z.string().optional(),
    entity_name: z.string().optional(),
    type: z.string().optional(),
    statistics: z.object({
      sentiment_avg: z.number().optional(),
      total_documents: z.number().optional(),
    }).catchall(z.unknown()),
  })),
})

export function createMarketauxProvider(
  apiKey: string,
  baseUrl: string,
  options?: { rateLimitMinTime?: number },
): Provider {
  const limiter = new Bottleneck({
    minTime: options?.rateLimitMinTime ?? 1000,
    maxConcurrent: 1,
  })

  return {
    name: 'marketaux',
    fetchNews: (symbol: string, startDate?: string, endDate?: string, limit = 10): Promise<NewsItem[]> =>
      limiter.schedule(async () => {
        const params: Record<string, string | number> = { symbols: symbol, limit, api_token: apiKey }
        if (startDate) params.published_after = startDate
        if (endDate) params.published_before = endDate
        const raw = await ky.get(`${baseUrl}/news/all`, { searchParams: params }).json()
        const data = MarketauxSchema.parse(raw)
        return data.data.map(item => ({
          title: item.title,
          url: item.url,
          publishedAt: item.published_at,
          summary: item.description,
          source: 'marketaux',
        }))
      }),

    fetchGlobalNews: (_currDate: string, _lookbackDays = 7, limit = 10): Promise<NewsItem[]> =>
      limiter.schedule(async () => {
        const raw = await ky.get(`${baseUrl}/news/all`, { searchParams: { limit, api_token: apiKey } }).json()
        const data = MarketauxSchema.parse(raw)
        return data.data.map(item => ({
          title: item.title,
          url: item.url,
          publishedAt: item.published_at,
          summary: item.description,
          source: 'marketaux',
        }))
      }),

    fetchEntityStats: (symbol: string): Promise<EntityStats> =>
      limiter.schedule(async () => {
        const raw = await ky.get(`${baseUrl}/entity/stats/intraday`, {
          searchParams: { symbols: symbol, api_token: apiKey },
        }).json()
        const parsed = EntityStatsSchema.parse(raw)
        const entry = parsed.data[0]
        const { sentiment_avg, total_documents, ...rest } = entry.statistics
        return {
          symbol,
          sentimentAvg: sentiment_avg,
          sentimentCount: total_documents,
          ...rest,
          source: 'marketaux',
        }
      }),
  }
}
