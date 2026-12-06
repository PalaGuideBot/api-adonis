import mongoose, { type Connection, Schema } from 'mongoose'

export const apiKeyStatuses = ['pending', 'approved', 'rejected', 'revoked'] as const

export type ApiKeyStatus = (typeof apiKeyStatuses)[number]

interface ApiKeyRateLimit {
  /** Maximum number of requests allowed in the window */
  max: number
  /** Window duration in seconds */
  window: number
}

interface ApiKey {
  name: string
  description: string
  website: string | null
  discordId: string
  username: string
  status: ApiKeyStatus
  scopes: string[]
  rateLimit: ApiKeyRateLimit
  keyHash: string | null
  keyPrefix: string | null
  rejectReason: string | null
  reviewedBy: string | null
  reviewedAt: Date | null
  lastUsedAt: Date | null
  requestCount: number
  createdAt: Date
  updatedAt: Date
}

const apiKeySchema = new Schema<ApiKey>(
  {
    name: { type: String, required: true },
    description: { type: String, required: true },
    website: { type: String, default: null },
    discordId: { type: String, required: true, index: true },
    username: { type: String, required: true },
    status: { type: String, enum: apiKeyStatuses, default: 'pending', index: true },
    scopes: { type: [String], default: [] },
    rateLimit: {
      max: { type: Number, default: 60 },
      window: { type: Number, default: 60 },
    },
    keyHash: { type: String, default: null },
    keyPrefix: { type: String, default: null },
    rejectReason: { type: String, default: null },
    reviewedBy: { type: String, default: null },
    reviewedAt: { type: Date, default: null },
    lastUsedAt: { type: Date, default: null },
    requestCount: { type: Number, default: 0 },
  },
  { timestamps: true }
)

// Only index real hashes: pending/rejected keys keep `null` and must not collide
apiKeySchema.index(
  { keyHash: 1 },
  { unique: true, partialFilterExpression: { keyHash: { $type: 'string' } } }
)

const dbConnection: Connection = mongoose.connection.useDb('api')
const ApiKey = dbConnection.model<ApiKey>('api_key', apiKeySchema)

export default ApiKey
