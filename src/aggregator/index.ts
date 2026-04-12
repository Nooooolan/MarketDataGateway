import { HTTPError, TimeoutError } from 'ky'
import { z } from 'zod'
import type {
  Provider,
  QuoteResult,
  NewsItem,
  ProviderError,
  OHLCVBar,
  FundamentalsResult,
  EconomicSeriesResult,
} from '../providers/base.js'

export interface AggregateResponse<T> {
  data: T[]
  errors: ProviderError[]
}

function classifyError(source: string, error: unknown): ProviderError {
  if (error instanceof TimeoutError) {
    return { source, reason: 'timeout', message: 'Request timed out' }
  }
  if (error instanceof z.ZodError) {
    return { source, reason: 'parse_error', message: error.errors.map(e => e.message).join('; ') }
  }
  if (error instanceof HTTPError) {
    const { status } = error.response
    if (status === 429) return { source, reason: 'rate_limit', message: 'Rate limit exceeded' }
    if (status === 401 || status === 403) return { source, reason: 'auth_error', message: `HTTP ${status}` }
  }
  const message = error instanceof Error ? error.message : 'Unknown error'
  return { source, reason: 'unknown', message }
}

export async function aggregateQuote(
  providers: Provider[],
  symbol: string,
): Promise<AggregateResponse<QuoteResult>> {
  const capable = providers.filter(p => p.fetchQuote !== undefined)
  const settled = await Promise.allSettled(capable.map(p => p.fetchQuote!(symbol)))

  const data: QuoteResult[] = []
  const errors: ProviderError[] = []
  settled.forEach((result, i) => {
    if (result.status === 'fulfilled') data.push(result.value)
    else errors.push(classifyError(capable[i].name, result.reason))
  })
  return { data, errors }
}

export async function aggregateNews(
  providers: Provider[],
  symbol: string,
  limit = 10,
): Promise<AggregateResponse<NewsItem>> {
  const capable = providers.filter(p => p.fetchNews !== undefined)
  const settled = await Promise.allSettled(capable.map(p => p.fetchNews!(symbol, undefined, undefined, limit)))

  const data: NewsItem[] = []
  const errors: ProviderError[] = []
  settled.forEach((result, i) => {
    if (result.status === 'fulfilled') data.push(...result.value)
    else errors.push(classifyError(capable[i].name, result.reason))
  })
  return { data: data.slice(0, limit), errors }
}

export async function aggregateOHLCV(
  providers: Provider[], symbol: string, startDate: string, endDate: string,
): Promise<AggregateResponse<OHLCVBar[]>> {
  const capable = providers.filter(p => p.fetchOHLCV !== undefined)
  const settled = await Promise.allSettled(capable.map(p => p.fetchOHLCV!(symbol, startDate, endDate)))
  const data: OHLCVBar[][] = []
  const errors: ProviderError[] = []
  settled.forEach((result, i) => {
    if (result.status === 'fulfilled') data.push(result.value)
    else errors.push(classifyError(capable[i].name, result.reason))
  })
  return { data, errors }
}

export async function aggregateFundamentals(
  providers: Provider[], symbol: string, currDate?: string,
): Promise<AggregateResponse<FundamentalsResult>> {
  const capable = providers.filter(p => p.fetchFundamentals !== undefined)
  const settled = await Promise.allSettled(capable.map(p => p.fetchFundamentals!(symbol, currDate)))
  const data: FundamentalsResult[] = []
  const errors: ProviderError[] = []
  settled.forEach((result, i) => {
    if (result.status === 'fulfilled') data.push(result.value)
    else errors.push(classifyError(capable[i].name, result.reason))
  })
  return { data, errors }
}

export async function aggregateEconomicSeries(
  providers: Provider[], seriesId: string,
): Promise<AggregateResponse<EconomicSeriesResult[]>> {
  const capable = providers.filter(p => p.fetchEconomicSeries !== undefined)
  const settled = await Promise.allSettled(capable.map(p => p.fetchEconomicSeries!(seriesId)))
  const data: EconomicSeriesResult[][] = []
  const errors: ProviderError[] = []
  settled.forEach((result, i) => {
    if (result.status === 'fulfilled') data.push(result.value)
    else errors.push(classifyError(capable[i].name, result.reason))
  })
  return { data, errors }
}
