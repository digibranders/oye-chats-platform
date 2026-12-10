// Error reporting for the widget. This bundle runs on the customer's page, so it uses its own client and scope
// instead of Sentry.init(): no global handlers are installed, the host page's errors are never captured, and a
// Sentry setup the host already has is left alone.

let config = null
let reporter = null

export const configureErrorReporting = (options) => {
  config = options
  reporter = null
}

const createReporter = async () => {
  const { BrowserClient, Scope, makeFetchTransport, defaultStackParser } = await config.load()
  const client = new BrowserClient({
    dsn: config.dsn,
    environment: config.environment,
    transport: makeFetchTransport,
    stackParser: defaultStackParser,
    integrations: [],
    sendDefaultPii: false,
  })
  const scope = new Scope()
  scope.setClient(client)
  client.init()
  return scope
}

// The SDK is heavy, so it is only downloaded when there is an error to send.
export const reportError = async (error, tags = {}) => {
  if (!config?.dsn || !config.enabled) return
  try {
    reporter ??= createReporter()
    const scope = (await reporter).clone()
    for (const [key, value] of Object.entries(tags)) scope.setTag(key, value)
    scope.captureException(error)
  } catch (e) {
    console.warn('[OyeChats] error reporting failed:', e)
  }
}
