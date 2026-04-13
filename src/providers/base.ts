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
  close: number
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

// === Batch 2: Analysis & Valuation types ===

export interface AnalystRating {
  period: string
  buy: number
  hold: number
  sell: number
  strongBuy: number
  strongSell: number
  source: string
}

export interface PriceTarget {
  symbol: string
  targetHigh: number
  targetLow: number
  targetMean: number
  targetMedian: number
  source: string
}

export interface EpsEstimate {
  period: string
  epsAvg: number
  epsHigh: number
  epsLow: number
  numberAnalysts: number
  source: string
}

export interface EarningsResult {
  date: string
  epsActual: number | null
  epsEstimate: number | null
  surprise: number | null
  surprisePercent: number | null
  source: string
}

export interface EarningsEvent {
  symbol: string
  date: string
  epsEstimate: number | null
  revenueEstimate: number | null
  source: string
}

export interface DividendRecord {
  exDate: string
  amount: number
  paymentDate?: string
  declarationDate?: string
  source: string
}

export interface SplitRecord {
  date: string
  fromFactor: number
  toFactor: number
  source: string
}

// === Batch 3: Multi-Asset types ===

export interface ForexQuote {
  pair: string
  rate: number
  bid?: number
  ask?: number
  timestamp: string
  source: string
}

export interface CryptoQuote {
  pair: string
  price: number
  volume24h?: number
  marketCap?: number
  timestamp: string
  source: string
}

export interface CommodityQuote {
  symbol: string
  price: number
  change?: number
  changePercent?: number
  timestamp: string
  source: string
}

export interface ETFProfile {
  symbol: string
  name: string
  expenseRatio?: number
  aum?: number
  holdingsCount?: number
  source: string
  [key: string]: unknown
}

export interface ETFHolding {
  symbol: string
  name: string
  weight: number
  shares?: number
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

export interface AnalystRatingsCapability {
  fetchAnalystRatings(symbol: string): Promise<AnalystRating[]>
}
export interface PriceTargetCapability {
  fetchPriceTarget(symbol: string): Promise<PriceTarget>
}
export interface EpsEstimatesCapability {
  fetchEpsEstimates(symbol: string): Promise<EpsEstimate[]>
}
export interface EarningsCapability {
  fetchEarnings(symbol: string): Promise<EarningsResult[]>
}
export interface EarningsCalendarCapability {
  fetchEarningsCalendar(from?: string, to?: string, symbol?: string): Promise<EarningsEvent[]>
}
export interface DividendsCapability {
  fetchDividends(symbol: string, from?: string, to?: string): Promise<DividendRecord[]>
}
export interface SplitsCapability {
  fetchSplits(symbol: string, from?: string, to?: string): Promise<SplitRecord[]>
}

export interface ForexQuoteCapability { fetchForexQuote(pair: string): Promise<ForexQuote> }
export interface ForexOHLCVCapability { fetchForexOHLCV(pair: string, startDate: string, endDate: string): Promise<OHLCVBar[]> }
export interface CryptoQuoteCapability { fetchCryptoQuote(pair: string): Promise<CryptoQuote> }
export interface CryptoOHLCVCapability { fetchCryptoOHLCV(pair: string, startDate: string, endDate: string): Promise<OHLCVBar[]> }
export interface CommodityQuoteCapability { fetchCommodityQuote(symbol: string): Promise<CommodityQuote> }
export interface CommodityOHLCVCapability { fetchCommodityOHLCV(symbol: string, startDate: string, endDate: string): Promise<OHLCVBar[]> }
export interface ETFProfileCapability { fetchETFProfile(symbol: string): Promise<ETFProfile> }
export interface ETFHoldingsCapability { fetchETFHoldings(symbol: string): Promise<ETFHolding[]> }

// === Batch 4: Advanced Data types ===

export interface TechnicalIndicatorResult {
  date: string
  value: number
  source: string
}

export interface InstitutionalHolder {
  holder: string
  shares: number
  dateReported: string
  change?: number
  value?: number
  source: string
}

export interface SECFiling {
  form: string
  filedDate: string
  acceptedDate?: string
  url: string
  source: string
}

export interface MarketMover {
  symbol: string
  name?: string
  price: number
  change: number
  changePercent: number
  volume?: number
  source: string
}

export interface MarketMoversResult {
  gainers: MarketMover[]
  losers: MarketMover[]
  mostActive: MarketMover[]
  source: string
}

export interface TechnicalIndicatorCapability {
  fetchTechnicalIndicator(symbol: string, indicator: string, timePeriod?: number, startDate?: string, endDate?: string): Promise<TechnicalIndicatorResult[]>
}

export interface InstitutionalHoldingsCapability {
  fetchInstitutionalHolders(symbol: string): Promise<InstitutionalHolder[]>
}

export interface SECFilingsCapability {
  fetchSECFilings(symbol: string, form?: string, limit?: number): Promise<SECFiling[]>
}

export interface MarketMoversCapability {
  fetchMarketMovers(): Promise<MarketMoversResult>
}

// === Batch 5: Specialized Extension types ===

export interface OptionsContract {
  contractId: string
  symbol: string
  type: 'call' | 'put'
  strike: number
  expiration: string
  lastPrice: number
  bid?: number
  ask?: number
  volume?: number
  openInterest?: number
  impliedVolatility?: number
  source: string
}

export interface ESGScore {
  symbol: string
  totalScore: number
  environmentScore?: number
  socialScore?: number
  governanceScore?: number
  date?: string
  source: string
  [key: string]: unknown
}

export interface EntityStats {
  symbol: string
  sentimentAvg?: number
  sentimentCount?: number
  source: string
  [key: string]: unknown
}

export interface GeoSeriesResult {
  region: string
  code: string
  value: number
  date: string
  seriesId: string
  source: string
}

export interface OptionsCapability {
  fetchOptionsChain(symbol: string, expirationDate?: string): Promise<OptionsContract[]>
}

export interface ESGCapability {
  fetchESGScores(symbol: string): Promise<ESGScore>
}

export interface EntityStatsCapability {
  fetchEntityStats(symbol: string): Promise<EntityStats>
}

export interface GeoEconomicCapability {
  fetchGeoSeries(seriesId: string, date?: string): Promise<GeoSeriesResult[]>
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
  EconomicDataCapability &
  AnalystRatingsCapability &
  PriceTargetCapability &
  EpsEstimatesCapability &
  EarningsCapability &
  EarningsCalendarCapability &
  DividendsCapability &
  SplitsCapability &
  ForexQuoteCapability &
  ForexOHLCVCapability &
  CryptoQuoteCapability &
  CryptoOHLCVCapability &
  CommodityQuoteCapability &
  CommodityOHLCVCapability &
  ETFProfileCapability &
  ETFHoldingsCapability &
  TechnicalIndicatorCapability &
  InstitutionalHoldingsCapability &
  SECFilingsCapability &
  MarketMoversCapability &
  OptionsCapability &
  ESGCapability &
  EntityStatsCapability &
  GeoEconomicCapability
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
export function hasAnalystRatings(p: Provider): p is Provider & AnalystRatingsCapability {
  return typeof p.fetchAnalystRatings === 'function'
}
export function hasPriceTarget(p: Provider): p is Provider & PriceTargetCapability {
  return typeof p.fetchPriceTarget === 'function'
}
export function hasEpsEstimates(p: Provider): p is Provider & EpsEstimatesCapability {
  return typeof p.fetchEpsEstimates === 'function'
}
export function hasEarnings(p: Provider): p is Provider & EarningsCapability {
  return typeof p.fetchEarnings === 'function'
}
export function hasEarningsCalendar(p: Provider): p is Provider & EarningsCalendarCapability {
  return typeof p.fetchEarningsCalendar === 'function'
}
export function hasDividends(p: Provider): p is Provider & DividendsCapability {
  return typeof p.fetchDividends === 'function'
}
export function hasSplits(p: Provider): p is Provider & SplitsCapability {
  return typeof p.fetchSplits === 'function'
}
export function hasForexQuote(p: Provider): p is Provider & ForexQuoteCapability { return typeof p.fetchForexQuote === 'function' }
export function hasForexOHLCV(p: Provider): p is Provider & ForexOHLCVCapability { return typeof p.fetchForexOHLCV === 'function' }
export function hasCryptoQuote(p: Provider): p is Provider & CryptoQuoteCapability { return typeof p.fetchCryptoQuote === 'function' }
export function hasCryptoOHLCV(p: Provider): p is Provider & CryptoOHLCVCapability { return typeof p.fetchCryptoOHLCV === 'function' }
export function hasCommodityQuote(p: Provider): p is Provider & CommodityQuoteCapability { return typeof p.fetchCommodityQuote === 'function' }
export function hasCommodityOHLCV(p: Provider): p is Provider & CommodityOHLCVCapability { return typeof p.fetchCommodityOHLCV === 'function' }
export function hasETFProfile(p: Provider): p is Provider & ETFProfileCapability { return typeof p.fetchETFProfile === 'function' }
export function hasETFHoldings(p: Provider): p is Provider & ETFHoldingsCapability { return typeof p.fetchETFHoldings === 'function' }
export function hasTechnicalIndicator(p: Provider): p is Provider & TechnicalIndicatorCapability { return typeof p.fetchTechnicalIndicator === 'function' }
export function hasInstitutionalHolders(p: Provider): p is Provider & InstitutionalHoldingsCapability { return typeof p.fetchInstitutionalHolders === 'function' }
export function hasSECFilings(p: Provider): p is Provider & SECFilingsCapability { return typeof p.fetchSECFilings === 'function' }
export function hasMarketMovers(p: Provider): p is Provider & MarketMoversCapability { return typeof p.fetchMarketMovers === 'function' }
export function hasOptionsChain(p: Provider): p is Provider & OptionsCapability { return typeof p.fetchOptionsChain === 'function' }
export function hasESGScores(p: Provider): p is Provider & ESGCapability { return typeof p.fetchESGScores === 'function' }
export function hasEntityStats(p: Provider): p is Provider & EntityStatsCapability { return typeof p.fetchEntityStats === 'function' }
export function hasGeoSeries(p: Provider): p is Provider & GeoEconomicCapability { return typeof p.fetchGeoSeries === 'function' }
