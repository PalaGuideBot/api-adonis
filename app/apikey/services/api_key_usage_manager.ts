import mongoose from 'mongoose'

import { db } from '#core/services/db'

/**
 * Buffers public API keys usage in memory and writes it to the database
 * periodically, to avoid one write per request.
 */
class ApiKeyUsageManager {
  usage: Map<string, number> = new Map<string, number>()

  timer: NodeJS.Timeout | null = null

  collect(id: string) {
    this.usage.set(id, (this.usage.get(id) ?? 0) + 1)
  }

  async syncToDatabase() {
    if (this.usage.size === 0) {
      return
    }

    const entries = Array.from(this.usage.entries())
    this.usage.clear()

    const now = new Date()

    try {
      await db.apiKey.bulkWrite(
        entries.map(([id, count]) => ({
          updateOne: {
            filter: { _id: new mongoose.Types.ObjectId(id) },
            update: { $inc: { requestCount: count }, $set: { lastUsedAt: now } },
          },
        }))
      )
    } catch (error: unknown) {}
  }

  schedule(intervalMs: number) {
    this.timer = setInterval(() => this.syncToDatabase(), intervalMs)
    return this.timer
  }

  stopSchedule() {
    if (!this.timer) {
      return
    }

    clearInterval(this.timer)
    this.timer = null
  }
}

export { ApiKeyUsageManager }
