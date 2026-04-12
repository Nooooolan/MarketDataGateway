import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import { loadConfig } from './config/loader.js'
import { createAlphaVantageProvider } from './providers/alphavantage.js'
import { createFinnhubProvider } from './providers/finnhub.js'
import { createFmpProvider } from './providers/fmp.js'
import { createMarketauxProvider } from './providers/marketaux.js'
import { createTwelveDataProvider } from './providers/twelvedata.js'
import { createFredProvider } from './providers/fred.js'
import { createYFinanceProvider } from './providers/yfinance.js'
import { createAggregateRouter } from './routes/aggregate.js'
import { createProviderRouter } from './routes/provider.js'
import type { Provider } from './providers/base.js'

const config = loadConfig()
const p = config.providers

const DEFAULTS = {
  alphavantage: 'https://www.alphavantage.co',
  finnhub: 'https://finnhub.io/api/v1',
  fmp: 'https://financialmodelingprep.com/api/v3',
  marketaux: 'https://api.marketaux.com/v1',
  twelvedata: 'https://api.twelvedata.com',
  fred: 'https://api.stlouisfed.org/fred',
} as const

const providers: Provider[] = []
if (p.alphavantage?.enabled) providers.push(createAlphaVantageProvider(p.alphavantage.apiKey, p.alphavantage.baseUrl ?? DEFAULTS.alphavantage))
if (p.finnhub?.enabled) providers.push(createFinnhubProvider(p.finnhub.apiKey, p.finnhub.baseUrl ?? DEFAULTS.finnhub))
if (p.fmp?.enabled) providers.push(createFmpProvider(p.fmp.apiKey, p.fmp.baseUrl ?? DEFAULTS.fmp))
if (p.marketaux?.enabled) providers.push(createMarketauxProvider(p.marketaux.apiKey, p.marketaux.baseUrl ?? DEFAULTS.marketaux))
if (p.twelvedata?.enabled) providers.push(createTwelveDataProvider(p.twelvedata.apiKey, p.twelvedata.baseUrl ?? DEFAULTS.twelvedata))
if (p.fred?.enabled) providers.push(createFredProvider(p.fred.apiKey, p.fred.baseUrl ?? DEFAULTS.fred))
if (p.yfinance?.enabled) providers.push(createYFinanceProvider())

const app = new Hono()
app.route('/v1/aggregate', createAggregateRouter(providers))
app.route('/v1/provider', createProviderRouter(providers))

const ALL_PROVIDER_NAMES = ['alphavantage', 'finnhub', 'fmp', 'marketaux', 'twelvedata', 'fred', 'yfinance'] as const
const enabledMap = new Map(providers.map(prov => [prov.name, prov]))

app.get('/healthz', c => {
  return c.json({
    status: 'ok',
    providers: Object.fromEntries(
      ALL_PROVIDER_NAMES.map(name => {
        const prov = enabledMap.get(name)
        if (!prov) {
          return [name, { enabled: false, capabilities: [] }]
        }
        return [name, {
          enabled: true,
          capabilities: Object.keys(prov)
            .filter(k => k.startsWith('fetch') && typeof (prov as any)[k] === 'function'),
        }]
      })
    ),
  })
})

serve({ fetch: app.fetch, port: config.server.port }, () => {
  console.log(`market-data-gateway listening on :${config.server.port}`)
})
