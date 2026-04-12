import { readFileSync } from 'node:fs'
import { load } from 'js-yaml'
import { ConfigSchema } from './schema.js'
import type { Config } from './schema.js'

const DEFAULT_PATH = new URL('../../config.yaml', import.meta.url).pathname

export function loadConfig(filePath: string = DEFAULT_PATH): Config {
  const raw = readFileSync(filePath, 'utf8')
  const parsed = load(raw)
  const result = ConfigSchema.safeParse(parsed)
  if (!result.success) {
    const issues = result.error.issues
      .map(i => `  ${i.path.join('.')}: ${i.message}`)
      .join('\n')
    throw new Error(`Invalid config.yaml:\n${issues}`)
  }
  for (const [name, cfg] of Object.entries(result.data.providers)) {
    if (cfg?.enabled && 'apiKey' in cfg && !cfg.apiKey) {
      throw new Error(`Provider '${name}' is enabled but apiKey is empty`)
    }
  }
  return result.data
}
