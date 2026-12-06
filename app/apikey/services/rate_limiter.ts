type Bucket = {
  count: number
  resetAt: number
}

type RateLimitResult = {
  allowed: boolean
  limit: number
  remaining: number
  /** Unix timestamp (seconds) when the window resets */
  resetAt: number
  /** Seconds until the window resets */
  retryAfter: number
}

/**
 * Fixed-window, in-memory rate limiter.
 * Counters live in the process memory: they reset on restart and are not
 * shared between several API instances.
 */
class RateLimiter {
  #buckets = new Map<string, Bucket>()

  constructor() {
    setInterval(() => this.#cleanup(), 60_000).unref()
  }

  hit(id: string, max: number, windowSeconds: number): RateLimitResult {
    const now = Date.now()
    let bucket = this.#buckets.get(id)

    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowSeconds * 1000 }
      this.#buckets.set(id, bucket)
    }

    bucket.count++

    return {
      allowed: bucket.count <= max,
      limit: max,
      remaining: Math.max(0, max - bucket.count),
      resetAt: Math.ceil(bucket.resetAt / 1000),
      retryAfter: Math.max(0, Math.ceil((bucket.resetAt - now) / 1000)),
    }
  }

  reset(id: string) {
    this.#buckets.delete(id)
  }

  #cleanup() {
    const now = Date.now()
    for (const [id, bucket] of this.#buckets) {
      if (bucket.resetAt <= now) {
        this.#buckets.delete(id)
      }
    }
  }
}

const rateLimiter = new RateLimiter()

export { rateLimiter, type RateLimitResult }
