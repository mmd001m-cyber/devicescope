import { HttpException } from '@nestjs/common';

// In memory: the documented deployment runs exactly one backend container.
export class RateLimiter {
  private hits = new Map<string, { n: number; reset: number }>();
  hit(key: string, max: number) {
    const now = Date.now();
    if (this.hits.size > 10_000) for (const [k, v] of this.hits) if (v.reset < now) this.hits.delete(k);
    let h = this.hits.get(key);
    if (!h || h.reset < now) this.hits.set(key, (h = { n: 0, reset: now + 15 * 60_000 }));
    if (++h.n > max) throw new HttpException('Too many attempts', 429);
  }
}
