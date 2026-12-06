/*
|--------------------------------------------------------------------------
| Define HTTP limiters
|--------------------------------------------------------------------------
|
| The "limiter.define" method creates an HTTP middleware to apply rate
| limits on a route or a group of routes.
|
*/

import limiter from '@adonisjs/limiter/services/main'

/**
 * Per public API key rate limit, using the limit configured on the key.
 * Must run after the `apiKey` middleware, which sets `ctx.apiKey`.
 * Internal keys (secrets/keys.json) are not limited.
 */
export const apiKeyThrottle = limiter.define('api_key', (ctx) => {
  if (!ctx.apiKey) {
    return limiter.noLimit()
  }

  return limiter
    .allowRequests(ctx.apiKey.rateLimit.max)
    .every(ctx.apiKey.rateLimit.window)
    .usingKey(ctx.apiKey.id)
})
