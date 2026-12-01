const https = require('https');

// Use service role key for admin operations
const token = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1yZXFsZHZsa2tlZGNneXhjYW9uIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3NDcxMDkxMCwiZXhwIjoyMDkwMjg2OTEwfQ.2J9Xo7Jr8u4gn7UbfAGqyouoip51h2AVf4b6_SN9M_U';

// Default placeholder images by category - gray style with icons
const DEFAULT_IMAGES = {
  iphone: 'https://placehold.co/400x300/e5e7eb/6b7280?text=iPhone',
  ipad: 'https://placehold.co/400x300/e5e7eb/6b7280?text=iPad',
  macbook: 'https://placehold.co/400x300/e5e7eb/6b7280?text=MacBook',
  watch: 'https://placehold.co/400x300/e5e7eb/6b7280?text=Apple+Watch',
  airpods: 'https://placehold.co/400x300/e5e7eb/6b7280?text=AirPods',
  accessory: 'https://placehold.co/400x300/e5e7eb/6b7280?text=Accessory'
};

function getDefaultThumbnail(series, category) {
  const name = series.toLowerCase();
  if (name.includes('iphone')) return DEFAULT_IMAGES.iphone;
  if (name.includes('ipad')) return DEFAULT_IMAGES.ipad;
  if (name.includes('macbook')) return DEFAULT_IMAGES.macbook;
  if (name.includes('apple watch')) return DEFAULT_IMAGES.watch;
  if (name.includes('airpod')) return DEFAULT_IMAGES.airpods;
  if (name.includes('charger') || name.includes('cable') || name.includes('adaptor') || name.includes('case')) return DEFAULT_IMAGES.accessory;
  return DEFAULT_IMAGES[category] || DEFAULT_IMAGES.accessory;
}

// Warranty type to group label mapping
// 1 ARTICLE = 1 SERIES + 1 WARRANTY GROUP (all storage + all colors combined)
const WARRANTY_GROUPS = {
  resmi_bc: 'RESMI BEACUKAI',
  ibox: 'RESMI INDONESIA',
  inter: 'INTER',
  whitelist: 'WHITELIST',
  digimap: 'RESMI INDONESIA',
  resmi: 'RESMI INDONESIA'
};

function request(method, path, body = null) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'mreqldvlkkedcgyxcaon.supabase.co',
      path: path,
      method: method,
      headers: {
        'apikey': token,
        'Authorization': 'Bearer ' + token,
        'Content-Type': 'application/json',
        'Prefer': 'return=minimal'
      }
    };
    const req = https.request(options, res => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve({ status: res.statusCode, data: data });
        } else {
          reject({ status: res.statusCode, error: data });
        }
      });
    });
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

function requestBatch(method, path, body) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'mreqldvlkkedcgyxcaon.supabase.co',
      path: path,
      method: method,
      headers: {
        'apikey': token,
        'Authorization': 'Bearer ' + token,
        'Content-Type': 'application/json',
        'Prefer': 'return=representation'
      }
    };
    const req = https.request(options, res => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve({ status: res.statusCode, data: parsed });
          } else {
            reject({ status: res.statusCode, error: parsed });
          }
        } catch (e) {
          resolve({ status: res.statusCode, data: data });
        }
      });
    });
    req.on('error', reject);
    req.write(JSON.stringify(body));
    req.end();
  });
}

function getWarrantyGroup(wt) {
  return WARRANTY_GROUPS[wt] || 'RESMI INDONESIA';
}

function normalizeSeriesName(series) {
  // Normalize: "Iphone 11" -> "iPhone 11", "Iphone Xr" -> "iPhone XR", etc.
  return series.replace(/^Iphone\s+/i, 'iPhone ').replace(/^iPhone\s+/i, 'iPhone ');
}

function formatDisplayName(series, warrantyGroup, storages) {
  // Format: "iPhone 11 Basic 64/128/256GB RESMI BEACUKAI FULLSET"
  // or for products without storage: "Apple Cable C To C RESMI INDONESIA FULLSET"
  let name = normalizeSeriesName(series);

  // Normalize iPhone naming
  const match = name.match(/^iPhone\s*(\d+)\s*(Pro Max|Pro|Plus|Mini|Basic)?\s*(.*)/i);
  if (match) {
    let prefix = 'iPhone ' + match[1];
    if (match[2]) {
      if (match[2].toLowerCase() === 'basic') {
        prefix += ' Basic';
      } else {
        prefix += ' ' + match[2];
      }
    }
    name = prefix;
  }

  // Add storage list only if there are actual storage values
  const sortedStorages = [...storages].sort((a, b) => a - b);
  let storageSuffix = '';
  if (sortedStorages.length > 0) {
    storageSuffix = ' ' + sortedStorages.join('/') + 'GB';
  }

  return `${name}${storageSuffix} ${warrantyGroup} FULLSET`.replace(/\s+/g, ' ').trim();
}

function generateSlug(displayName) {
  return displayName.toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .substring(0, 100);
}

async function main() {
  console.log('🚀 Starting catalog regeneration (1 article = 1 series + 1 warranty group)...\n');

  // Step 1: Fetch all active master products
  console.log('📦 Fetching master products...');
  const masterRes = await new Promise((resolve, reject) => {
    const options = {
      hostname: 'mreqldvlkkedcgyxcaon.supabase.co',
      path: '/rest/v1/master_products?select=id,series,warranty_type,category,storage_gb,color&is_active=eq.true&deleted_at=is.null&order=series,storage_gb',
      method: 'GET',
      headers: { 'apikey': token, 'Authorization': 'Bearer ' + token }
    };
    const req = https.request(options, res => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          reject(e);
        }
      });
    });
    req.on('error', reject);
    req.end();
  });

  // Filter out DUMMY products and inactive
  const masterProducts = masterRes.filter(p => p.is_active !== false && !p.deleted_at);
  console.log('   Found ' + masterProducts.length + ' active master products\n');

  // Step 2: Get existing catalog products
  console.log('🔍 Checking existing catalog...');
  let existingCatalog = [];
  try {
    const catalogRes = await new Promise((resolve, reject) => {
      const options = {
        hostname: 'mreqldvlkkedcgyxcaon.supabase.co',
        path: '/rest/v1/catalog_products?select=id,product_id,catalog_series,catalog_warranty_type,display_name',
        method: 'GET',
        headers: { 'apikey': token, 'Authorization': 'Bearer ' + token }
      };
      const req = https.request(options, res => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => resolve(JSON.parse(data)));
      });
      req.on('error', reject);
      req.end();
    });
    existingCatalog = catalogRes;
  } catch (e) {
    console.log('   No existing catalog or error:', e.message);
  }
  console.log('   Found ' + existingCatalog.length + ' existing catalog items\n');

  // Step 3: Group master products by series + warranty_group (NOT by storage!)
  // 1 article = 1 series + 1 warranty group (all storages combined)
  const groups = new Map();

  for (const mp of masterProducts) {
    // Skip DUMMY products
    if (mp.series.toUpperCase().startsWith('DUMMY')) continue;

    const wt = mp.warranty_type || 'unknown';
    const wg = getWarrantyGroup(wt);
    const normalizedSeries = normalizeSeriesName(mp.series);
    const key = `${normalizedSeries}||${wg}`;

    if (!groups.has(key)) {
      groups.set(key, {
        original_series: mp.series,
        series: normalizedSeries,
        warranty_group: wg,
        warranty_type: wt,
        category: mp.category,
        product_ids: [],
        storages: new Set(),
        colors: new Set()
      });
    }

    const group = groups.get(key);
    group.product_ids.push(mp.id);
    if (mp.storage_gb) group.storages.add(mp.storage_gb);
    if (mp.color) group.colors.add(mp.color);
  }

  console.log('   Unique series+warranty groups to create: ' + groups.size + '\n');

  // Step 4: Build existing keys for comparison
  const existingKeys = new Set();
  for (const c of existingCatalog) {
    const wg = c.catalog_warranty_type || '';
    existingKeys.add(`${c.catalog_series}||${wg}`);
  }

  // Step 5: Delete existing catalog items that don't match new structure
  console.log('🗑️  Checking existing catalog for cleanup...');

  const toDelete = existingCatalog.filter(c => {
    const wg = c.catalog_warranty_type || '';
    const key = `${c.catalog_series}||${wg}`;
    return !groups.has(key); // Delete if no matching group
  });

  if (toDelete.length > 0) {
    console.log('   Deleting ' + toDelete.length + ' outdated catalog items...');
    for (const item of toDelete) {
      try {
        await request('DELETE', '/rest/v1/catalog_products?id=eq.' + item.id);
      } catch (e) {
        // ignore
      }
    }
    console.log('   Deleted\n');
  }

  // Step 6: Build new catalog items
  console.log('✨ Building new catalog items...');

  const toInsert = [];
  const toUpdate = [];

  for (const [key, group] of groups) {
    const displayName = formatDisplayName(group.series, group.warranty_group, group.storages);
    const slug = generateSlug(displayName);
    const defaultImage = getDefaultThumbnail(group.series, group.category);

    const existing = existingCatalog.find(c =>
      c.catalog_series === group.series && c.catalog_warranty_type === group.warranty_group
    );

    if (existing) {
      // Update existing item with correct display name
      toUpdate.push({
        id: existing.id,
        display_name: displayName,
        catalog_series: group.series,
        catalog_warranty_type: group.warranty_group,
        thumbnail_url: defaultImage
      });
    } else {
      // Create new item
      toInsert.push({
        product_id: group.product_ids[0],
        display_name: displayName,
        slug: slug,
        catalog_status: 'published',
        publish_to_pos: true,
        publish_to_web: true,
        publish_to_marketplace: true,
        price_strategy: 'min_price',
        highlight_product: false,
        show_condition_breakdown: false,
        thumbnail_url: defaultImage,
        gallery_urls: [],
        catalog_series: group.series,
        catalog_warranty_type: group.warranty_group
      });
    }
  }

  console.log('   To INSERT: ' + toInsert.length);
  console.log('   To UPDATE: ' + toUpdate.length + '\n');

  // Step 7: Update existing items
  if (toUpdate.length > 0) {
    console.log('📝 Updating ' + toUpdate.length + ' existing items...');
    for (const item of toUpdate) {
      try {
        await request('PATCH', '/rest/v1/catalog_products?id=eq.' + item.id, {
          display_name: item.display_name,
          catalog_series: item.catalog_series,
          catalog_warranty_type: item.catalog_warranty_type,
          thumbnail_url: item.thumbnail_url
        });
      } catch (e) {
        console.log('   Update error for:', item.display_name);
      }
    }
    console.log('   Done updating\n');
  }

  // Step 8: Insert new items
  if (toInsert.length > 0) {
    console.log('➕ Inserting ' + toInsert.length + ' new items...');

    const batchSize = 25;
    let inserted = 0;

    for (let i = 0; i < toInsert.length; i += batchSize) {
      const batch = toInsert.slice(i, i + batchSize);

      try {
        await requestBatch('POST', '/rest/v1/catalog_products', batch);
        inserted += batch.length;
        console.log('   Inserted ' + inserted + '/' + toInsert.length + '...');
      } catch (e) {
        console.log('   Batch error, trying one by one...');
        for (const item of batch) {
          try {
            await request('POST', '/rest/v1/catalog_products', item);
            inserted++;
          } catch (e2) {
            console.log('   Error: ' + item.display_name);
          }
        }
      }
    }
    console.log('   Done inserting\n');
  }

  // Summary
  console.log('═══════════════════════════════════════════');
  console.log('✅ CATALOG REGENERATION COMPLETE!');
  console.log('═══════════════════════════════════════════');
  console.log('📋 Structure: 1 article = 1 series + 1 warranty group');
  console.log('   - All storage variants combined in 1 article');
  console.log('   - All color variants included');
  console.log('   - Example: iPhone 11 Basic 64/128/256GB RESMI BEACUKAI FULLSET');
  console.log('');
  console.log('📊 Summary:');
  console.log('   - Total groups: ' + groups.size);
  console.log('   - New items inserted: ' + toInsert.length);
  console.log('   - Items updated: ' + toUpdate.length);
  console.log('   - Items deleted: ' + toDelete.length);
  console.log('═══════════════════════════════════════════\n');
}

main().catch(console.error);