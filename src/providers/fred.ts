import ky from 'ky'
import Bottleneck from 'bottleneck'
import { z } from 'zod'
import type { Provider, EconomicSeriesResult, EconomicSeriesInfo, EconomicCategory, EconomicRelease, GeoSeriesResult } from './base.js'

const FredSchema = z.object({
  observations: z.array(z.object({
    date: z.string(),
    value: z.string(),
  })),
})

const FredSeriesSearchSchema = z.object({
  seriess: z.array(z.object({
    id: z.string(), title: z.string(), frequency: z.string(), units: z.string(),
    seasonal_adjustment: z.string(), last_updated: z.string(),
    observation_start: z.string(), observation_end: z.string(),
  })).default([]),
})

const FredCategorySchema = z.object({
  categories: z.array(z.object({
    id: z.number(), name: z.string(), parent_id: z.number(),
  })).default([]),
})

const FredReleasesSchema = z.object({
  releases: z.array(z.object({
    id: z.number(), name: z.string(), press_release: z.boolean().default(false),
    link: z.string().optional(), last_updated: z.string().optional(),
  })).default([]),
})

const GeoFredSchema = z.object({
  meta: z.record(z.unknown()),
  data: z.record(z.array(z.object({
    region: z.string(),
    code: z.string(),
    value: z.string(),
    series_id: z.string(),
  }))),
})

const GEOFRED_BASE_URL = 'https://geofred.stlouisfed.org/api'

export function createFredProvider(
  apiKey: string,
  baseUrl: string,
  options?: { rateLimitMinTime?: number },
): Provider {
  const limiter = new Bottleneck({
    minTime: options?.rateLimitMinTime ?? 500, // 120 req/min
    maxConcurrent: 1,
  })

  return {
    name: 'fred',
    fetchEconomicSeries: (seriesId: string): Promise<EconomicSeriesResult[]> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/series/observations`, {
            searchParams: { series_id: seriesId, api_key: apiKey, file_type: 'json' },
          })
          .json()
        const data = FredSchema.parse(raw)
        return data.observations
          .filter(obs => obs.value !== '.')
          .map(obs => ({
            seriesId,
            value: parseFloat(obs.value),
            date: obs.date,
            source: 'fred',
          }))
      }),

    fetchSeriesSearch: (query: string, limit?: number): Promise<EconomicSeriesInfo[]> =>
      limiter.schedule(async () => {
        const params: Record<string, string | number> = {
          search_text: query,
          api_key: apiKey,
          file_type: 'json',
        }
        if (limit !== undefined) params.limit = limit
        const raw = await ky
          .get(`${baseUrl}/series/search`, { searchParams: params })
          .json()
        const data = FredSeriesSearchSchema.parse(raw)
        return data.seriess.map(s => ({
          seriesId: s.id,
          title: s.title,
          frequency: s.frequency,
          units: s.units,
          seasonalAdjustment: s.seasonal_adjustment,
          lastUpdated: s.last_updated,
          observationStart: s.observation_start,
          observationEnd: s.observation_end,
          source: 'fred',
        }))
      }),

    fetchSeriesMetadata: (seriesId: string): Promise<EconomicSeriesInfo> =>
      limiter.schedule(async () => {
        const raw = await ky
          .get(`${baseUrl}/series`, {
            searchParams: { series_id: seriesId, api_key: apiKey, file_type: 'json' },
          })
          .json()
        const data = FredSeriesSearchSchema.parse(raw)
        const s = data.seriess[0]
        return {
          seriesId: s.id,
          title: s.title,
          frequency: s.frequency,
          units: s.units,
          seasonalAdjustment: s.seasonal_adjustment,
          lastUpdated: s.last_updated,
          observationStart: s.observation_start,
          observationEnd: s.observation_end,
          source: 'fred',
        }
      }),

    fetchCategories: (categoryId?: number): Promise<EconomicCategory> =>
      limiter.schedule(async () => {
        const id = categoryId ?? 0
        const parentRaw = await ky
          .get(`${baseUrl}/category`, {
            searchParams: { category_id: id, api_key: apiKey, file_type: 'json' },
          })
          .json()
        const parentData = FredCategorySchema.parse(parentRaw)

        const childrenRaw = await ky
          .get(`${baseUrl}/category/children`, {
            searchParams: { category_id: id, api_key: apiKey, file_type: 'json' },
          })
          .json()
        const childrenData = FredCategorySchema.parse(childrenRaw)

        const parent = parentData.categories[0]
        return {
          id: parent.id,
          name: parent.name,
          parentId: parent.parent_id === parent.id ? null : parent.parent_id,
          children: childrenData.categories.map(c => ({
            id: c.id,
            name: c.name,
            parentId: c.parent_id === c.id ? null : c.parent_id,
            source: 'fred',
          })),
          source: 'fred',
        }
      }),

    fetchReleases: (limit?: number): Promise<EconomicRelease[]> =>
      limiter.schedule(async () => {
        const params: Record<string, string | number> = {
          api_key: apiKey,
          file_type: 'json',
        }
        if (limit !== undefined) params.limit = limit
        const raw = await ky
          .get(`${baseUrl}/releases`, { searchParams: params })
          .json()
        const data = FredReleasesSchema.parse(raw)
        return data.releases.map(r => ({
          id: r.id,
          name: r.name,
          pressRelease: r.press_release,
          link: r.link,
          lastUpdated: r.last_updated ?? '',
          source: 'fred',
        }))
      }),

    fetchGeoSeries: (seriesId: string, date?: string): Promise<GeoSeriesResult[]> =>
      limiter.schedule(async () => {
        const params: Record<string, string> = {
          series_id: seriesId,
          api_key: apiKey,
          file_type: 'json',
        }
        if (date !== undefined) params.date = date
        const raw = await ky
          .get(`${GEOFRED_BASE_URL}/data/`, { searchParams: params })
          .json()
        const parsed = GeoFredSchema.parse(raw)
        const dateKeys = Object.keys(parsed.data).sort()
        const targetDate = date ?? dateKeys[dateKeys.length - 1]
        const entries = parsed.data[targetDate] ?? []
        return entries
          .filter(entry => entry.value !== '.')
          .map(entry => ({
            region: entry.region,
            code: entry.code,
            value: parseFloat(entry.value),
            date: targetDate,
            seriesId: entry.series_id,
            source: 'fred',
          }))
      }),
  }
}
