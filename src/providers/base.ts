export interface QuoteResult {
  symbol: string
  price: number
  change: number
  changePercent: number
  timestamp: string
  source: string
}

export interface NewsItem {
  title: string
  url: string
  publishedAt: string
  summary?: string
  source: string
}

export interface EconomicSeriesResult {
  seriesId: string
  value: number
  date: string
  source: string
}

export interface ProviderError {
  source: string
  reason: 'rate_limit' | 'auth_error' | 'timeout' | 'parse_error' | 'unknown'
  message: string
}

export type StatementFrequency = 'quarterly' | 'annual'

export interface OHLCVBar {
  date: string        // YYYY-MM-DD
  open: number
  high: number
  low: number
  close: number       // Always split & dividend adjusted
  volume: number
  source: string
}

export interface FundamentalsResult {
  symbol: string
  [key: string]: unknown
  source: string
}

export interface FinancialStatement {
  symbol: string
  freq: StatementFrequency
  reports: Array<{
    fiscalDateEnding: string
    [key: string]: unknown
  }>
  source: string
}

export interface InsiderTransaction {
  date: string
  insider: string
  title: string
  transactionType: string
  shares: number
  value: number
  source: string
}

// === New FRED types ===

export interface EconomicSeriesInfo {
  seriesId: string
  title: string
  frequency: string
  units: string
  seasonalAdjustment: string
  lastUpdated: string
  observationStart: string
  observationEnd: string
  source: string
}

export interface EconomicCategory {
  id: number
  name: string
  parentId: number | null
  children?: EconomicCategory[]
  source: string
}

export interface EconomicRelease {
  id: number
  name: string
  pressRelease: boolean
  link?: string
  lastUpdated: string
  nextRelease?: string
  source: string
}

// === Capability interfaces ===

export interface BaseProvider {
  name: string
}

export interface QuoteCapability {
  fetchQuote(symbol: string): Promise<QuoteResult>
}

export interface OHLCVCapability {
  fetchOHLCV(symbol: string, startDate: string, endDate: string): Promise<OHLCVBar[]>
}

export interface NewsCapability {
  fetchNews(symbol: string, startDate?: string, endDate?: string, limit?: number): Promise<NewsItem[]>
}

export interface GlobalNewsCapability {
  fetchGlobalNews(currDate: string, lookbackDays?: number, limit?: number): Promise<NewsItem[]>
}

export interface FundamentalsCapability {
  fetchFundamentals(symbol: string, currDate?: string): Promise<FundamentalsResult>
}

export interface BalanceSheetCapability {
  fetchBalanceSheet(symbol: string, freq: StatementFrequency, currDate?: string): Promise<FinancialStatement>
}

export interface CashFlowCapability {
  fetchCashFlow(symbol: string, freq: StatementFrequency, currDate?: string): Promise<FinancialStatement>
}

export interface IncomeStatementCapability {
  fetchIncomeStatement(symbol: string, freq: StatementFrequency, currDate?: string): Promise<FinancialStatement>
}

export interface InsiderTransactionsCapability {
  fetchInsiderTransactions(symbol: string): Promise<InsiderTransaction[]>
}

export interface EconomicDataCapability {
  fetchEconomicSeries(seriesId: string): Promise<EconomicSeriesResult[]>
  fetchSeriesSearch?(query: string, limit?: number): Promise<EconomicSeriesInfo[]>
  fetchSeriesMetadata?(seriesId: string): Promise<EconomicSeriesInfo>
  fetchCategories?(categoryId?: number): Promise<EconomicCategory>
  fetchReleases?(limit?: number): Promise<EconomicRelease[]>
}

// === Combined Provider type ===

export type Provider = BaseProvider & Partial<
  QuoteCapability &
  OHLCVCapability &
  NewsCapability &
  GlobalNewsCapability &
  FundamentalsCapability &
  BalanceSheetCapability &
  CashFlowCapability &
  IncomeStatementCapability &
  InsiderTransactionsCapability &
  EconomicDataCapability
>

// === Type guards ===

export function hasQuote(p: Provider): p is Provider & QuoteCapability {
  return typeof p.fetchQuote === 'function'
}
export function hasOHLCV(p: Provider): p is Provider & OHLCVCapability {
  return typeof p.fetchOHLCV === 'function'
}
export function hasNews(p: Provider): p is Provider & NewsCapability {
  return typeof p.fetchNews === 'function'
}
export function hasGlobalNews(p: Provider): p is Provider & GlobalNewsCapability {
  return typeof p.fetchGlobalNews === 'function'
}
export function hasFundamentals(p: Provider): p is Provider & FundamentalsCapability {
  return typeof p.fetchFundamentals === 'function'
}
export function hasBalanceSheet(p: Provider): p is Provider & BalanceSheetCapability {
  return typeof p.fetchBalanceSheet === 'function'
}
export function hasCashFlow(p: Provider): p is Provider & CashFlowCapability {
  return typeof p.fetchCashFlow === 'function'
}
export function hasIncomeStatement(p: Provider): p is Provider & IncomeStatementCapability {
  return typeof p.fetchIncomeStatement === 'function'
}
export function hasInsiderTransactions(p: Provider): p is Provider & InsiderTransactionsCapability {
  return typeof p.fetchInsiderTransactions === 'function'
}
export function hasEconomicSeries(p: Provider): p is Provider & Pick<EconomicDataCapability, 'fetchEconomicSeries'> {
  return typeof p.fetchEconomicSeries === 'function'
}
export function hasSeriesSearch(p: Provider): boolean {
  return typeof p.fetchSeriesSearch === 'function'
}
export function hasSeriesMetadata(p: Provider): boolean {
  return typeof p.fetchSeriesMetadata === 'function'
}
export function hasCategories(p: Provider): boolean {
  return typeof p.fetchCategories === 'function'
}
export function hasReleases(p: Provider): boolean {
  return typeof p.fetchReleases === 'function'
}
