import { Hono } from 'hono'
import { aggregateQuote, aggregateNews, aggregateOHLCV, aggregateFundamentals, aggregateEconomicSeries } from '../aggregator/index.js'
import type { Provider } from '../providers/base.js'

export function createAggregateRouter(providers: Provider[]) {
  const app = new Hono()

  app.get('/quote/:symbol', async c => {
    const symbol = c.req.param('symbol')
    return c.json(await aggregateQuote(providers, symbol))
  })

  app.get('/news/:symbol', async c => {
    const symbol = c.req.param('symbol')
    const limit = Math.max(1, Number(c.req.query('limit')) || 10)
    return c.json(await aggregateNews(providers, symbol, limit))
  })

  app.get('/ohlcv/:symbol', async c => {
    const symbol = c.req.param('symbol')
    const start = c.req.query('start')
    const end = c.req.query('end')
    if (!start || !end) return c.json({ error: 'start and end query parameters are required' }, 400)
    return c.json(await aggregateOHLCV(providers, symbol, start, end))
  })

  app.get('/fundamentals/:symbol', async c => {
    const symbol = c.req.param('symbol')
    const currDate = c.req.query('currDate')
    return c.json(await aggregateFundamentals(providers, symbol, currDate))
  })

  app.get('/economic-series/:seriesId', async c => {
    const seriesId = c.req.param('seriesId')
    return c.json(await aggregateEconomicSeries(providers, seriesId))
  })

  return app
}
