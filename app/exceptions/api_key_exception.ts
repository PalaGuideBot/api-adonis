import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'

/**
 * API key management errors. Self-handled so the response also contains
 * the error `code`, which the website uses to display a translated message.
 */
export default class ApiKeyException extends Exception {
  async handle(error: this, ctx: HttpContext) {
    ctx.response.status(error.status).send({ message: error.message, code: error.code })
  }
}
