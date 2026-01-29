require('dotenv').config();
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const redisClient = require('./config/redis');
const RateLimiter = require('./rateLimiter');
const apiRoutes = require('./routes/api');
const logger = require('./utils/logger');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const redis = redisClient.connect();

const rateLimiterConfigs = {
  sliding_window: new RateLimiter(redis, {
    algorithm: 'sliding_window',
    maxRequests: 10,
    windowSize: 60,
    keyPrefix: 'api:sliding'
  }),
  
  fixed_window: new RateLimiter(redis, {
    algorithm: 'fixed_window',
    maxRequests: 10,
    windowSize: 60,
    keyPrefix: 'api:fixed'
  }),
  
  token_bucket: new RateLimiter(redis, {
    algorithm: 'token_bucket',
    maxTokens: 10,
    refillRate: 5,
    refillInterval: 30,
    keyPrefix: 'api:token'
  })
};

app.get('/', (req, res) => {
  res.json({
    message: 'Distributed Rate Limiter API',
    version: '1.0.0',
    endpoints: {
      '/api/test': 'Test endpoint with rate limiting',
      '/api/stats': 'Get rate limit statistics',
      '/api/unlimited': 'Endpoint without rate limiting',
      '/health': 'Health check endpoint'
    },
    algorithms: {
      sliding_window: 'Sliding Window Counter (10 req/60s)',
      fixed_window: 'Fixed Window Counter (10 req/60s)',
      token_bucket: 'Token Bucket (10 tokens, refill 5/30s)'
    }
  });
});

app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    redis: redis.status
  });
});

app.use('/api/sliding', rateLimiterConfigs.sliding_window.middleware(), apiRoutes);
app.use('/api/fixed', rateLimiterConfigs.fixed_window.middleware(), apiRoutes);
app.use('/api/token', rateLimiterConfigs.token_bucket.middleware(), apiRoutes);

app.use('/api', rateLimiterConfigs.sliding_window.middleware(), apiRoutes);

app.use((err, req, res, next) => {
  logger.error('Unhandled error:', err);
  res.status(500).json({
    error: 'Internal Server Error',
    message: process.env.NODE_ENV === 'development' ? err.message : 'Something went wrong'
  });
});

app.use((req, res) => {
  res.status(404).json({
    error: 'Not Found',
    message: 'The requested endpoint does not exist'
  });
});

const server = app.listen(PORT, () => {
  logger.info(`Rate Limiter API running on port ${PORT}`);
  logger.info(`Environment: ${process.env.NODE_ENV || 'development'}`);
});

const gracefulShutdown = async () => {
  logger.info('Received shutdown signal, closing gracefully...');
  
  server.close(async () => {
    logger.info('HTTP server closed');
    await redisClient.disconnect();
    process.exit(0);
  });

  setTimeout(() => {
    logger.error('Forced shutdown after timeout');
    process.exit(1);
  }, 10000);
};

process.on('SIGTERM', gracefulShutdown);
process.on('SIGINT', gracefulShutdown);

module.exports = app;
