// =================================
// USER API ROUTES
// =================================

const express = require('express');
const router = express.Router();
const { db } = require('../config/database');
const { requireAuth } = require('../middleware/auth');

/**
 * GET /api/users/me
 * Get current logged-in user's profile
 */
router.get('/me', requireAuth, (req, res) => {
  res.json({
    success: true,
    user: req.user
  });
});

/**
 * GET /api/users/:id
 * Get a user's public profile
 */
router.get('/:id', (req, res) => {
  try {
    const user = db.prepare(`
      SELECT 
        id, steam_id, username, avatar, profile_url,
        created_at, level, current_xp, total_xp,
        completed_trades, verified_trades, disputes,
        equipped_frame, equipped_border, equipped_name_effect
      FROM users 
      WHERE id = ?
    `).get(req.params.id);
    
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    res.json({ success: true, user });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch user' });
  }
});

/**
 * PUT /api/users/me/cosmetics
 * Update user's equipped cosmetics
 */
router.put('/me/cosmetics', requireAuth, (req, res) => {
  const { frame, border, nameEffect } = req.body;
  
  try {
    db.prepare(`
      UPDATE users 
      SET equipped_frame = ?,
          equipped_border = ?,
          equipped_name_effect = ?
      WHERE id = ?
    `).run(
      frame || '',
      border || '',
      nameEffect || '',
      req.user.id
    );
    
    res.json({ success: true, message: 'Cosmetics updated' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update cosmetics' });
  }
});

/**
 * GET /api/users/leaderboard
 * Get top users for leaderboard
 */
router.get('/leaderboard/:type', (req, res) => {
  const { type } = req.params;
  const limit = Math.min(parseInt(req.query.limit) || 50, 100);
  const offset = parseInt(req.query.offset) || 0;
  
  let orderBy;
  switch (type) {
    case 'xp':
      orderBy = 'total_xp DESC';
      break;
    case 'trades':
      orderBy = 'completed_trades DESC';
      break;
    case 'level':
    default:
      orderBy = 'level DESC, total_xp DESC';
  }
  
  try {
    const users = db.prepare(`
      SELECT 
        id, username, avatar, level, total_xp,
        completed_trades, disputes,
        equipped_frame, equipped_border, equipped_name_effect
      FROM users 
      WHERE is_banned = 0
      ORDER BY ${orderBy}
      LIMIT ? OFFSET ?
    `).all(limit, offset);
    
    // Add rank numbers
    const rankedUsers = users.map((user, index) => ({
      rank: offset + index + 1,
      ...user
    }));
    
    res.json({ success: true, users: rankedUsers });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch leaderboard' });
  }
});

module.exports = router;
