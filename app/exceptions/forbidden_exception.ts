import { Exception } from '@adonisjs/core/exceptions'

export default class ForbiddenException extends Exception {
  static status = 403
  static name = 'E_FORBIDDEN'
  static message = 'This API key cannot access this endpoint'
}
