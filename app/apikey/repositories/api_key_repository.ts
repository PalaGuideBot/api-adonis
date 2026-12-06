import { type Infer } from '@vinejs/vine/types'
import { createHash, randomBytes } from 'node:crypto'
import mongoose from 'mongoose'

import { API_KEY_PREFIX, apiKeyScopeNames, defaultRateLimit } from '#apikey/contents/scopes'
import type {
  approveApiKeyValidator,
  createApiKeyValidator,
  listApiKeysValidator,
  rejectApiKeyValidator,
  updateApiKeyValidator,
} from '#apikey/validators/api_key_validator'
import cache from '#cache/cache'
import { db } from '#core/services/db'
import ApiKeyException from '#exceptions/api_key_exception'
import { type ApiKeyStatus } from '#models/api/api_key'

/** Max applications a user can have in pending/approved state at once */
const MAX_ACTIVE_KEYS_PER_USER = 3

type ApiKeyDocument = NonNullable<Awaited<ReturnType<typeof findLean>>>

function findLean(id: string) {
  return db.apiKey.findById(id).lean()
}

type ActiveApiKey = {
  id: string
  name: string
  scopes: string[]
  rateLimit: { max: number; window: number }
}

function hashKey(key: string) {
  return createHash('sha256').update(key).digest('hex')
}

function cacheKeyFor(hash: string) {
  return `apikey:${hash}`
}

class ApiKeyRepository {
  serialize(apiKey: ApiKeyDocument) {
    return {
      id: apiKey._id.toString(),
      name: apiKey.name,
      description: apiKey.description,
      website: apiKey.website ?? null,
      discordId: apiKey.discordId,
      username: apiKey.username,
      status: apiKey.status,
      scopes: apiKey.scopes,
      rateLimit: { max: apiKey.rateLimit.max, window: apiKey.rateLimit.window },
      keyPrefix: apiKey.keyPrefix ?? null,
      hasKey: Boolean(apiKey.keyHash),
      rejectReason: apiKey.rejectReason ?? null,
      reviewedBy: apiKey.reviewedBy ?? null,
      reviewedAt: apiKey.reviewedAt?.toISOString() ?? null,
      lastUsedAt: apiKey.lastUsedAt?.toISOString() ?? null,
      requestCount: apiKey.requestCount ?? 0,
      createdAt: apiKey.createdAt.toISOString(),
      updatedAt: apiKey.updatedAt.toISOString(),
    }
  }

  async findAll(filters: Infer<typeof listApiKeysValidator> = {}) {
    const query: Record<string, unknown> = {}
    if (filters.status) query.status = filters.status
    if (filters.discordId) query.discordId = filters.discordId

    const apiKeys = await db.apiKey.find(query).sort({ createdAt: -1 }).lean()
    return apiKeys.map((apiKey) => this.serialize(apiKey))
  }

  async findById(id: string) {
    const apiKey = await this.#findOrFail(id)
    return this.serialize(apiKey)
  }

  async create(data: Infer<typeof createApiKeyValidator>) {
    const activeCount = await db.apiKey.countDocuments({
      discordId: data.discordId,
      status: { $in: ['pending', 'approved'] satisfies ApiKeyStatus[] },
    })

    if (activeCount >= MAX_ACTIVE_KEYS_PER_USER) {
      throw new ApiKeyException(
        `A user can have at most ${MAX_ACTIVE_KEYS_PER_USER} pending or approved API keys`,
        { status: 400, code: 'E_API_KEY_LIMIT' }
      )
    }

    const apiKey = await db.apiKey.create({
      ...data,
      website: data.website ?? null,
      status: 'pending',
      scopes: apiKeyScopeNames,
      rateLimit: defaultRateLimit,
    })

    return this.serialize(apiKey.toObject())
  }

  async update(id: string, data: Infer<typeof updateApiKeyValidator>) {
    const apiKey = await this.#findOrFail(id)
    await db.apiKey.updateOne({ _id: apiKey._id }, data)
    await this.#invalidate(apiKey.keyHash)

    return this.findById(id)
  }

  async approve(id: string, data: Infer<typeof approveApiKeyValidator>) {
    const apiKey = await this.#findOrFail(id)

    if (!['pending', 'rejected', 'revoked'].includes(apiKey.status)) {
      throw new ApiKeyException('API key is already approved', {
        status: 400,
        code: 'E_API_KEY_ALREADY_APPROVED',
      })
    }

    await db.apiKey.updateOne(
      { _id: apiKey._id },
      {
        status: 'approved',
        rejectReason: null,
        reviewedBy: data.reviewedBy,
        reviewedAt: new Date(),
        ...(data.scopes && { scopes: data.scopes }),
        ...(data.rateLimit && { rateLimit: data.rateLimit }),
      }
    )
    await this.#invalidate(apiKey.keyHash)

    return this.findById(id)
  }

  async reject(id: string, data: Infer<typeof rejectApiKeyValidator>) {
    const apiKey = await this.#findOrFail(id)

    if (apiKey.status !== 'pending') {
      throw new ApiKeyException('Only a pending API key can be rejected', {
        status: 400,
        code: 'E_API_KEY_NOT_PENDING',
      })
    }

    await db.apiKey.updateOne(
      { _id: apiKey._id },
      {
        status: 'rejected',
        rejectReason: data.reason ?? null,
        reviewedBy: data.reviewedBy,
        reviewedAt: new Date(),
      }
    )

    return this.findById(id)
  }

  async revoke(id: string, reviewedBy: string) {
    const apiKey = await this.#findOrFail(id)

    await db.apiKey.updateOne(
      { _id: apiKey._id },
      { status: 'revoked', reviewedBy, reviewedAt: new Date(), keyHash: null, keyPrefix: null }
    )
    await this.#invalidate(apiKey.keyHash)

    return this.findById(id)
  }

  /**
   * Generate (or rotate) the secret of an approved key.
   * The plain key is returned only once and never stored.
   */
  async regenerate(id: string, discordId?: string) {
    const apiKey = await this.#findOrFail(id)

    if (discordId && apiKey.discordId !== discordId) {
      throw new ApiKeyException('API key not found', { status: 404, code: 'E_API_KEY_NOT_FOUND' })
    }

    if (apiKey.status !== 'approved') {
      throw new ApiKeyException('API key is not approved', {
        status: 400,
        code: 'E_API_KEY_NOT_APPROVED',
      })
    }

    const key = `${API_KEY_PREFIX}${randomBytes(24).toString('base64url')}`

    await db.apiKey.updateOne(
      { _id: apiKey._id },
      { keyHash: hashKey(key), keyPrefix: key.slice(0, API_KEY_PREFIX.length + 6) }
    )
    await this.#invalidate(apiKey.keyHash)

    return { ...(await this.findById(id)), key }
  }

  async delete(id: string, discordId?: string) {
    const apiKey = await this.#findOrFail(id)

    if (discordId && apiKey.discordId !== discordId) {
      throw new ApiKeyException('API key not found', { status: 404, code: 'E_API_KEY_NOT_FOUND' })
    }

    await db.apiKey.deleteOne({ _id: apiKey._id })
    await this.#invalidate(apiKey.keyHash)
  }

  /**
   * Resolve a plain key sent by a client. Returns null when the key
   * doesn't exist or is not approved. Cached for 1 minute.
   */
  async findActiveByPlainKey(key: string): Promise<ActiveApiKey | null> {
    const hash = hashKey(key)

    return cache.getOrSet({
      key: cacheKeyFor(hash),
      ttl: '1m',
      factory: async () => {
        const apiKey = await db.apiKey.findOne({ keyHash: hash, status: 'approved' }).lean()
        if (!apiKey) return null

        return {
          id: apiKey._id.toString(),
          name: apiKey.name,
          scopes: apiKey.scopes,
          rateLimit: { max: apiKey.rateLimit.max, window: apiKey.rateLimit.window },
        }
      },
    })
  }

  async #findOrFail(id: string) {
    if (!mongoose.isValidObjectId(id)) {
      throw new ApiKeyException('API key not found', { status: 404, code: 'E_API_KEY_NOT_FOUND' })
    }

    const apiKey = await findLean(id)

    if (!apiKey) {
      throw new ApiKeyException('API key not found', { status: 404, code: 'E_API_KEY_NOT_FOUND' })
    }

    return apiKey
  }

  async #invalidate(hash?: string | null) {
    if (hash) {
      await cache.delete({ key: cacheKeyFor(hash) })
    }
  }
}

export { ApiKeyRepository, type ActiveApiKey }
