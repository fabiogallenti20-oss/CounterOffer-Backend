// =================================
// DATABASE CONFIGURATION (SQLite)
// =================================
// Using SQLite for simplicity - can migrate to PostgreSQL later

const Database = require('better-sqlite3');
const path = require('path');

// Create database file in project root
const dbPath = path.join(__dirname, '..', 'skinswap.db');
const db = new Database(dbPath);

// Enable foreign keys
db.pragma('foreign_keys = ON');

/**
 * Initialize database tables
 */
function initDatabase() {
  console.log('📦 Initializing database...');

  // Users table
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      steam_id TEXT UNIQUE NOT NULL,
      username TEXT NOT NULL,
      avatar TEXT,
      profile_url TEXT,
      
      -- Account status
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      last_login DATETIME DEFAULT CURRENT_TIMESTAMP,
      is_banned INTEGER DEFAULT 0,
      
      -- Verification
      phone_verified INTEGER DEFAULT 0,
      email TEXT,
      email_verified INTEGER DEFAULT 0,
      
      -- Level system
      level INTEGER DEFAULT 1,
      current_xp INTEGER DEFAULT 0,
      total_xp INTEGER DEFAULT 0,
      
      -- Cosmetics (stored as JSON)
      equipped_frame TEXT DEFAULT '',
      equipped_border TEXT DEFAULT '',
      equipped_name_effect TEXT DEFAULT '',
      
      -- Settings (stored as JSON)
      settings TEXT DEFAULT '{}',
      
      -- Stats
      completed_trades INTEGER DEFAULT 0,
      verified_trades INTEGER DEFAULT 0,
      disputes INTEGER DEFAULT 0
    )
  `);

  // Trades table
  db.exec(`
    CREATE TABLE IF NOT EXISTS trades (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      
      -- Trade details
      offering TEXT NOT NULL,
      looking_for TEXT NOT NULL,
      price_min REAL,
      price_max REAL,
      description TEXT,
      
      -- Status & verification
      status TEXT DEFAULT 'active',
      inventory_verified INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `);

  // Messages table
  db.exec(`
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sender_id INTEGER NOT NULL,
      receiver_id INTEGER NOT NULL,
      
      content TEXT NOT NULL,
      read INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      
      -- Optional: link to a trade being discussed
      trade_id INTEGER,
      
      FOREIGN KEY (sender_id) REFERENCES users(id),
      FOREIGN KEY (receiver_id) REFERENCES users(id),
      FOREIGN KEY (trade_id) REFERENCES trades(id)
    )
  `);

  // XP History table (for tracking XP gains)
  db.exec(`
    CREATE TABLE IF NOT EXISTS xp_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      
      xp_amount INTEGER NOT NULL,
      reason TEXT,
      trade_id INTEGER,
      
      -- Anti-abuse tracking
      partner_id INTEGER,
      
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      status TEXT DEFAULT 'pending',
      unlocks_at DATETIME,
      
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (trade_id) REFERENCES trades(id),
      FOREIGN KEY (partner_id) REFERENCES users(id)
    )
  `);

  // Partner history (for XP decay tracking)
  db.exec(`
    CREATE TABLE IF NOT EXISTS partner_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      partner_id INTEGER NOT NULL,
      
      trade_count INTEGER DEFAULT 1,
      last_trade_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      month_year TEXT,
      
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (partner_id) REFERENCES users(id),
      UNIQUE(user_id, partner_id, month_year)
    )
  `);

  console.log('✅ Database initialized successfully!');
}

/**
 * Get database instance
 */
function getDb() {
  return db;
}

module.exports = {
  initDatabase,
  getDb,
  db
};
