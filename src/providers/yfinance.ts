import YahooFinanceClass from 'yahoo-finance2'
import type {
  Provider, QuoteResult, OHLCVBar, FundamentalsResult,
  FinancialStatement, InsiderTransaction, NewsItem, StatementFrequency,
} from './base.js'

// yahoo-finance2 v3 requires instantiation — static methods throw at runtime.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const yahooFinance = new (YahooFinanceClass as any)()

/** Extract numeric value from Yahoo Finance's {raw, fmt} wrapper, or return as-is. */
function extractRaw(value: unknown): unknown {
  if (typeof value === 'object' && value !== null && 'raw' in value) {
    return (value as { raw: unknown }).raw
  }
  return value
}

/** Flatten a Yahoo Finance quoteSummary module, extracting .raw from wrapped values. */
function flattenModule(module: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(module)
      .filter(([k]) => k !== 'maxAge')
      .map(([k, v]) => [k, extractRaw(v)])
  )
}

const EXCLUDED_TS_KEYS = new Set(['TYPE', 'date', 'periodType', 'currencyCode', 'maxAge'])

/** Use fundamentalsTimeSeries (quoteSummary financial submodules are deprecated since Nov 2024). */
async function fetchStatementTimeSeries(
  symbol: string,
  freq: StatementFrequency,
  module: 'balance-sheet' | 'cash-flow' | 'financials',
  currDate?: string,
): Promise<FinancialStatement> {
  const period2 = currDate ?? new Date().toISOString().split('T')[0]
  const yearsBack = freq === 'annual' ? 5 : 2
  const p1 = new Date(period2)
  p1.setFullYear(p1.getFullYear() - yearsBack)
  const period1 = p1.toISOString().split('T')[0]

  const rows = await yahooFinance.fundamentalsTimeSeries(symbol, {
    type: freq,
    period1,
    period2,
    module,
  })

  const cutoff = currDate ? new Date(currDate) : null
  const filtered = cutoff
    ? rows.filter((r: any) => new Date(r.date) <= cutoff)
    : rows

  return {
    symbol,
    freq,
    reports: filtered.map((r: any) => {
      const entries = Object.entries(r)
        .filter(([k]) => !EXCLUDED_TS_KEYS.has(k))
        .map(([k, v]) => [k, v])
      return {
        fiscalDateEnding: new Date(r.date).toISOString().split('T')[0],
        ...Object.fromEntries(entries),
      }
    }),
    source: 'yfinance',
  }
}

export function createYFinanceProvider(): Provider {
  return {
    name: 'yfinance',

    fetchQuote: async (symbol: string): Promise<QuoteResult> => {
      const q = await yahooFinance.quote(symbol)
      return {
        symbol,
        price: q.regularMarketPrice ?? 0,
        change: q.regularMarketChange ?? 0,
        changePercent: q.regularMarketChangePercent ?? 0,
        timestamp: (q.regularMarketTime ?? new Date()).toISOString(),
        source: 'yfinance',
      }
    },

    fetchOHLCV: async (symbol: string, startDate: string, endDate: string): Promise<OHLCVBar[]> => {
      const history = await yahooFinance.historical(symbol, { period1: startDate, period2: endDate })
      return (history as any[]).map((bar: any) => {
        const adjClose = bar.adjClose ?? bar.close
        const adjFactor = bar.close === 0 ? 1 : adjClose / bar.close
        return {
          date: bar.date.toISOString().split('T')[0],
          open: bar.open * adjFactor,
          high: bar.high * adjFactor,
          low: bar.low * adjFactor,
          close: adjClose,
          volume: bar.volume,
          source: 'yfinance',
        }
      })
    },

    fetchFundamentals: async (symbol: string, _currDate?: string): Promise<FundamentalsResult> => {
      const summary = await yahooFinance.quoteSummary(symbol, {
        modules: ['summaryDetail', 'financialData', 'defaultKeyStatistics'],
      })
      const flat: Record<string, unknown> = {}
      for (const mod of [summary.summaryDetail, summary.financialData, summary.defaultKeyStatistics]) {
        if (mod) Object.assign(flat, flattenModule(mod as Record<string, unknown>))
      }
      return { symbol, ...flat, source: 'yfinance' } as FundamentalsResult
    },

    fetchBalanceSheet: async (symbol: string, freq: StatementFrequency = 'quarterly', currDate?: string): Promise<FinancialStatement> => {
      return fetchStatementTimeSeries(symbol, freq, 'balance-sheet', currDate)
    },

    fetchCashFlow: async (symbol: string, freq: StatementFrequency = 'quarterly', currDate?: string): Promise<FinancialStatement> => {
      return fetchStatementTimeSeries(symbol, freq, 'cash-flow', currDate)
    },

    fetchIncomeStatement: async (symbol: string, freq: StatementFrequency = 'quarterly', currDate?: string): Promise<FinancialStatement> => {
      return fetchStatementTimeSeries(symbol, freq, 'financials', currDate)
    },

    fetchInsiderTransactions: async (symbol: string): Promise<InsiderTransaction[]> => {
      const summary = await yahooFinance.quoteSummary(symbol, { modules: ['insiderTransactions'] })
      const transactions = (summary as any).insiderTransactions?.transactions ?? []
      return transactions.map((t: any) => ({
        date: new Date(t.startDate).toISOString().split('T')[0],
        insider: t.filerName ?? '',
        title: t.filerRelation ?? '',
        transactionType: t.transactionText ?? '',
        shares: (extractRaw(t.shares) as number) ?? 0,
        value: (extractRaw(t.value) as number) ?? 0,
        source: 'yfinance',
      }))
    },

    fetchNews: async (symbol: string, _startDate?: string, _endDate?: string, limit = 10): Promise<NewsItem[]> => {
      const result = await yahooFinance.search(symbol, { newsCount: Math.min(limit, 20) })
      return ((result.news ?? []) as any[]).slice(0, limit).map((item: any) => ({
        title: item.title,
        url: item.link,
        publishedAt: item.providerPublishTime.toISOString(),
        summary: undefined,
        source: 'yfinance',
      }))
    },

    fetchGlobalNews: async (_currDate: string, _lookbackDays = 7, limit = 10): Promise<NewsItem[]> => {
      const keywords = ['stock market', 'federal reserve', 'inflation', 'global markets']
      const allItems: NewsItem[] = []
      const seen = new Set<string>()

      for (const kw of keywords) {
        if (allItems.length >= limit) break
        const result = await yahooFinance.search(kw, { newsCount: 10 })
        for (const item of (result.news ?? []) as any[]) {
          if (!seen.has(item.link)) {
            seen.add(item.link)
            allItems.push({
              title: item.title,
              url: item.link,
              publishedAt: item.providerPublishTime.toISOString(),
              source: 'yfinance',
            })
          }
        }
      }
      return allItems.slice(0, limit)
    },
  }
}
