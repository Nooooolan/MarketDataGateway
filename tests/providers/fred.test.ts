import { vi, describe, it, expect, beforeEach } from 'vitest'

vi.mock('ky')
import ky from 'ky'

import { createFredProvider } from '../../src/providers/fred.js'
import type { EconomicSeriesInfo, EconomicCategory, EconomicRelease } from '../../src/providers/base.js'

describe('FredProvider', () => {
  beforeEach(() => vi.clearAllMocks())

  it('fetchEconomicSeries maps FRED observations, filtering missing values', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        observations: [
          { date: '2026-01-01', value: '28500.0' },
          { date: '2025-10-01', value: '.' }, // missing — should be filtered
          { date: '2025-07-01', value: '28100.0' },
        ],
      }),
    } as any)

    const provider = createFredProvider('test-key', 'https://api.stlouisfed.org/fred', {
      rateLimitMinTime: 0,
    })
    const result = await provider.fetchEconomicSeries!('GDP')

    expect(result).toHaveLength(2)
    expect(result[0]).toEqual({ seriesId: 'GDP', value: 28500.0, date: '2026-01-01', source: 'fred' })
  })

  it('does not expose fetchQuote or fetchNews', () => {
    const provider = createFredProvider('test-key', 'https://api.stlouisfed.org/fred')
    expect(provider.fetchQuote).toBeUndefined()
    expect(provider.fetchNews).toBeUndefined()
  })

  it('fetchSeriesSearch returns matching series', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        seriess: [
          {
            id: 'GDP',
            title: 'Gross Domestic Product',
            frequency: 'Quarterly',
            units: 'Billions of Dollars',
            seasonal_adjustment: 'Seasonally Adjusted Annual Rate',
            last_updated: '2026-03-27',
            observation_start: '1947-01-01',
            observation_end: '2025-10-01',
          },
        ],
      }),
    } as any)

    const provider = createFredProvider('test-key', 'https://api.stlouisfed.org/fred', {
      rateLimitMinTime: 0,
    })
    const result = await provider.fetchSeriesSearch!('gross domestic product', 10)

    expect(result).toHaveLength(1)
    const series = result[0] as EconomicSeriesInfo
    expect(series.seriesId).toBe('GDP')
    expect(series.title).toBe('Gross Domestic Product')
    expect(series.seasonalAdjustment).toBe('Seasonally Adjusted Annual Rate')
    expect(series.source).toBe('fred')
  })

  it('fetchSeriesMetadata returns series info', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        seriess: [
          {
            id: 'FEDFUNDS',
            title: 'Federal Funds Effective Rate',
            frequency: 'Monthly',
            units: 'Percent',
            seasonal_adjustment: 'Not Seasonally Adjusted',
            last_updated: '2026-04-01',
            observation_start: '1954-07-01',
            observation_end: '2026-03-01',
          },
        ],
      }),
    } as any)

    const provider = createFredProvider('test-key', 'https://api.stlouisfed.org/fred', {
      rateLimitMinTime: 0,
    })
    const result = await provider.fetchSeriesMetadata!('FEDFUNDS') as EconomicSeriesInfo

    expect(result.seriesId).toBe('FEDFUNDS')
    expect(result.title).toBe('Federal Funds Effective Rate')
    expect(result.frequency).toBe('Monthly')
    expect(result.units).toBe('Percent')
    expect(result.source).toBe('fred')
  })

  it('fetchCategories returns category with children', async () => {
    const jsonFn = vi.fn()
      .mockReturnValueOnce(
        Promise.resolve({ categories: [{ id: 0, name: 'Categories', parent_id: 0 }] })
      )
      .mockReturnValueOnce(
        Promise.resolve({
          categories: [
            { id: 32991, name: 'Money, Banking, & Finance', parent_id: 0 },
            { id: 10, name: 'Population, Employment, & Labor Markets', parent_id: 0 },
          ],
        })
      )

    vi.mocked(ky.get).mockReturnValue({
      json: jsonFn,
    } as any)

    const provider = createFredProvider('test-key', 'https://api.stlouisfed.org/fred', {
      rateLimitMinTime: 0,
    })
    const result = await provider.fetchCategories!() as EconomicCategory

    expect(result.id).toBe(0)
    expect(result.name).toBe('Categories')
    expect(result.parentId).toBeNull()
    expect(result.children).toHaveLength(2)
    expect(result.children![0].id).toBe(32991)
    expect(result.children![0].name).toBe('Money, Banking, & Finance')
    expect(result.children![1].id).toBe(10)
    expect(result.source).toBe('fred')
  })

  it('fetchReleases returns release list', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        releases: [
          {
            id: 53,
            name: 'Gross Domestic Product',
            press_release: true,
            link: 'https://www.bea.gov/data/gdp/gross-domestic-product',
            last_updated: '2026-03-27',
          },
        ],
      }),
    } as any)

    const provider = createFredProvider('test-key', 'https://api.stlouisfed.org/fred', {
      rateLimitMinTime: 0,
    })
    const result = await provider.fetchReleases!() as EconomicRelease[]

    expect(result).toHaveLength(1)
    expect(result[0].id).toBe(53)
    expect(result[0].name).toBe('Gross Domestic Product')
    expect(result[0].pressRelease).toBe(true)
    expect(result[0].link).toBe('https://www.bea.gov/data/gdp/gross-domestic-product')
    expect(result[0].lastUpdated).toBe('2026-03-27')
    expect(result[0].source).toBe('fred')
  })
})

describe('FredProvider.fetchGeoSeries', () => {
  it('returns parsed geo series data', async () => {
    vi.mocked(ky.get).mockReturnValue({
      json: vi.fn().mockResolvedValue({
        meta: { title: 'Unemployment Rate' },
        data: {
          '2026-01-01': [
            { region: 'Alabama', code: '01', value: '3.2', series_id: 'ALUR' },
            { region: 'Alaska', code: '02', value: '6.1', series_id: 'AKUR' },
          ],
        },
      }),
    } as any)
    const provider = createFredProvider('test-key', 'https://api.stlouisfed.org/fred', { rateLimitMinTime: 0 })
    const result = await provider.fetchGeoSeries!('UNRATE')
    expect(result).toHaveLength(2)
    expect(result[0].region).toBe('Alabama')
    expect(result[0].code).toBe('01')
    expect(result[0].value).toBe(3.2)
    expect(result[0].date).toBe('2026-01-01')
    expect(result[0].source).toBe('fred')
  })
})
