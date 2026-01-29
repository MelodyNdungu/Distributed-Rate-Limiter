const TokenBucket = require('./algorithms/tokenBucket');
const SlidingWindow = require('./algorithms/slidingWindow');
const FixedWindow = require('./algorithms/fixedWindow');
const logger = require('./utils/logger');

class RateLimiter {
  constructor(redisClient, options = {}) {
    this.redis = redisClient;
    this.algorithm = options.algorithm || 'sliding_window';
    this.maxRequests = options.maxRequests || 100;
    this.windowSize = options.windowSize || 60;
    this.keyPrefix = options.keyPrefix || 'api';
    
    this.tokenBucket = new TokenBucket(redisClient);
    this.slidingWindow = new SlidingWindow(redisClient);
    this.fixedWindow = new FixedWindow(redisClient);
    
    this.maxTokens = options.maxTokens || this.maxRequests;
    this.refillRate = options.refillRate || this.maxRequests;
    this.refillInterval = options.refillInterval || this.windowSize;
  }

  async checkLimit(identifier) {
    const key = `${this.keyPrefix}:${identifier}`;
    
    try {
      let result;
      
      switch (this.algorithm) {
        case 'token_bucket':
          result = await this.tokenBucket.isAllowed(
            key,
            this.maxTokens,
            this.refillRate,
            this.refillInterval
          );
          break;
          
        case 'sliding_window':
          result = await this.slidingWindow.isAllowed(
            key,
            this.maxRequests,
            this.windowSize
          );
          break;
          
        case 'fixed_window':
          result = await this.fixedWindow.isAllowed(
            key,
            this.maxRequests,
            this.windowSize
          );
          break;
          
        default:
          throw new Error(`Unknown algorithm: ${this.algorithm}`);
      }
      
      logger.debug(`Rate limit check for ${identifier}: ${JSON.stringify(result)}`);
      return result;
      
    } catch (error) {
      logger.error(`Rate limiter error: ${error.message}`);
      return {
        allowed: true,
        remaining: this.maxRequests,
        resetTime: Date.now() + this.windowSize * 1000,
        error: true
      };
    }
  }

  middleware(options = {}) {
    const keyGenerator = options.keyGenerator || ((req) => {
      return req.ip || req.connection.remoteAddress;
    });
    
    const skip = options.skip || (() => false);
    const handler = options.handler || ((req, res) => {
      res.status(429).json({
        error: 'Too Many Requests',
        message: 'Rate limit exceeded. Please try again later.',
        retryAfter: Math.ceil((res.locals.rateLimitResetTime - Date.now()) / 1000)
      });
    });

    return async (req, res, next) => {
      if (skip(req)) {
        return next();
      }

      const identifier = keyGenerator(req);
      const result = await this.checkLimit(identifier);

      res.setHeader('X-RateLimit-Limit', this.maxRequests);
      res.setHeader('X-RateLimit-Remaining', result.remaining);
      res.setHeader('X-RateLimit-Reset', new Date(result.resetTime).toISOString());

      if (result.error) {
        logger.warn('Rate limiter failed open due to error');
      }

      if (!result.allowed) {
        res.locals.rateLimitResetTime = result.resetTime;
        const retryAfter = Math.ceil((result.resetTime - Date.now()) / 1000);
        res.setHeader('Retry-After', retryAfter);
        return handler(req, res);
      }

      next();
    };
  }
}

module.exports = RateLimiter;
