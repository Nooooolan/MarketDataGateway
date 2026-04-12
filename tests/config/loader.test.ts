import { describe, it, expect } from 'vitest'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadConfig } from '../../src/config/loader.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const fixture = path.join(__dirname, '../fixtures/config.test.yaml')

describe('loadConfig', () => {
  it('reads enabled provider config', () => {
    const config = loadConfig(fixture)
    expect(config.providers.finnhub?.enabled).toBe(true)
    expect(config.providers.finnhub?.apiKey).toBe('test-key-123')
    expect(config.server.port).toBe(3001)
  })

  it('does not throw when disabled provider has empty apiKey', () => {
    expect(() => loadConfig(fixture)).not.toThrow()
  })

  it('throws when config file does not exist', () => {
    expect(() => loadConfig('/nonexistent/config.yaml')).toThrow()
  })
})
