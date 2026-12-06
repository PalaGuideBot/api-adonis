import vine from '@vinejs/vine'

import { apiKeyScopeNames } from '#apikey/contents/scopes'
import { apiKeyStatuses } from '#models/api/api_key'

const rateLimitSchema = vine.object({
  max: vine.number().withoutDecimals().min(1).max(100_000),
  window: vine.number().withoutDecimals().min(1).max(86_400),
})

export const listApiKeysValidator = vine.compile(
  vine.object({
    status: vine.enum(apiKeyStatuses).optional(),
    discordId: vine.string().trim().optional(),
  })
)

export const createApiKeyValidator = vine.compile(
  vine.object({
    discordId: vine.string().trim(),
    username: vine.string().trim(),
    name: vine.string().trim().minLength(2).maxLength(64),
    description: vine.string().trim().minLength(10).maxLength(1000),
    website: vine.string().trim().url().maxLength(255).nullable().optional(),
  })
)

export const updateApiKeyValidator = vine.compile(
  vine.object({
    name: vine.string().trim().minLength(2).maxLength(64).optional(),
    description: vine.string().trim().minLength(1).maxLength(1000).optional(),
    website: vine.string().trim().url().maxLength(255).nullable().optional(),
    scopes: vine.array(vine.enum(apiKeyScopeNames)).distinct().optional(),
    rateLimit: rateLimitSchema.clone().optional(),
  })
)

export const approveApiKeyValidator = vine.compile(
  vine.object({
    reviewedBy: vine.string().trim(),
    scopes: vine.array(vine.enum(apiKeyScopeNames)).distinct().minLength(1).optional(),
    rateLimit: rateLimitSchema.clone().optional(),
  })
)

export const rejectApiKeyValidator = vine.compile(
  vine.object({
    reviewedBy: vine.string().trim(),
    reason: vine.string().trim().maxLength(500).nullable().optional(),
  })
)

export const revokeApiKeyValidator = vine.compile(
  vine.object({
    reviewedBy: vine.string().trim(),
  })
)

export const ownerApiKeyValidator = vine.compile(
  vine.object({
    /** When given, the key must belong to this Discord user */
    discordId: vine.string().trim().optional(),
  })
)
