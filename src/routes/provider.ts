import { Hono } from 'hono'
import { HTTPError, TimeoutError } from 'ky'
import type { Provider } from '../providers/base.js'

function errorResponse(error: unknown): { status: number; message: string } {
  if (error instanceof HTTPError) return { status: error.response.status, message: error.message }
  if (error instanceof TimeoutError) return { status: 504, message: 'Provider request timed out' }
  return { status: 500, message: error instanceof Error ? error.message : 'Unknown error' }
}

export function createProviderRouter(providers: Provider[]) {
  const app = new Hono()
  const registry = new Map(providers.map(p => [p.name, p]))

  app.get('/fred/series-search', async c => {
    const provider = registry.get('fred')
    if (!provider?.fetchSeriesSearch) return c.json({ error: 'FRED provider not enabled or does not support series search' }, 404)
    const q = c.req.query('q') ?? ''
    const limit = Math.max(1, Number(c.req.query('limit')) || 20)
    try {
      return c.json(await provider.fetchSeriesSearch(q, limit))
    } catch (err) {
      const { status, message } = errorResponse(err)
      return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
    }
  })

  app.get('/fred/series-metadata/:seriesId', async c => {
    const provider = registry.get('fred')
    if (!provider?.fetchSeriesMetadata) return c.json({ error: 'FRED provider not enabled or does not support series metadata' }, 404)
    const seriesId = c.req.param('seriesId')
    try {
      return c.json(await provider.fetchSeriesMetadata(seriesId))
    } catch (err) {
      const { status, message } = errorResponse(err)
      return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
    }
  })

  app.get('/fred/categories/:categoryId?', async c => {
    const provider = registry.get('fred')
    if (!provider?.fetchCategories) return c.json({ error: 'FRED provider not enabled or does not support categories' }, 404)
    const categoryId = Number(c.req.param('categoryId')) || 0
    try {
      return c.json(await provider.fetchCategories(categoryId))
    } catch (err) {
      const { status, message } = errorResponse(err)
      return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
    }
  })

  app.get('/fred/releases', async c => {
    const provider = registry.get('fred')
    if (!provider?.fetchReleases) return c.json({ error: 'FRED provider not enabled or does not support releases' }, 404)
    const limit = Math.max(1, Number(c.req.query('limit')) || 20)
    try {
      return c.json(await provider.fetchReleases(limit))
    } catch (err) {
      const { status, message } = errorResponse(err)
      return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
    }
  })

  app.get('/fred/series/:seriesId', async c => {
    const provider = registry.get('fred')
    if (!provider?.fetchEconomicSeries) return c.json({ error: 'FRED provider not enabled' }, 404)
    const seriesId = c.req.param('seriesId')
    try {
      return c.json(await provider.fetchEconomicSeries(seriesId))
    } catch (err) {
      const { status, message } = errorResponse(err)
      return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
    }
  })

  app.get('/:source/quote/:symbol', async c => {
    const source = c.req.param('source')
    const symbol = c.req.param('symbol')
    const provider = registry.get(source)
    if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
    if (!provider.fetchQuote) return c.json({ error: `Provider '${source}' does not support quotes` }, 400)
    try {
      return c.json(await provider.fetchQuote(symbol))
    } catch (err) {
      const { status, message } = errorResponse(err)
      return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
    }
  })

  app.get('/:source/news/:symbol', async c => {
    const source = c.req.param('source')
    const symbol = c.req.param('symbol')
    const startDate = c.req.query('start')
    const endDate = c.req.query('end')
    const limit = Math.max(1, Number(c.req.query('limit')) || 10)
    const provider = registry.get(source)
    if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
    if (!provider.fetchNews) return c.json({ error: `Provider '${source}' does not support news` }, 400)
    try {
      return c.json(await provider.fetchNews(symbol, startDate, endDate, limit))
    } catch (err) {
      const { status, message } = errorResponse(err)
      return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
    }
  })

  app.get('/:source/ohlcv/:symbol', async c => {
    const source = c.req.param('source')
    const symbol = c.req.param('symbol')
    const start = c.req.query('start')
    const end = c.req.query('end')
    if (!start || !end) return c.json({ error: 'start and end query parameters are required' }, 400)
    const provider = registry.get(source)
    if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
    if (!provider.fetchOHLCV) return c.json({ error: `Provider '${source}' does not support fetchOHLCV` }, 400)
    try {
      return c.json(await provider.fetchOHLCV(symbol, start, end))
    } catch (err) {
      const { status, message } = errorResponse(err)
      return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
    }
  })

  app.get('/:source/fundamentals/:symbol', async c => {
    const source = c.req.param('source')
    const symbol = c.req.param('symbol')
    const currDate = c.req.query('currDate')
    const provider = registry.get(source)
    if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
    if (!provider.fetchFundamentals) return c.json({ error: `Provider '${source}' does not support fetchFundamentals` }, 400)
    try {
      return c.json(await provider.fetchFundamentals(symbol, currDate))
    } catch (err) {
      const { status, message } = errorResponse(err)
      return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
    }
  })

  app.get('/:source/balance-sheet/:symbol', async c => {
    const source = c.req.param('source')
    const symbol = c.req.param('symbol')
    const freq = (c.req.query('freq') ?? 'quarterly') as 'quarterly' | 'annual'
    const currDate = c.req.query('currDate')
    const provider = registry.get(source)
    if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
    if (!provider.fetchBalanceSheet) return c.json({ error: `Provider '${source}' does not support fetchBalanceSheet` }, 400)
    try {
      return c.json(await provider.fetchBalanceSheet(symbol, freq, currDate))
    } catch (err) {
      const { status, message } = errorResponse(err)
      return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
    }
  })

  app.get('/:source/cash-flow/:symbol', async c => {
    const source = c.req.param('source')
    const symbol = c.req.param('symbol')
    const freq = (c.req.query('freq') ?? 'quarterly') as 'quarterly' | 'annual'
    const currDate = c.req.query('currDate')
    const provider = registry.get(source)
    if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
    if (!provider.fetchCashFlow) return c.json({ error: `Provider '${source}' does not support fetchCashFlow` }, 400)
    try {
      return c.json(await provider.fetchCashFlow(symbol, freq, currDate))
    } catch (err) {
      const { status, message } = errorResponse(err)
      return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
    }
  })

  app.get('/:source/income-statement/:symbol', async c => {
    const source = c.req.param('source')
    const symbol = c.req.param('symbol')
    const freq = (c.req.query('freq') ?? 'quarterly') as 'quarterly' | 'annual'
    const currDate = c.req.query('currDate')
    const provider = registry.get(source)
    if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
    if (!provider.fetchIncomeStatement) return c.json({ error: `Provider '${source}' does not support fetchIncomeStatement` }, 400)
    try {
      return c.json(await provider.fetchIncomeStatement(symbol, freq, currDate))
    } catch (err) {
      const { status, message } = errorResponse(err)
      return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
    }
  })

  app.get('/:source/insider-transactions/:symbol', async c => {
    const source = c.req.param('source')
    const symbol = c.req.param('symbol')
    const provider = registry.get(source)
    if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
    if (!provider.fetchInsiderTransactions) return c.json({ error: `Provider '${source}' does not support fetchInsiderTransactions` }, 400)
    try {
      return c.json(await provider.fetchInsiderTransactions(symbol))
    } catch (err) {
      const { status, message } = errorResponse(err)
      return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
    }
  })

  app.get('/:source/analyst-ratings/:symbol', async c => {
    const source = c.req.param('source')
    const symbol = c.req.param('symbol')
    const provider = registry.get(source)
    if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
    if (!provider.fetchAnalystRatings) return c.json({ error: `Provider '${source}' does not support fetchAnalystRatings` }, 400)
    try {
      return c.json(await provider.fetchAnalystRatings(symbol))
    } catch (err) {
      const { status, message } = errorResponse(err)
      return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
    }
  })

  app.get('/:source/price-target/:symbol', async c => {
    const source = c.req.param('source')
    const symbol = c.req.param('symbol')
    const provider = registry.get(source)
    if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
    if (!provider.fetchPriceTarget) return c.json({ error: `Provider '${source}' does not support fetchPriceTarget` }, 400)
    try {
      return c.json(await provider.fetchPriceTarget(symbol))
    } catch (err) {
      const { status, message } = errorResponse(err)
      return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
    }
  })

  app.get('/:source/eps-estimates/:symbol', async c => {
    const source = c.req.param('source')
    const symbol = c.req.param('symbol')
    const provider = registry.get(source)
    if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
    if (!provider.fetchEpsEstimates) return c.json({ error: `Provider '${source}' does not support fetchEpsEstimates` }, 400)
    try {
      return c.json(await provider.fetchEpsEstimates(symbol))
    } catch (err) {
      const { status, message } = errorResponse(err)
      return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
    }
  })

  app.get('/:source/earnings/:symbol', async c => {
    const source = c.req.param('source')
    const symbol = c.req.param('symbol')
    const provider = registry.get(source)
    if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
    if (!provider.fetchEarnings) return c.json({ error: `Provider '${source}' does not support fetchEarnings` }, 400)
    try {
      return c.json(await provider.fetchEarnings(symbol))
    } catch (err) {
      const { status, message } = errorResponse(err)
      return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
    }
  })

  app.get('/:source/earnings-calendar', async c => {
    const source = c.req.param('source')
    const from = c.req.query('from')
    const to = c.req.query('to')
    const symbol = c.req.query('symbol')
    const provider = registry.get(source)
    if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
    if (!provider.fetchEarningsCalendar) return c.json({ error: `Provider '${source}' does not support fetchEarningsCalendar` }, 400)
    try {
      return c.json(await provider.fetchEarningsCalendar(from, to, symbol))
    } catch (err) {
      const { status, message } = errorResponse(err)
      return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
    }
  })

  app.get('/:source/dividends/:symbol', async c => {
    const source = c.req.param('source')
    const symbol = c.req.param('symbol')
    const from = c.req.query('from')
    const to = c.req.query('to')
    const provider = registry.get(source)
    if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
    if (!provider.fetchDividends) return c.json({ error: `Provider '${source}' does not support fetchDividends` }, 400)
    try {
      return c.json(await provider.fetchDividends(symbol, from, to))
    } catch (err) {
      const { status, message } = errorResponse(err)
      return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
    }
  })

  app.get('/:source/splits/:symbol', async c => {
    const source = c.req.param('source')
    const symbol = c.req.param('symbol')
    const from = c.req.query('from')
    const to = c.req.query('to')
    const provider = registry.get(source)
    if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
    if (!provider.fetchSplits) return c.json({ error: `Provider '${source}' does not support fetchSplits` }, 400)
    try {
      return c.json(await provider.fetchSplits(symbol, from, to))
    } catch (err) {
      const { status, message } = errorResponse(err)
      return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
    }
  })

  app.get('/:source/forex-quote', async c => {
    const source = c.req.param('source')
    const pair = c.req.query('pair')
    if (!pair) return c.json({ error: 'pair query parameter is required' }, 400)
    const provider = registry.get(source)
    if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
    if (!provider.fetchForexQuote) return c.json({ error: `Provider '${source}' does not support fetchForexQuote` }, 400)
    try { return c.json(await provider.fetchForexQuote(pair)) }
    catch (err) { const { status, message } = errorResponse(err); return c.json({ error: message }, status as 400|401|403|404|429|500|504) }
  })

  app.get('/:source/forex-ohlcv', async c => {
    const source = c.req.param('source')
    const pair = c.req.query('pair')
    const start = c.req.query('start')
    const end = c.req.query('end')
    if (!pair) return c.json({ error: 'pair query parameter is required' }, 400)
    if (!start || !end) return c.json({ error: 'start and end query parameters are required' }, 400)
    const provider = registry.get(source)
    if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
    if (!provider.fetchForexOHLCV) return c.json({ error: `Provider '${source}' does not support fetchForexOHLCV` }, 400)
    try { return c.json(await provider.fetchForexOHLCV(pair, start, end)) }
    catch (err) { const { status, message } = errorResponse(err); return c.json({ error: message }, status as 400|401|403|404|429|500|504) }
  })

  app.get('/:source/crypto-quote', async c => {
    const source = c.req.param('source')
    const pair = c.req.query('pair')
    if (!pair) return c.json({ error: 'pair query parameter is required' }, 400)
    const provider = registry.get(source)
    if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
    if (!provider.fetchCryptoQuote) return c.json({ error: `Provider '${source}' does not support fetchCryptoQuote` }, 400)
    try { return c.json(await provider.fetchCryptoQuote(pair)) }
    catch (err) { const { status, message } = errorResponse(err); return c.json({ error: message }, status as 400|401|403|404|429|500|504) }
  })

  app.get('/:source/crypto-ohlcv', async c => {
    const source = c.req.param('source')
    const pair = c.req.query('pair')
    const start = c.req.query('start')
    const end = c.req.query('end')
    if (!pair) return c.json({ error: 'pair query parameter is required' }, 400)
    if (!start || !end) return c.json({ error: 'start and end query parameters are required' }, 400)
    const provider = registry.get(source)
    if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
    if (!provider.fetchCryptoOHLCV) return c.json({ error: `Provider '${source}' does not support fetchCryptoOHLCV` }, 400)
    try { return c.json(await provider.fetchCryptoOHLCV(pair, start, end)) }
    catch (err) { const { status, message } = errorResponse(err); return c.json({ error: message }, status as 400|401|403|404|429|500|504) }
  })

  app.get('/:source/commodity-quote/:symbol', async c => {
    const source = c.req.param('source')
    const symbol = c.req.param('symbol')
    const provider = registry.get(source)
    if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
    if (!provider.fetchCommodityQuote) return c.json({ error: `Provider '${source}' does not support fetchCommodityQuote` }, 400)
    try { return c.json(await provider.fetchCommodityQuote(symbol)) }
    catch (err) { const { status, message } = errorResponse(err); return c.json({ error: message }, status as 400|401|403|404|429|500|504) }
  })

  app.get('/:source/commodity-ohlcv/:symbol', async c => {
    const source = c.req.param('source')
    const symbol = c.req.param('symbol')
    const start = c.req.query('start')
    const end = c.req.query('end')
    if (!start || !end) return c.json({ error: 'start and end query parameters are required' }, 400)
    const provider = registry.get(source)
    if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
    if (!provider.fetchCommodityOHLCV) return c.json({ error: `Provider '${source}' does not support fetchCommodityOHLCV` }, 400)
    try { return c.json(await provider.fetchCommodityOHLCV(symbol, start, end)) }
    catch (err) { const { status, message } = errorResponse(err); return c.json({ error: message }, status as 400|401|403|404|429|500|504) }
  })

  app.get('/:source/etf-profile/:symbol', async c => {
    const source = c.req.param('source')
    const symbol = c.req.param('symbol')
    const provider = registry.get(source)
    if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
    if (!provider.fetchETFProfile) return c.json({ error: `Provider '${source}' does not support fetchETFProfile` }, 400)
    try { return c.json(await provider.fetchETFProfile(symbol)) }
    catch (err) { const { status, message } = errorResponse(err); return c.json({ error: message }, status as 400|401|403|404|429|500|504) }
  })

  app.get('/:source/etf-holdings/:symbol', async c => {
    const source = c.req.param('source')
    const symbol = c.req.param('symbol')
    const provider = registry.get(source)
    if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
    if (!provider.fetchETFHoldings) return c.json({ error: `Provider '${source}' does not support fetchETFHoldings` }, 400)
    try { return c.json(await provider.fetchETFHoldings(symbol)) }
    catch (err) { const { status, message } = errorResponse(err); return c.json({ error: message }, status as 400|401|403|404|429|500|504) }
  })

  app.get('/:source/global-news', async c => {
    const source = c.req.param('source')
    const currDate = c.req.query('currDate') ?? new Date().toISOString().split('T')[0]
    const lookback = Math.max(1, Number(c.req.query('lookback')) || 7)
    const limit = Math.max(1, Number(c.req.query('limit')) || 10)
    const provider = registry.get(source)
    if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
    if (!provider.fetchGlobalNews) return c.json({ error: `Provider '${source}' does not support fetchGlobalNews` }, 400)
    try {
      return c.json(await provider.fetchGlobalNews(currDate, lookback, limit))
    } catch (err) {
      const { status, message } = errorResponse(err)
      return c.json({ error: message }, status as 400 | 401 | 403 | 404 | 429 | 500 | 504)
    }
  })

  app.get('/:source/technical-indicator/:symbol', async c => {
    const source = c.req.param('source')
    const symbol = c.req.param('symbol')
    const indicator = c.req.query('indicator')
    if (!indicator) return c.json({ error: 'indicator query parameter is required' }, 400)
    const timePeriod = Number(c.req.query('timePeriod')) || 20
    const startDate = c.req.query('start')
    const endDate = c.req.query('end')
    const provider = registry.get(source)
    if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
    if (!provider.fetchTechnicalIndicator) return c.json({ error: `Provider '${source}' does not support fetchTechnicalIndicator` }, 400)
    try { return c.json(await provider.fetchTechnicalIndicator(symbol, indicator, timePeriod, startDate, endDate)) }
    catch (err) { const { status, message } = errorResponse(err); return c.json({ error: message }, status as 400|401|403|404|429|500|504) }
  })

  app.get('/:source/institutional-holders/:symbol', async c => {
    const source = c.req.param('source')
    const symbol = c.req.param('symbol')
    const provider = registry.get(source)
    if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
    if (!provider.fetchInstitutionalHolders) return c.json({ error: `Provider '${source}' does not support fetchInstitutionalHolders` }, 400)
    try { return c.json(await provider.fetchInstitutionalHolders(symbol)) }
    catch (err) { const { status, message } = errorResponse(err); return c.json({ error: message }, status as 400|401|403|404|429|500|504) }
  })

  app.get('/:source/sec-filings/:symbol', async c => {
    const source = c.req.param('source')
    const symbol = c.req.param('symbol')
    const form = c.req.query('form')
    const limit = Math.max(1, Number(c.req.query('limit')) || 20)
    const provider = registry.get(source)
    if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
    if (!provider.fetchSECFilings) return c.json({ error: `Provider '${source}' does not support fetchSECFilings` }, 400)
    try { return c.json(await provider.fetchSECFilings(symbol, form, limit)) }
    catch (err) { const { status, message } = errorResponse(err); return c.json({ error: message }, status as 400|401|403|404|429|500|504) }
  })

  app.get('/:source/market-movers', async c => {
    const source = c.req.param('source')
    const provider = registry.get(source)
    if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
    if (!provider.fetchMarketMovers) return c.json({ error: `Provider '${source}' does not support fetchMarketMovers` }, 400)
    try { return c.json(await provider.fetchMarketMovers()) }
    catch (err) { const { status, message } = errorResponse(err); return c.json({ error: message }, status as 400|401|403|404|429|500|504) }
  })

  app.get('/:source/options-chain/:symbol', async c => {
    const source = c.req.param('source')
    const symbol = c.req.param('symbol')
    const expirationDate = c.req.query('expiration')
    const provider = registry.get(source)
    if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
    if (!provider.fetchOptionsChain) return c.json({ error: `Provider '${source}' does not support fetchOptionsChain` }, 400)
    try { return c.json(await provider.fetchOptionsChain(symbol, expirationDate)) }
    catch (err) { const { status, message } = errorResponse(err); return c.json({ error: message }, status as 400|401|403|404|429|500|504) }
  })

  app.get('/:source/esg/:symbol', async c => {
    const source = c.req.param('source')
    const symbol = c.req.param('symbol')
    const provider = registry.get(source)
    if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
    if (!provider.fetchESGScores) return c.json({ error: `Provider '${source}' does not support fetchESGScores` }, 400)
    try { return c.json(await provider.fetchESGScores(symbol)) }
    catch (err) { const { status, message } = errorResponse(err); return c.json({ error: message }, status as 400|401|403|404|429|500|504) }
  })

  app.get('/:source/entity-stats/:symbol', async c => {
    const source = c.req.param('source')
    const symbol = c.req.param('symbol')
    const provider = registry.get(source)
    if (!provider) return c.json({ error: `Provider '${source}' not found or not enabled` }, 404)
    if (!provider.fetchEntityStats) return c.json({ error: `Provider '${source}' does not support fetchEntityStats` }, 400)
    try { return c.json(await provider.fetchEntityStats(symbol)) }
    catch (err) { const { status, message } = errorResponse(err); return c.json({ error: message }, status as 400|401|403|404|429|500|504) }
  })

  app.get('/fred/geo-series/:seriesId', async c => {
    const provider = registry.get('fred')
    if (!provider?.fetchGeoSeries) return c.json({ error: 'FRED provider not enabled or does not support geo series' }, 404)
    const seriesId = c.req.param('seriesId')
    const date = c.req.query('date')
    try { return c.json(await provider.fetchGeoSeries(seriesId, date)) }
    catch (err) { const { status, message } = errorResponse(err); return c.json({ error: message }, status as 400|401|403|404|429|500|504) }
  })

  return app
}
