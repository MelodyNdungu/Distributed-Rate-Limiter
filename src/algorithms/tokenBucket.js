class TokenBucket {
  constructor(redisClient) {
    this.redis = redisClient;
  }

  async isAllowed(key, maxTokens, refillRate, refillInterval) {
    const now = Date.now();
    const bucketKey = `rate_limit:token_bucket:${key}`;
    const tokensKey = `${bucketKey}:tokens`;
    const lastRefillKey = `${bucketKey}:last_refill`;

    const multi = this.redis.multi();
    multi.get(tokensKey);
    multi.get(lastRefillKey);
    const results = await multi.exec();

    let tokens = results[0][1] ? parseFloat(results[0][1]) : maxTokens;
    let lastRefill = results[1][1] ? parseInt(results[1][1]) : now;

    const timePassed = now - lastRefill;
    const refillIntervalMs = refillInterval * 1000;
    const tokensToAdd = (timePassed / refillIntervalMs) * refillRate;
    tokens = Math.min(maxTokens, tokens + tokensToAdd);

    if (tokens >= 1) {
      tokens -= 1;
      const pipeline = this.redis.pipeline();
      pipeline.set(tokensKey, tokens.toString());
      pipeline.set(lastRefillKey, now.toString());
      pipeline.expire(tokensKey, refillInterval * 2);
      pipeline.expire(lastRefillKey, refillInterval * 2);
      await pipeline.exec();

      return {
        allowed: true,
        remaining: Math.floor(tokens),
        resetTime: now + ((maxTokens - tokens) / refillRate) * refillIntervalMs
      };
    }

    return {
      allowed: false,
      remaining: 0,
      resetTime: now + ((1 - tokens) / refillRate) * refillIntervalMs
    };
  }
}

module.exports = TokenBucket;
