// =================================
// STEAM INVENTORY VERIFICATION
// =================================
// Verifies users actually own the items they claim to trade

const https = require('https');

/**
 * Fetch a user's CS2 inventory from Steam
 * @param {string} steamId - User's Steam64 ID
 * @returns {Promise<Array>} - Array of inventory items
 */
async function fetchSteamInventory(steamId) {
  return new Promise((resolve, reject) => {
    // CS2 App ID = 730
    const url = `https://steamcommunity.com/inventory/${steamId}/730/2?l=english&count=5000`;
    
    https.get(url, (res) => {
      let data = '';
      
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          // Handle private inventory
          if (res.statusCode === 403) {
            return resolve({ error: 'private', items: [] });
          }
          
          if (res.statusCode !== 200) {
            return resolve({ error: 'unavailable', items: [] });
          }
          
          const inventory = JSON.parse(data);
          
          if (!inventory.success) {
            return resolve({ error: 'failed', items: [] });
          }
          
          // Parse inventory items
          const items = (inventory.descriptions || []).map(item => ({
            name: item.market_name || item.name,
            type: item.type,
            tradable: item.tradable === 1,
            marketable: item.marketable === 1,
            iconUrl: item.icon_url,
            rarity: extractRarity(item.tags),
            exterior: extractExterior(item.tags),
            assetId: item.classid
          }));
          
          resolve({ error: null, items });
        } catch (err) {
          resolve({ error: 'parse_error', items: [] });
        }
      });
    }).on('error', (err) => {
      resolve({ error: 'network_error', items: [] });
    });
  });
}

/**
 * Extract rarity from item tags
 */
function extractRarity(tags) {
  if (!tags) return 'Unknown';
  const rarityTag = tags.find(t => t.category === 'Rarity');
  return rarityTag?.localized_tag_name || 'Unknown';
}

/**
 * Extract exterior/wear from item tags
 */
function extractExterior(tags) {
  if (!tags) return null;
  const exteriorTag = tags.find(t => t.category === 'Exterior');
  return exteriorTag?.localized_tag_name || null;
}

/**
 * Verify a user owns specific items
 * @param {string} steamId - User's Steam64 ID
 * @param {Array<string>} itemNames - Items to verify
 * @returns {Promise<Object>} - Verification result
 */
async function verifyOwnership(steamId, itemNames) {
  const inventory = await fetchSteamInventory(steamId);
  
  if (inventory.error === 'private') {
    return {
      verified: false,
      error: 'Inventory is private. Please make your Steam inventory public to trade.',
      items: []
    };
  }
  
  if (inventory.error) {
    return {
      verified: false,
      error: 'Could not fetch inventory. Please try again later.',
      items: []
    };
  }
  
  const ownedItemNames = inventory.items.map(i => i.name.toLowerCase());
  const verification = [];
  
  for (const itemName of itemNames) {
    const owned = ownedItemNames.includes(itemName.toLowerCase());
    const tradable = inventory.items.find(
      i => i.name.toLowerCase() === itemName.toLowerCase()
    )?.tradable || false;
    
    verification.push({
      name: itemName,
      owned,
      tradable,
      status: owned ? (tradable ? 'verified' : 'not_tradable') : 'not_owned'
    });
  }
  
  const allVerified = verification.every(v => v.status === 'verified');
  
  return {
    verified: allVerified,
    error: allVerified ? null : 'Some items could not be verified',
    items: verification
  };
}

/**
 * Get Steam user profile info
 * @param {string} steamId - User's Steam64 ID
 * @param {string} apiKey - Steam API key
 */
async function getSteamProfile(steamId, apiKey) {
  return new Promise((resolve, reject) => {
    const url = `https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v0002/?key=${apiKey}&steamids=${steamId}`;
    
    https.get(url, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const result = JSON.parse(data);
          const player = result.response?.players?.[0];
          
          if (!player) {
            return resolve(null);
          }
          
          resolve({
            steamId: player.steamid,
            username: player.personaname,
            avatar: player.avatarfull,
            profileUrl: player.profileurl,
            profileState: player.communityvisibilitystate, // 3 = public
            accountCreated: player.timecreated ? new Date(player.timecreated * 1000) : null,
            lastLogoff: player.lastlogoff ? new Date(player.lastlogoff * 1000) : null
          });
        } catch (err) {
          resolve(null);
        }
      });
    }).on('error', () => resolve(null));
  });
}

/**
 * Get Steam user's level
 * @param {string} steamId - User's Steam64 ID
 * @param {string} apiKey - Steam API key
 */
async function getSteamLevel(steamId, apiKey) {
  return new Promise((resolve, reject) => {
    const url = `https://api.steampowered.com/IPlayerService/GetSteamLevel/v1/?key=${apiKey}&steamid=${steamId}`;
    
    https.get(url, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const result = JSON.parse(data);
          resolve(result.response?.player_level || 0);
        } catch (err) {
          resolve(0);
        }
      });
    }).on('error', () => resolve(0));
  });
}

/**
 * Check if user meets trading requirements
 */
async function checkTradingRequirements(steamId, apiKey) {
  const [profile, level] = await Promise.all([
    getSteamProfile(steamId, apiKey),
    getSteamLevel(steamId, apiKey)
  ]);
  
  const requirements = {
    passed: true,
    checks: []
  };
  
  // Check profile visibility
  if (!profile || profile.profileState !== 3) {
    requirements.passed = false;
    requirements.checks.push({
      name: 'Public Profile',
      passed: false,
      message: 'Your Steam profile must be public'
    });
  } else {
    requirements.checks.push({
      name: 'Public Profile',
      passed: true
    });
  }
  
  // Check Steam level (minimum 5)
  const minLevel = 5;
  if (level < minLevel) {
    requirements.passed = false;
    requirements.checks.push({
      name: 'Steam Level',
      passed: false,
      message: `Your Steam level must be at least ${minLevel} (currently ${level})`
    });
  } else {
    requirements.checks.push({
      name: 'Steam Level',
      passed: true,
      value: level
    });
  }
  
  // Check account age (minimum 30 days)
  if (profile?.accountCreated) {
    const daysSinceCreation = (Date.now() - profile.accountCreated.getTime()) / (1000 * 60 * 60 * 24);
    const minDays = 30;
    
    if (daysSinceCreation < minDays) {
      requirements.passed = false;
      requirements.checks.push({
        name: 'Account Age',
        passed: false,
        message: `Steam account must be at least ${minDays} days old`
      });
    } else {
      requirements.checks.push({
        name: 'Account Age',
        passed: true,
        value: Math.floor(daysSinceCreation) + ' days'
      });
    }
  }
  
  return requirements;
}

module.exports = {
  fetchSteamInventory,
  verifyOwnership,
  getSteamProfile,
  getSteamLevel,
  checkTradingRequirements
};
