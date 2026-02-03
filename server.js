// =================================
// SKINSWAP BACKEND - MAIN SERVER
// =================================

require('dotenv').config();

const express = require('express');
const session = require('express-session');
const passport = require('passport');
const cors = require('cors');
const path = require('path');

// Import configurations
const { initDatabase } = require('./config/database');
require('./config/passport');

// Import routes
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const tradeRoutes = require('./routes/trades');
const inventoryRoutes = require('./routes/inventory');

// Create Express app
const app = express();
const PORT = process.env.PORT || 3000;

// Trust proxy (needed for some deployments)
app.set('trust proxy', 1);

// =================================
// MIDDLEWARE
// =================================

// CORS
app.use(cors({
  origin: [
    process.env.FRONTEND_URL || 'http://localhost:5500',
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://localhost:5500',
    'http://127.0.0.1:5500'
  ],
  credentials: true
}));

// Parse JSON
app.use(express.json({ limit: '10kb' }));

// Session - MUST be before passport
app.use(session({
  secret: process.env.SESSION_SECRET || 'change-this-secret',
  resave: true,
  saveUninitialized: true,
  name: 'skinswap.sid',
  cookie: {
    secure: false,
    httpOnly: true,
    maxAge: 24 * 60 * 60 * 1000,
    sameSite: 'lax'
  }
}));

// Passport
app.use(passport.initialize());
app.use(passport.session());

// Static files
app.use(express.static('public'));

// =================================
// ROUTES
// =================================

app.get('/', (req, res) => {
  res.json({ 
    message: '🎮 SkinSwap API is running!',
    version: '1.0.0'
  });
});

app.use('/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/trades', tradeRoutes);
app.use('/api/inventory', inventoryRoutes);

// 404
app.use((req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

// Error handler
app.use((err, req, res, next) => {
  console.error('Error:', err.message);
  res.status(500).json({ error: err.message });
});

// =================================
// START
// =================================

initDatabase();

app.listen(PORT, () => {
  console.log('');
  console.log('🎮 ================================');
  console.log('   SKINSWAP BACKEND SERVER');
  console.log('================================');
  console.log(`✅ Server: http://localhost:${PORT}`);
  console.log(`✅ Steam login: http://localhost:${PORT}/auth/steam`);
  console.log('================================');
  console.log('');
});