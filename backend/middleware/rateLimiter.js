import { RateLimiterMemory } from 'rate-limiter-flexible';
import logger from '../utils/logger.js';

// Create rate limiter instance
const rateLimiter = new RateLimiterMemory({
  keyGenerator: (req) => {
    // Use IP address as key, or user ID if authenticated
    return req.ip || req.connection.remoteAddress;
  },
  points: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 100, // Number of requests
  duration: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 900000, // Per 15 minutes
  blockDuration: 60 * 15, // Block for 15 minutes if limit exceeded
});

// Rate limiting middleware
export const rateLimiterMiddleware = async (req, res, next) => {
  try {
    await rateLimiter.consume(req.ip || req.connection.remoteAddress);
    next();
  } catch (rejRes) {
    const secs = Math.round(rejRes.msBeforeNext / 1000) || 1;
    
    logger.warn({
      message: 'Rate limit exceeded',
      ip: req.ip,
      url: req.originalUrl,
      method: req.method,
      retryAfter: secs
    });

    res.set('Retry-After', String(secs));
    res.status(429).json({
      success: false,
      error: {
        message: 'Too many requests. Please try again later.',
        retryAfter: secs
      }
    });
  }
};

// Specific rate limiter for file uploads (more restrictive)
const uploadRateLimiter = new RateLimiterMemory({
  keyGenerator: (req) => req.ip || req.connection.remoteAddress,
  points: 10, // 10 uploads
  duration: 60 * 60, // Per hour
  blockDuration: 60 * 60, // Block for 1 hour
});

export const uploadRateLimiterMiddleware = async (req, res, next) => {
  try {
    await uploadRateLimiter.consume(req.ip || req.connection.remoteAddress);
    next();
  } catch (rejRes) {
    const secs = Math.round(rejRes.msBeforeNext / 1000) || 1;
    
    logger.warn({
      message: 'Upload rate limit exceeded',
      ip: req.ip,
      retryAfter: secs
    });

    res.set('Retry-After', String(secs));
    res.status(429).json({
      success: false,
      error: {
        message: 'Upload limit exceeded. Please try again later.',
        retryAfter: secs
      }
    });
  }
}; 