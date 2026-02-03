// =================================
// BACKEND: routes/inventory.js
// =================================

const express = require('express');
const router = express.Router();

const CS2_APP_ID = 730;
const CS2_CONTEXT_ID = 2;

/**
 * GET /api/inventory/:steamId
 */
router.get('/:steamId', async (req, res) => {
  const { steamId } = req.params;
  
  if (!/^\d{17}$/.test(steamId)) {
    return res.status(400).json({ 
      success: false, 
      error: 'Invalid Steam ID format' 
    });
  }
  
  try {
    console.log(`📦 Fetching inventory for: ${steamId}`);
    
    const url = `https://steamcommunity.com/inventory/${steamId}/${CS2_APP_ID}/${CS2_CONTEXT_ID}?l=english&count=500`;
    
    const response = await fetch(url, {
      headers: {
        'Accept': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    });
    
    if (!response.ok) {
      if (response.status === 403) {
        return res.status(403).json({ success: false, error: 'Inventory is private' });
      }
      if (response.status === 429) {
        return res.status(429).json({ success: false, error: 'Rate limited. Try again later.' });
      }
      throw new Error(`Steam API returned ${response.status}`);
    }
    
    const data = await response.json();
    
    if (!data.success) {
      return res.status(404).json({ success: false, error: 'Could not load inventory' });
    }
    
    const items = parseInventory(data);
    console.log(`✅ Found ${items.length} items`);
    
    res.json({ success: true, steamId, itemCount: items.length, items });
    
  } catch (error) {
    console.error('❌ Inventory error:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

function parseInventory(data) {
  const items = [];
  if (!data.assets || !data.descriptions) return items;
  
  const descMap = new Map();
  for (const desc of data.descriptions) {
    descMap.set(`${desc.classid}_${desc.instanceid}`, desc);
  }
  
  for (const asset of data.assets) {
    const desc = descMap.get(`${asset.classid}_${asset.instanceid}`);
    if (!desc) continue;
    
    const tags = {};
    if (desc.tags) {
      for (const tag of desc.tags) {
        tags[tag.category] = { name: tag.localized_tag_name, color: tag.color || null };
      }
    }
    
    const rarityColor = tags['Rarity']?.color || 'b0c3d9';
    const imageUrl = desc.icon_url 
      ? `https://community.cloudflare.steamstatic.com/economy/image/${desc.icon_url}`
      : null;
    
    items.push({
      assetId: asset.assetid,
      name: desc.name,
      marketHashName: desc.market_hash_name,
      type: tags['Type']?.name || 'Unknown',
      weapon: tags['Weapon']?.name || null,
      exterior: tags['Exterior']?.name || null,
      rarity: tags['Rarity']?.name || 'Common',
      rarityColor: `#${rarityColor}`,
      image: imageUrl,
      tradable: desc.tradable === 1,
      marketable: desc.marketable === 1,
      stickers: extractStickers(desc)
    });
  }
  
  // Sort by rarity
  const rarityOrder = {
    'Contraband': 0, 'Covert': 1, 'Classified': 2, 'Restricted': 3,
    'Mil-Spec Grade': 4, 'Industrial Grade': 5, 'Consumer Grade': 6, 'Base Grade': 7
  };
  items.sort((a, b) => (rarityOrder[a.rarity] ?? 99) - (rarityOrder[b.rarity] ?? 99));
  
  return items;
}

function extractStickers(desc) {
  const stickers = [];
  if (desc.descriptions) {
    for (const d of desc.descriptions) {
      if (d.value?.includes('sticker_info')) {
        const matches = d.value.matchAll(/alt="([^"]+)"/g);
        for (const match of matches) stickers.push({ name: match[1] });
      }
    }
  }
  return stickers;
}

module.exports = router;