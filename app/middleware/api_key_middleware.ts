import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import app from '@adonisjs/core/services/app'
import type { NextFn } from '@adonisjs/core/types/http'

import { API_KEY_PREFIX, type ApiKeyScope } from '#apikey/contents/scopes'
import { ApiKeyRepository } from '#apikey/repositories/api_key_repository'
import { findSecretKeyByValue } from '#core/services/secret'
import ForbiddenException from '#exceptions/forbidden_exception'
import UnauthorizedException from '#exceptions/unauthorized_exception'

const BEARER_PREFIX = 'Bearer '

/**
 * Allows a route to be called either with an internal key (secrets/keys.json,
 * unlimited) or with an approved public API key that has the given scope.
 * Public keys are rate limited by the `apiKeyThrottle` middleware (start/limiter.ts),
 * which must be added after this one.
 *
 * The key can be sent as `Authorization: Bearer <key>` or `X-API-Key: <key>`.
 */
@inject()
export default class ApiKeyMiddleware {
  constructor(private apiKeyRepository: ApiKeyRepository) {}

  async handle(ctx: HttpContext, next: NextFn, options: { scope: ApiKeyScope }) {
    const token = ApiKeyMiddleware.extractToken(ctx)

    if (!token) {
      throw new UnauthorizedException()
    }

    // Internal keys keep full, unlimited access
    if (findSecretKeyByValue(token)) {
      return next()
    }

    if (!token.startsWith(API_KEY_PREFIX)) {
      throw new UnauthorizedException()
    }

    const apiKey = await this.apiKeyRepository.findActiveByPlainKey(token)

    if (!apiKey) {
      throw new UnauthorizedException()
    }

    if (!apiKey.scopes.includes(options.scope)) {
      throw new ForbiddenException()
    }

    ctx.apiKey = { id: apiKey.id, name: apiKey.name, rateLimit: apiKey.rateLimit }

    await next()

    // Counted after next(): requests rejected by the throttle are not counted
    const usage = await app.container.make('apikey.usage')
    usage.collect(apiKey.id)
  }

  static extractToken(ctx: HttpContext) {
    const authorization = ctx.request.header('Authorization')

    if (authorization?.startsWith(BEARER_PREFIX)) {
      return authorization.slice(BEARER_PREFIX.length).trim()
    }

    return ctx.request.header('X-API-Key')?.trim() || null
  }
}

declare module '@adonisjs/core/http' {
  export interface HttpContext {
    /** Set when the request was authenticated with a public API key */
    apiKey?: {
      id: string
      name: string
      rateLimit: { max: number; window: number }
    }
  }
}
