import { z } from 'zod'

const ProviderConfigSchema = z.object({
  enabled: z.boolean().default(false),
  apiKey: z.string().default(''),
  baseUrl: z.string().optional(),
})

const YFinanceConfigSchema = z.object({
  enabled: z.boolean().default(false),
})

export const ConfigSchema = z.object({
  providers: z.object({
    alphavantage: ProviderConfigSchema.optional(),
    finnhub: ProviderConfigSchema.optional(),
    fmp: ProviderConfigSchema.optional(),
    marketaux: ProviderConfigSchema.optional(),
    twelvedata: ProviderConfigSchema.optional(),
    fred: ProviderConfigSchema.optional(),
    yfinance: YFinanceConfigSchema.optional(),
  }),
  server: z
    .object({ port: z.number().default(3000) })
    .default({ port: 3000 }),
})

export type Config = z.infer<typeof ConfigSchema>
