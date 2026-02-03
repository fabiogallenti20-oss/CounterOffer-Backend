// =================================
// TRADE API ROUTES
// =================================

const express = require('express');
const router = express.Router();
const { db } = require('../config/database');
const { requireAuth } = require('../middleware/auth');
const { 
  rateLimiters, 
  validateTradeData, 
  requireAccountAge,
  logSuspiciousActivity 
} = require('../middleware/security');
const { verifyOwnership, checkTradingRequirements } = require('../services/steam');

/**
 * GET /api/trades
 * Get all active trades (trade feed)
 */
router.get('/', (req, res) => {
  const limit = Math.min(parseInt(req.query.limit) || 20, 50);
  const offset = parseInt(req.query.offset) || 0;
  
  try {
    const trades = db.prepare(`
      SELECT 
        t.*,
        u.id as user_id,
        u.username,
        u.avatar,
        u.steam_id,
        u.level,
        u.current_xp,
        u.total_xp,
        u.completed_trades,
        u.verified_trades,
        u.disputes,
        u.phone_verified,
        u.created_at as user_created_at,
        u.equipped_frame,
        u.equipped_border,
        u.equipped_name_effect
      FROM trades t
      JOIN users u ON t.user_id = u.id
      WHERE t.status = 'active' AND u.is_banned = 0
      ORDER BY t.created_at DESC
      LIMIT ? OFFSET ?
    `).all(limit, offset);
    
    // Format trades to match frontend structure
    const formattedTrades = trades.map(t => ({
      id: t.id,
      offering: JSON.parse(t.offering),
      lookingFor: t.looking_for,
      priceRange: {
        min: t.price_min,
        max: t.price_max
      },
      description: t.description,
      status: t.status,
      verified: !!t.inventory_verified,
      timestamp: t.created_at,
      user: {
        id: t.user_id,
        steamId: t.steam_id,
        name: t.username,
        avatar: t.avatar,
        level: t.level,
        currentXP: t.current_xp,
        totalXP: t.total_xp,
        completedTrades: t.completed_trades,
        verifiedTrades: t.verified_trades,
        disputes: t.disputes,
        phoneVerified: !!t.phone_verified,
        accountCreated: t.user_created_at,
        equippedFrame: t.equipped_frame,
        equippedBorder: t.equipped_border,
        equippedNameEffect: t.equipped_name_effect
      }
    }));
    
    res.json({ success: true, trades: formattedTrades });
  } catch (error) {
    console.error('Error fetching trades:', error);
    res.status(500).json({ error: 'Failed to fetch trades' });
  }
});

/**
 * GET /api/trades/:id
 * Get a single trade by ID
 */
router.get('/:id', (req, res) => {
  try {
    const trade = db.prepare(`
      SELECT 
        t.*,
        u.id as user_id,
        u.username,
        u.avatar,
        u.steam_id,
        u.level,
        u.completed_trades,
        u.equipped_frame,
        u.equipped_border,
        u.equipped_name_effect
      FROM trades t
      JOIN users u ON t.user_id = u.id
      WHERE t.id = ?
    `).get(req.params.id);
    
    if (!trade) {
      return res.status(404).json({ error: 'Trade not found' });
    }
    
    res.json({ 
      success: true, 
      trade: {
        ...trade,
        offering: JSON.parse(trade.offering)
      }
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch trade' });
  }
});

/**
 * POST /api/trades
 * Create a new trade listing
 * Requires: auth, account age, rate limit, validation
 */
router.post('/', 
  requireAuth,
  rateLimiters.createTrade,
  requireAccountAge(7), // Account must be 7+ days old
  validateTradeData,
  async (req, res) => {
    const { offering, lookingFor, priceMin, priceMax, description, verifyInventory } = req.body;
    
    try {
      // Check trading requirements (Steam level, profile visibility)
      const requirements = await checkTradingRequirements(
        req.user.steam_id, 
        process.env.STEAM_API_KEY
      );
      
      if (!requirements.passed) {
        return res.status(403).json({
          error: 'Trading requirements not met',
          requirements: requirements.checks
        });
      }
      
      // Optional: Verify user owns the items
      let inventoryVerified = false;
      if (verifyInventory) {
        const verification = await verifyOwnership(req.user.steam_id, offering);
        
        if (!verification.verified) {
          logSuspiciousActivity(req, `Failed inventory verification: ${JSON.stringify(verification.items)}`, 'warning');
          return res.status(400).json({
            error: 'Inventory verification failed',
            message: verification.error,
            items: verification.items
          });
        }
        
        inventoryVerified = true;
      }
      
      // Check for duplicate trades (anti-spam)
      const recentTrade = db.prepare(`
        SELECT id FROM trades 
        WHERE user_id = ? 
        AND looking_for = ?
        AND created_at > datetime('now', '-5 minutes')
      `).get(req.user.id, lookingFor);
      
      if (recentTrade) {
        return res.status(429).json({
          error: 'Duplicate trade',
          message: 'You recently posted a similar trade. Please wait 5 minutes.'
        });
      }
      
      // Create the trade
      const result = db.prepare(`
        INSERT INTO trades (user_id, offering, looking_for, price_min, price_max, description, inventory_verified)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        req.user.id,
        JSON.stringify(offering),
        lookingFor,
        priceMin || null,
        priceMax || null,
        description || '',
        inventoryVerified ? 1 : 0
      );
      
      console.log(`✅ Trade created by ${req.user.username} (ID: ${result.lastInsertRowid})`);
      
      res.status(201).json({ 
        success: true, 
        message: 'Trade created',
        tradeId: result.lastInsertRowid,
        verified: inventoryVerified
      });
    } catch (error) {
      console.error('Error creating trade:', error);
      res.status(500).json({ error: 'Failed to create trade' });
    }
  }
);

/**
 * PUT /api/trades/:id
 * Update a trade listing (only owner)
 */
router.put('/:id', requireAuth, validateTradeData, (req, res) => {
  const { offering, lookingFor, priceMin, priceMax, description, status } = req.body;
  
  try {
    // Check ownership
    const trade = db.prepare('SELECT * FROM trades WHERE id = ?').get(req.params.id);
    
    if (!trade) {
      return res.status(404).json({ error: 'Trade not found' });
    }
    
    if (trade.user_id !== req.user.id) {
      logSuspiciousActivity(req, `Attempted to edit trade ${req.params.id} owned by user ${trade.user_id}`, 'warning');
      return res.status(403).json({ error: 'Not authorized' });
    }
    
    // Validate status transitions
    const validStatuses = ['active', 'completed', 'cancelled'];
    if (status && !validStatuses.includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }
    
    db.prepare(`
      UPDATE trades 
      SET offering = ?,
          looking_for = ?,
          price_min = ?,
          price_max = ?,
          description = ?,
          status = ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      JSON.stringify(offering || JSON.parse(trade.offering)),
      lookingFor || trade.looking_for,
      priceMin !== undefined ? priceMin : trade.price_min,
      priceMax !== undefined ? priceMax : trade.price_max,
      description !== undefined ? description : trade.description,
      status || trade.status,
      req.params.id
    );
    
    res.json({ success: true, message: 'Trade updated' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update trade' });
  }
});

/**
 * DELETE /api/trades/:id
 * Delete a trade listing (only owner)
 */
router.delete('/:id', requireAuth, (req, res) => {
  try {
    const trade = db.prepare('SELECT * FROM trades WHERE id = ?').get(req.params.id);
    
    if (!trade) {
      return res.status(404).json({ error: 'Trade not found' });
    }
    
    if (trade.user_id !== req.user.id) {
      logSuspiciousActivity(req, `Attempted to delete trade ${req.params.id} owned by user ${trade.user_id}`, 'warning');
      return res.status(403).json({ error: 'Not authorized' });
    }
    
    db.prepare('DELETE FROM trades WHERE id = ?').run(req.params.id);
    
    res.json({ success: true, message: 'Trade deleted' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete trade' });
  }
});

/**
 * GET /api/trades/user/:userId
 * Get all trades by a specific user
 */
router.get('/user/:userId', (req, res) => {
  try {
    const trades = db.prepare(`
      SELECT * FROM trades 
      WHERE user_id = ?
      ORDER BY created_at DESC
    `).all(req.params.userId);
    
    const formattedTrades = trades.map(t => ({
      ...t,
      offering: JSON.parse(t.offering)
    }));
    
    res.json({ success: true, trades: formattedTrades });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch user trades' });
  }
});

/**
 * POST /api/trades/:id/verify
 * Verify trade items against user's inventory
 */
router.post('/:id/verify', requireAuth, async (req, res) => {
  try {
    const trade = db.prepare('SELECT * FROM trades WHERE id = ?').get(req.params.id);
    
    if (!trade) {
      return res.status(404).json({ error: 'Trade not found' });
    }
    
    if (trade.user_id !== req.user.id) {
      return res.status(403).json({ error: 'Not authorized' });
    }
    
    const offering = JSON.parse(trade.offering);
    const verification = await verifyOwnership(req.user.steam_id, offering);
    
    if (verification.verified) {
      db.prepare('UPDATE trades SET inventory_verified = 1 WHERE id = ?').run(req.params.id);
    }
    
    res.json({
      success: true,
      verified: verification.verified,
      items: verification.items
    });
  } catch (error) {
    res.status(500).json({ error: 'Verification failed' });
  }
});

module.exports = router;
