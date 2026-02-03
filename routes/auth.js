// =================================
// AUTHENTICATION ROUTES
// =================================

const express = require('express');
const passport = require('passport');
const router = express.Router();

/**
 * GET /auth/steam
 * Initiates Steam OpenID authentication
 */
router.get('/steam', (req, res, next) => {
  console.log('🔑 Starting Steam authentication...');
  console.log('   Session ID:', req.sessionID);
  passport.authenticate('steam')(req, res, next);
});

/**
 * GET /auth/steam/callback
 * Steam redirects here after authentication
 */
router.get('/steam/callback', (req, res, next) => {
  console.log('📥 Steam callback received');
  console.log('   Full URL:', req.protocol + '://' + req.get('host') + req.originalUrl);
  console.log('   Query keys:', Object.keys(req.query));
  
  passport.authenticate('steam', { 
    failureRedirect: '/auth/failed',
    failureMessage: true
  }, (err, user, info) => {
    console.log('🔐 Authentication result:');
    console.log('   Error:', err ? err.message : 'none');
    console.log('   User:', user ? user.username || user.id : 'none');
    console.log('   Info:', JSON.stringify(info));
    
    if (err) {
      console.error('❌ Auth error:', err);
      return res.redirect('/auth/failed?error=' + encodeURIComponent(err.message));
    }
    
    if (!user) {
      console.error('❌ No user object');
      const errorMsg = info?.message || 'no_user';
      return res.redirect('/auth/failed?error=' + encodeURIComponent(errorMsg));
    }
    
    req.logIn(user, (loginErr) => {
      if (loginErr) {
        console.error('❌ Session login error:', loginErr);
        return res.redirect('/auth/failed?error=' + encodeURIComponent(loginErr.message));
      }
      
      console.log('✅ Login successful:', user.username);
      // For testing, redirect to backend test page
      // Change this to frontend URL when frontend is connected
      const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5500';
      return res.redirect(`${frontendUrl}/index.html?login=success`);
    });
  })(req, res, next);
});

/**
 * GET /auth/failed
 */
router.get('/failed', (req, res) => {
  const error = req.query.error || 'Unknown error';
  console.error('❌ Auth failed:', error);
  
  res.status(401).json({
    success: false,
    message: 'Steam authentication failed',
    error: error
  });
});

/**
 * GET /auth/logout
 */
router.get('/logout', (req, res) => {
  req.logout((err) => {
    if (err) {
      return res.status(500).json({ error: 'Logout failed' });
    }
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5500';
    res.redirect(`${frontendUrl}/index.html?logout=success`);
  });
});

/**
 * GET /auth/status
 */
router.get('/status', (req, res) => {
  if (req.isAuthenticated()) {
    res.json({
      authenticated: true,
      user: {
        id: req.user.id,
        steamId: req.user.steam_id,
        username: req.user.username,
        avatar: req.user.avatar,
        level: req.user.level,
        currentXP: req.user.current_xp,
        totalXP: req.user.total_xp,
        completedTrades: req.user.completed_trades,
        equippedFrame: req.user.equipped_frame,
        equippedBorder: req.user.equipped_border,
        equippedNameEffect: req.user.equipped_name_effect
      }
    });
  } else {
    res.json({ authenticated: false, user: null });
  }
});

/**
 * GET /auth/test
 */
router.get('/test', (req, res) => {
  res.json({
    message: 'Auth routes working',
    config: {
      baseUrl: process.env.BASE_URL,
      frontendUrl: process.env.FRONTEND_URL,
      steamApiKey: process.env.STEAM_API_KEY ? 'Set ✓' : 'MISSING ✗',
      returnUrl: `${process.env.BASE_URL}/auth/steam/callback`,
      realm: `${process.env.BASE_URL}/`
    }
  });
});

module.exports = router;