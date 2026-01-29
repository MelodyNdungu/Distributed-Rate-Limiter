class SlidingWindow {
  constructor(redisClient) {
    this.redis = redisClient;
  }

  async isAllowed(key, maxRequests, windowSize) {
    const now = Date.now();
    const windowKey = `rate_limit:sliding_window:${key}`;
    const windowStart = now - (windowSize * 1000);

    const script = `
      local key = KEYS[1]
      local now = tonumber(ARGV[1])
      local window_start = tonumber(ARGV[2])
      local max_requests = tonumber(ARGV[3])
      local ttl = tonumber(ARGV[4])
      
      redis.call('ZREMRANGEBYSCORE', key, '-inf', window_start)
      
      local current_count = redis.call('ZCARD', key)
      
      if current_count < max_requests then
        redis.call('ZADD', key, now, now)
        redis.call('EXPIRE', key, ttl)
        return {1, max_requests - current_count - 1}
      else
        local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
        if #oldest > 0 then
          local reset_time = tonumber(oldest[2]) + (ttl * 1000)
          return {0, 0, reset_time}
        end
        return {0, 0, now + (ttl * 1000)}
      end
    `;

    const result = await this.redis.eval(
      script,
      1,
      windowKey,
      now,
      windowStart,
      maxRequests,
      windowSize
    );

    return {
      allowed: result[0] === 1,
      remaining: result[1] || 0,
      resetTime: result[2] || (now + windowSize * 1000)
    };
  }
}

module.exports = SlidingWindow;
