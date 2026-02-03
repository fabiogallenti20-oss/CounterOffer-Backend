// =================================
// SECURITY MIDDLEWARE
// =================================

const rateLimit = new Map(); // In production, use Redis

/**
 * Rate Limiter - Prevents API abuse
 * Limits requests per IP address
 */
function createRateLimiter(options = {}) {
  const {
    windowMs = 60 * 1000,     // 1 minute window
    maxRequests = 60,          // Max requests per window
    message = 'Too many requests, please slow down'
  } = options;

  return (req, res, next) => {
    const ip = req.ip || req.connection.remoteAddress;
    const key = `${ip}:${req.path}`;
    const now = Date.now();

    if (!rateLimit.has(key)) {
      rateLimit.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    const limit = rateLimit.get(key);

    // Reset if window expired
    if (now > limit.resetAt) {
      rateLimit.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    // Increment count
    limit.count++;

    if (limit.count > maxRequests) {
      console.warn(`⚠️ Rate limit exceeded: ${ip} on ${req.path}`);
      return res.status(429).json({
        error: 'Rate limit exceeded',
        message,
        retryAfter: Math.ceil((limit.resetAt - now) / 1000)
      });
    }

    next();
  };
}

// Pre-configured rate limiters
const rateLimiters = {
  // General API: 60 requests/minute
  general: createRateLimiter({ maxRequests: 60 }),
  
  // Auth endpoints: 5 requests/minute (prevent brute force)
  auth: createRateLimiter({ maxRequests: 5, windowMs: 60 * 1000 }),
  
  // Trade creation: 10/minute
  createTrade: createRateLimiter({ maxRequests: 10 }),
  
  // Messages: 30/minute
  messages: createRateLimiter({ maxRequests: 30 }),
  
  // Strict: 3 requests/minute (for sensitive operations)
  strict: createRateLimiter({ maxRequests: 3 })
};

/**
 * Input Sanitizer - Prevents XSS and injection
 */
function sanitizeInput(req, res, next) {
  const sanitize = (obj) => {
    if (typeof obj === 'string') {
      // Remove potential XSS vectors
      return obj
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#x27;')
        .replace(/\//g, '&#x2F;')
        .trim()
        .slice(0, 10000); // Max length
    }
    if (Array.isArray(obj)) {
      return obj.map(sanitize);
    }
    if (obj && typeof obj === 'object') {
      const sanitized = {};
      for (const key of Object.keys(obj)) {
        sanitized[key] = sanitize(obj[key]);
      }
      return sanitized;
    }
    return obj;
  };

  if (req.body) req.body = sanitize(req.body);
  if (req.query) req.query = sanitize(req.query);
  if (req.params) req.params = sanitize(req.params);

  next();
}

/**
 * CSRF Protection - Validates origin of requests
 */
function csrfProtection(req, res, next) {
  // Skip for GET requests (they should be idempotent)
  if (req.method === 'GET') return next();

  const origin = req.headers.origin;
  const allowedOrigins = [
    process.env.FRONTEND_URL,
    process.env.BASE_URL,
    'http://localhost:5500',
    'http://localhost:3000',
    'http://127.0.0.1:5500'
  ].filter(Boolean);

  if (origin && !allowedOrigins.includes(origin)) {
    console.warn(`⚠️ CSRF blocked: ${origin}`);
    return res.status(403).json({ error: 'Invalid origin' });
  }

  next();
}

/**
 * Account Age Check - Requires minimum account age for certain actions
 */
function requireAccountAge(minDays) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const accountCreated = new Date(req.user.created_at);
    const daysSinceCreation = (Date.now() - accountCreated.getTime()) / (1000 * 60 * 60 * 24);

    if (daysSinceCreation < minDays) {
      return res.status(403).json({
        error: 'Account too new',
        message: `Your account must be at least ${minDays} days old for this action`,
        daysRemaining: Math.ceil(minDays - daysSinceCreation)
      });
    }

    next();
  };
}

/**
 * Suspicious Activity Logger
 * Logs potentially malicious behavior for review
 */
function logSuspiciousActivity(req, reason, severity = 'warning') {
  const logEntry = {
    timestamp: new Date().toISOString(),
    severity,
    reason,
    ip: req.ip || req.connection.remoteAddress,
    userId: req.user?.id || 'anonymous',
    username: req.user?.username || 'anonymous',
    method: req.method,
    path: req.path,
    userAgent: req.headers['user-agent'],
    body: req.method !== 'GET' ? JSON.stringify(req.body).slice(0, 500) : null
  };

  // In production, save to database or logging service
  console.warn('🚨 SUSPICIOUS:', JSON.stringify(logEntry, null, 2));

  return logEntry;
}

/**
 * Detect suspicious patterns in user behavior
 */
function detectSuspiciousPatterns(req, res, next) {
  if (!req.user) return next();

  const suspiciousPatterns = [];

  // Check for automated behavior (missing headers)
  if (!req.headers['user-agent']) {
    suspiciousPatterns.push('Missing user-agent');
  }

  // Check for known bot patterns
  const ua = req.headers['user-agent'] || '';
  if (ua.includes('curl') || ua.includes('wget') || ua.includes('python')) {
    suspiciousPatterns.push('Automated tool detected');
  }

  // Log if suspicious
  if (suspiciousPatterns.length > 0) {
    logSuspiciousActivity(req, suspiciousPatterns.join(', '), 'info');
  }

  next();
}

/**
 * Validate Steam ID format
 */
function isValidSteamId(steamId) {
  // Steam64 IDs are 17 digits starting with 7656119
  return /^7656119[0-9]{10}$/.test(steamId);
}

/**
 * Validate trade data
 */
function validateTradeData(req, res, next) {
  const { offering, lookingFor, priceMin, priceMax } = req.body;

  const errors = [];

  // Validate offering
  if (!offering || !Array.isArray(offering)) {
    errors.push('Offering must be an array of items');
  } else if (offering.length === 0) {
    errors.push('Must offer at least one item');
  } else if (offering.length > 20) {
    errors.push('Maximum 20 items per trade');
  }

  // Validate lookingFor
  if (!lookingFor || typeof lookingFor !== 'string') {
    errors.push('Looking for description required');
  } else if (lookingFor.length > 500) {
    errors.push('Looking for description too long (max 500 chars)');
  }

  // Validate price range
  if (priceMin !== undefined && (isNaN(priceMin) || priceMin < 0)) {
    errors.push('Invalid minimum price');
  }
  if (priceMax !== undefined && (isNaN(priceMax) || priceMax < 0)) {
    errors.push('Invalid maximum price');
  }
  if (priceMin && priceMax && priceMin > priceMax) {
    errors.push('Minimum price cannot exceed maximum');
  }

  if (errors.length > 0) {
    return res.status(400).json({ error: 'Validation failed', details: errors });
  }

  next();
}

/**
 * Security headers middleware
 */
function securityHeaders(req, res, next) {
  // Prevent clickjacking
  res.setHeader('X-Frame-Options', 'DENY');
  
  // Prevent MIME type sniffing
  res.setHeader('X-Content-Type-Options', 'nosniff');
  
  // Enable XSS filter
  res.setHeader('X-XSS-Protection', '1; mode=block');
  
  // Referrer policy
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  
  next();
}

module.exports = {
  rateLimiters,
  sanitizeInput,
  csrfProtection,
  requireAccountAge,
  logSuspiciousActivity,
  detectSuspiciousPatterns,
  isValidSteamId,
  validateTradeData,
  securityHeaders,
  createRateLimiter
};
