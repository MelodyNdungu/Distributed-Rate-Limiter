class FixedWindow {
  constructor(redisClient) {
    this.redis = redisClient;
  }

  async isAllowed(key, maxRequests, windowSize) {
    const now = Date.now();
    const windowStart = Math.floor(now / (windowSize * 1000)) * windowSize;
    const windowKey = `rate_limit:fixed_window:${key}:${windowStart}`;

    const script = `
      local key = KEYS[1]
      local max_requests = tonumber(ARGV[1])
      local ttl = tonumber(ARGV[2])
      
      local current = redis.call('GET', key)
      
      if current == false then
        redis.call('SET', key, 1)
        redis.call('EXPIRE', key, ttl)
        return {1, max_requests - 1}
      end
      
      current = tonumber(current)
      
      if current < max_requests then
        redis.call('INCR', key)
        return {1, max_requests - current - 1}
      else
        return {0, 0}
      end
    `;

    const result = await this.redis.eval(
      script,
      1,
      windowKey,
      maxRequests,
      windowSize
    );

    const resetTime = (windowStart + windowSize) * 1000;

    return {
      allowed: result[0] === 1,
      remaining: result[1] || 0,
      resetTime: resetTime
    };
  }
}

module.exports = FixedWindow;
