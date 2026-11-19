export interface RateLimiterOptions {
  readonly max: number
  readonly windowMs: number
  readonly now?: () => number
}

interface Bucket {
  tokens: number
  updatedAt: number
}

const MAX_BUCKETS = 10_000

export class RateLimiter {
  readonly #max: number
  readonly #windowMs: number
  readonly #now: () => number
  readonly #buckets = new Map<string, Bucket>()

  constructor(options: RateLimiterOptions) {
    this.#max = options.max
    this.#windowMs = options.windowMs
    this.#now = options.now ?? Date.now
  }

  allow(key: string): boolean {
    const now = this.#now()
    let bucket = this.#buckets.get(key)

    if (bucket === undefined) {
      bucket = { tokens: this.#max, updatedAt: now }
      this.#buckets.set(key, bucket)
    } else {
      this.#refill(bucket, now)
    }

    if (bucket.tokens < 1) {
      return false
    }

    bucket.tokens -= 1
    if (this.#buckets.size > MAX_BUCKETS) {
      this.#prune(now)
    }
    return true
  }

  #refill(bucket: Bucket, now: number): void {
    const elapsed = now - bucket.updatedAt
    if (elapsed <= 0) {
      return
    }
    bucket.tokens = Math.min(this.#max, bucket.tokens + (elapsed / this.#windowMs) * this.#max)
    bucket.updatedAt = now
  }

  #prune(now: number): void {
    const staleAfter = this.#windowMs * 2
    for (const [key, bucket] of this.#buckets) {
      const elapsed = now - bucket.updatedAt
      if (elapsed <= 0) {
        continue
      }
      const tokens = Math.min(this.#max, bucket.tokens + (elapsed / this.#windowMs) * this.#max)
      if (tokens >= this.#max && elapsed > staleAfter) {
        this.#buckets.delete(key)
      }
    }
  }
}
