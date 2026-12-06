import { inject } from '@adonisjs/core'
import { HttpContext } from '@adonisjs/core/http'

import { apiKeyScopes } from '#apikey/contents/scopes'
import { ApiKeyRepository } from '#apikey/repositories/api_key_repository'
import {
  approveApiKeyValidator,
  createApiKeyValidator,
  listApiKeysValidator,
  ownerApiKeyValidator,
  rejectApiKeyValidator,
  revokeApiKeyValidator,
  updateApiKeyValidator,
} from '#apikey/validators/api_key_validator'

/**
 * Internal management of public API keys (used by the website and staff dashboard).
 */
@inject()
export default class ApiKeyController {
  constructor(private apiKeyRepository: ApiKeyRepository) {}

  async index({ request, response }: HttpContext) {
    const filters = await listApiKeysValidator.validate(request.qs())
    return response.ok(await this.apiKeyRepository.findAll(filters))
  }

  async scopes({ response }: HttpContext) {
    return response.ok(Object.entries(apiKeyScopes).map(([name, scope]) => ({ name, ...scope })))
  }

  async show({ params, response }: HttpContext) {
    return response.ok(await this.apiKeyRepository.findById(params.id))
  }

  async create({ request, response }: HttpContext) {
    const data = await request.validateUsing(createApiKeyValidator)
    return response.created(await this.apiKeyRepository.create(data))
  }

  async update({ params, request, response }: HttpContext) {
    const data = await request.validateUsing(updateApiKeyValidator)
    return response.ok(await this.apiKeyRepository.update(params.id, data))
  }

  async approve({ params, request, response }: HttpContext) {
    const data = await request.validateUsing(approveApiKeyValidator)
    return response.ok(await this.apiKeyRepository.approve(params.id, data))
  }

  async reject({ params, request, response }: HttpContext) {
    const data = await request.validateUsing(rejectApiKeyValidator)
    return response.ok(await this.apiKeyRepository.reject(params.id, data))
  }

  async revoke({ params, request, response }: HttpContext) {
    const { reviewedBy } = await request.validateUsing(revokeApiKeyValidator)
    return response.ok(await this.apiKeyRepository.revoke(params.id, reviewedBy))
  }

  async regenerate({ params, request, response }: HttpContext) {
    const { discordId } = await request.validateUsing(ownerApiKeyValidator)
    return response.ok(await this.apiKeyRepository.regenerate(params.id, discordId))
  }

  async delete({ params, request, response }: HttpContext) {
    const { discordId } = await ownerApiKeyValidator.validate(request.qs())
    await this.apiKeyRepository.delete(params.id, discordId)
    return response.noContent()
  }
}
