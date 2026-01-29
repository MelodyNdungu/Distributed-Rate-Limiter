const express = require('express');
const router = express.Router();

router.get('/test', (req, res) => {
  res.json({
    success: true,
    message: 'Request successful',
    timestamp: new Date().toISOString(),
    ip: req.ip
  });
});

router.post('/test', (req, res) => {
  res.json({
    success: true,
    message: 'POST request successful',
    timestamp: new Date().toISOString(),
    body: req.body
  });
});

router.get('/unlimited', (req, res) => {
  res.json({
    success: true,
    message: 'This endpoint has no rate limit',
    timestamp: new Date().toISOString()
  });
});

router.get('/stats', async (req, res) => {
  const rateLimitHeaders = {
    limit: res.getHeader('X-RateLimit-Limit'),
    remaining: res.getHeader('X-RateLimit-Remaining'),
    reset: res.getHeader('X-RateLimit-Reset')
  };

  res.json({
    success: true,
    rateLimit: rateLimitHeaders,
    timestamp: new Date().toISOString()
  });
});

module.exports = router;
