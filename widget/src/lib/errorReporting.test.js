import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { configureErrorReporting, reportError } from './errorReporting.js'

const fakeSentry = (log) => ({
  BrowserClient: class {
    constructor(options) {
      log.options.push(options)
    }
    init() {}
  },
  Scope: class {
    constructor() {
      this.tags = {}
    }
    setClient() {}
    clone() {
      const copy = new this.constructor()
      copy.tags = { ...this.tags }
      return copy
    }
    setTag(key, value) {
      this.tags[key] = value
    }
    captureException(error) {
      log.captured.push([error.message, this.tags])
    }
  },
  makeFetchTransport: () => {},
  defaultStackParser: () => [],
})

const setup = (overrides = {}) => {
  const log = { loads: 0, options: [], captured: [] }
  configureErrorReporting({
    dsn: 'https://key@errors.example.com/3',
    enabled: true,
    environment: 'production',
    load: async () => {
      log.loads += 1
      return fakeSentry(log)
    },
    ...overrides,
  })
  return log
}

describe('widget error reporting', () => {
  it('loads nothing without a DSN or outside production', async () => {
    for (const overrides of [{ dsn: undefined }, { enabled: false }]) {
      const log = setup(overrides)
      await reportError(new Error('boom'))
      assert.equal(log.loads, 0)
    }
  })

  it('loads once, on the first error, and sends each with its tags', async () => {
    const log = setup()
    await Promise.all([
      reportError(new Error('one'), { boundary: 'root' }),
      reportError(new Error('two'), { boundary: 'ChatWindow' }),
    ])
    assert.equal(log.loads, 1)
    assert.deepEqual(log.captured, [
      ['one', { boundary: 'root' }],
      ['two', { boundary: 'ChatWindow' }],
    ])
  })

  it('never listens to the errors of the page it is embedded in', async () => {
    const log = setup()
    await reportError(new Error('one'))
    assert.deepEqual(log.options[0].integrations, [])
  })

  it('stays quiet when reporting itself fails', async () => {
    setup({
      load: async () => {
        throw new Error('blocked by the host page')
      },
    })
    await reportError(new Error('boom'))
  })
})
