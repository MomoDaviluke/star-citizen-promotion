import type { Router } from 'vue-router'
import { browserTracingIntegration, replayIntegration } from '@sentry/vue'

export { init, captureException, captureMessage, setUser } from '@sentry/vue'

export function createIntegrations(router: Router) {
  return [
    browserTracingIntegration({ router }),
    replayIntegration({ maskAllText: true, blockAllMedia: true })
  ]
}
