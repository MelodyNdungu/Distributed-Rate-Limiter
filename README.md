# Distributed Rate Limiter

A production-ready distributed rate limiter built with Node.js, Express, and Redis. Supports multiple rate limiting algorithms and provides flexible middleware for API protection.

## Features

- **Multiple Algorithms**
  - Token Bucket
  - Sliding Window Counter
  - Fixed Window Counter
  
- **Distributed Architecture** - Uses Redis for shared state across multiple instances
- **Express Middleware** - Easy integration with Express applications
- **Configurable** - Flexible configuration options per endpoint
- **Production Ready** - Includes logging, error handling, and graceful shutdown
- **HTTP Headers** - Standard rate limit headers (X-RateLimit-*)

## Prerequisites

- Node.js (v14 or higher)
- Redis server running locally or remotely

## Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd windsurf-project
```

2. Install dependencies:
```bash
npm install
```

3. Create environment file:
```bash
cp .env.example .env
```

4. Configure your `.env` file:
```env
PORT=3000
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=
NODE_ENV=development
LOG_LEVEL=info
```

## Usage

### Start Redis

Make sure Redis is running:
```bash
redis-server
```

### Start the Application

Development mode:
```bash
npm run dev
```

Production mode:
```bash
npm start
```

The server will start on `http://localhost:3000`

## API Endpoints

### Root Endpoint
```
GET /
```
Returns API information and available endpoints.

### Health Check
```
GET /health
```
Returns server health status and Redis connection state.

### Rate Limited Endpoints

#### Sliding Window Algorithm
```
GET /api/sliding/test
POST /api/sliding/test
GET /api/sliding/stats
```
- Limit: 10 requests per 60 seconds
- Algorithm: Sliding Window Counter

#### Fixed Window Algorithm
```
GET /api/fixed/test
POST /api/fixed/test
GET /api/fixed/stats
```
- Limit: 10 requests per 60 seconds
- Algorithm: Fixed Window Counter

#### Token Bucket Algorithm
```
GET /api/token/test
POST /api/token/test
GET /api/token/stats
```
- Capacity: 10 tokens
- Refill: 5 tokens every 30 seconds
- Algorithm: Token Bucket

#### Default (Sliding Window)
```
GET /api/test
POST /api/test
GET /api/stats
GET /api/unlimited
```

## Rate Limiting Algorithms

### 1. Token Bucket
Tokens are added to a bucket at a fixed rate. Each request consumes one token. If no tokens are available, the request is rejected.

**Use case**: Smooth traffic with burst allowance

### 2. Sliding Window Counter
Tracks requests in a rolling time window. Provides more accurate rate limiting than fixed windows.

**Use case**: Precise rate limiting without edge case issues

### 3. Fixed Window Counter
Counts requests in fixed time windows. Simple but can have edge case issues at window boundaries.

**Use case**: Simple implementation with predictable reset times

## Response Headers

All rate-limited endpoints include these headers:

- `X-RateLimit-Limit`: Maximum requests allowed
- `X-RateLimit-Remaining`: Remaining requests in current window
- `X-RateLimit-Reset`: ISO timestamp when the limit resets
- `Retry-After`: Seconds until retry (only on 429 responses)

## Example Usage

### Testing with cURL

```bash
# Test sliding window endpoint
curl http://localhost:3000/api/sliding/test

# Test with multiple requests
for i in {1..15}; do
  curl -i http://localhost:3000/api/fixed/test
  sleep 0.5
done

# Check rate limit stats
curl http://localhost:3000/api/stats
```

### Using as Middleware

```javascript
const RateLimiter = require('./src/rateLimiter');
const redisClient = require('./src/config/redis');

const redis = redisClient.connect();

const limiter = new RateLimiter(redis, {
  algorithm: 'sliding_window',
  maxRequests: 100,
  windowSize: 60,
  keyPrefix: 'api'
});

app.use('/api', limiter.middleware());
```

### Custom Key Generator

```javascript
app.use('/api', limiter.middleware({
  keyGenerator: (req) => {
    return req.headers['x-api-key'] || req.ip;
  },
  skip: (req) => {
    return req.path === '/api/unlimited';
  },
  handler: (req, res) => {
    res.status(429).json({
      error: 'Custom rate limit message'
    });
  }
}));
```

## Configuration Options

### RateLimiter Constructor

```javascript
new RateLimiter(redisClient, {
  algorithm: 'sliding_window',  // 'token_bucket', 'sliding_window', 'fixed_window'
  maxRequests: 100,              // Max requests per window
  windowSize: 60,                // Window size in seconds
  keyPrefix: 'api',              // Redis key prefix
  
  // Token Bucket specific
  maxTokens: 100,                // Maximum tokens in bucket
  refillRate: 10,                // Tokens added per interval
  refillInterval: 60             // Refill interval in seconds
})
```

### Middleware Options

```javascript
limiter.middleware({
  keyGenerator: (req) => string,  // Function to generate unique key
  skip: (req) => boolean,         // Function to skip rate limiting
  handler: (req, res) => void     // Custom handler for rate limit exceeded
})
```

## Project Structure

```
windsurf-project/
├── src/
│   ├── algorithms/
│   │   ├── tokenBucket.js      # Token bucket algorithm
│   │   ├── slidingWindow.js    # Sliding window algorithm
│   │   └── fixedWindow.js      # Fixed window algorithm
│   ├── config/
│   │   └── redis.js            # Redis client configuration
│   ├── routes/
│   │   └── api.js              # API route handlers
│   ├── utils/
│   │   └── logger.js           # Winston logger setup
│   ├── rateLimiter.js          # Main rate limiter class
│   └── index.js                # Express server setup
├── .env.example                # Environment variables template
├── .gitignore
├── package.json
└── README.md
```

## Error Handling

The rate limiter implements fail-open behavior. If Redis is unavailable or an error occurs, requests are allowed through to prevent service disruption. Errors are logged for monitoring.

## Logging

Logs are written to:
- `combined.log` - All logs
- `error.log` - Error logs only
- Console (development mode)

## Testing

Run tests:
```bash
npm test
```

Watch mode:
```bash
npm run test:watch
```

## Production Deployment

1. Set `NODE_ENV=production`
2. Configure Redis connection for your production environment
3. Set appropriate rate limits based on your requirements
4. Enable Redis persistence (RDB/AOF)
5. Consider Redis clustering for high availability
6. Monitor logs and Redis memory usage

## Performance Considerations

- Redis operations use Lua scripts for atomicity
- Efficient key expiration to prevent memory bloat
- Pipeline operations where possible
- Connection pooling via ioredis

## License

MIT

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.
