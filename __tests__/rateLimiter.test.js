const RateLimiter = require('../src/rateLimiter');

const mockRedis = {
  multi: jest.fn(() => ({
    get: jest.fn(),
    set: jest.fn(),
    exec: jest.fn(() => Promise.resolve([[null, '10'], [null, Date.now().toString()]]))
  })),
  pipeline: jest.fn(() => ({
    set: jest.fn(),
    expire: jest.fn(),
    exec: jest.fn(() => Promise.resolve([]))
  })),
  eval: jest.fn(() => Promise.resolve([1, 9]))
};

describe('RateLimiter', () => {
  let rateLimiter;

  beforeEach(() => {
    jest.clearAllMocks();
    rateLimiter = new RateLimiter(mockRedis, {
      algorithm: 'sliding_window',
      maxRequests: 10,
      windowSize: 60
    });
  });

  describe('checkLimit', () => {
    it('should allow request when under limit', async () => {
      const result = await rateLimiter.checkLimit('test-user');
      
      expect(result.allowed).toBe(true);
      expect(result.remaining).toBeGreaterThanOrEqual(0);
      expect(result.resetTime).toBeDefined();
    });

    it('should handle errors gracefully', async () => {
      mockRedis.eval = jest.fn(() => Promise.reject(new Error('Redis error')));
      
      const result = await rateLimiter.checkLimit('test-user');
      
      expect(result.allowed).toBe(true);
      expect(result.error).toBe(true);
    });
  });

  describe('middleware', () => {
    it('should create middleware function', () => {
      const middleware = rateLimiter.middleware();
      
      expect(typeof middleware).toBe('function');
      expect(middleware.length).toBe(3);
    });

    it('should set rate limit headers', async () => {
      const middleware = rateLimiter.middleware();
      const req = { ip: '127.0.0.1' };
      const res = {
        setHeader: jest.fn(),
        locals: {}
      };
      const next = jest.fn();

      await middleware(req, res, next);

      expect(res.setHeader).toHaveBeenCalledWith('X-RateLimit-Limit', 10);
      expect(res.setHeader).toHaveBeenCalledWith('X-RateLimit-Remaining', expect.any(Number));
      expect(res.setHeader).toHaveBeenCalledWith('X-RateLimit-Reset', expect.any(String));
      expect(next).toHaveBeenCalled();
    });

    it('should skip rate limiting when skip function returns true', async () => {
      const middleware = rateLimiter.middleware({
        skip: () => true
      });
      const req = { ip: '127.0.0.1' };
      const res = { setHeader: jest.fn() };
      const next = jest.fn();

      await middleware(req, res, next);

      expect(res.setHeader).not.toHaveBeenCalled();
      expect(next).toHaveBeenCalled();
    });
  });
});
