// =================================
// AUTHENTICATION MIDDLEWARE
// =================================

/**
 * Middleware to require authentication
 * Use this on routes that need a logged-in user
 */
function requireAuth(req, res, next) {
  if (req.isAuthenticated()) {
    return next();
  }
  
  res.status(401).json({
    success: false,
    error: 'Authentication required',
    message: 'Please log in with Steam to access this resource'
  });
}

/**
 * Middleware to optionally load user
 * Useful for routes that work with or without auth
 */
function optionalAuth(req, res, next) {
  // User is already loaded by passport if authenticated
  next();
}

/**
 * Middleware to check if user is banned
 */
function checkBanned(req, res, next) {
  if (req.isAuthenticated() && req.user.is_banned) {
    return res.status(403).json({
      success: false,
      error: 'Account banned',
      message: 'Your account has been banned from SkinSwap'
    });
  }
  next();
}

module.exports = {
  requireAuth,
  optionalAuth,
  checkBanned
};
