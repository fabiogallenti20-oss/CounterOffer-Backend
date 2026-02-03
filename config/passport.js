// =================================
// PASSPORT STEAM AUTHENTICATION
// =================================

const passport = require('passport');
const SteamStrategy = require('passport-steam').Strategy;
const { db } = require('./database');

const baseUrl = process.env.BASE_URL || 'http://localhost:3000';

// Debug: Log configuration
console.log('🔧 Steam Auth Config:');
console.log('   Return URL:', `${baseUrl}/auth/steam/callback`);
console.log('   Realm:', baseUrl + '/');
console.log('   API Key:', process.env.STEAM_API_KEY ? '✓ Set' : '✗ MISSING!');

// Configure Steam Strategy with profile option
passport.use(new SteamStrategy({
    returnURL: `${baseUrl}/auth/steam/callback`,
    realm: baseUrl + '/',
    apiKey: process.env.STEAM_API_KEY,
    profile: true  // This ensures we get profile data
  },
  function(identifier, profile, done) {
    console.log('📥 Steam verify callback');
    console.log('   Identifier:', identifier);
    console.log('   Profile:', profile ? 'received' : 'missing');
  
    if (!profile) {
      console.error('❌ No profile received from Steam');
      return done(new Error('No profile received'), null);
    }
    
    console.log('   Steam ID:', profile.id);
    console.log('   Name:', profile.displayName);
    
    try {
      // Check if user exists
      const existingUser = db.prepare(
        'SELECT * FROM users WHERE steam_id = ?'
      ).get(profile.id);
      
      if (existingUser) {
        // Update existing user
        db.prepare(`
          UPDATE users 
          SET last_login = CURRENT_TIMESTAMP,
              username = ?,
              avatar = ?
          WHERE steam_id = ?
        `).run(
          profile.displayName,
          profile.photos?.[2]?.value || profile.photos?.[0]?.value || '',
          profile.id
        );
        
        console.log('✅ Returning existing user:', existingUser.username);
        return done(null, existingUser);
      }
      
      // Create new user
      console.log('🆕 Creating new user...');
      const result = db.prepare(`
        INSERT INTO users (steam_id, username, avatar, profile_url)
        VALUES (?, ?, ?, ?)
      `).run(
        profile.id,
        profile.displayName,
        profile.photos?.[2]?.value || profile.photos?.[0]?.value || '',
        profile._json?.profileurl || ''
      );
      
      const newUser = db.prepare(
        'SELECT * FROM users WHERE id = ?'
      ).get(result.lastInsertRowid);
      
      console.log('✅ Created new user:', newUser.username);
      return done(null, newUser);
      
    } catch (error) {
      console.error('❌ Database error:', error.message);
      return done(error, null);
    }
  }
));

// Serialize user for session
passport.serializeUser((user, done) => {
  done(null, user.id);
});

// Deserialize user from session
passport.deserializeUser((id, done) => {
  try {
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    done(null, user);
  } catch (error) {
    done(error, null);
  }
});

module.exports = passport;