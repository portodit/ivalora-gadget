const https = require('https');

// Use service role key for admin operations
const token = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1yZXFsZHZsa2tlZGNneXhjYW9uIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3NDcxMDkxMCwiZXhwIjoyMDkwMjg2OTEwfQ.2J9Xo7Jr8u4gn7UbfAGqyouoip51h2AVf4b6_SN9M_U';

// Default placeholder images by category
const DEFAULT_IMAGES = {
  iphone: 'https://placehold.co/400x400/1a1a2e/white?text=iPhone',
  ipad: 'https://placehold.co/400x400/1a1a2e/white?text=iPad',
  macbook: 'https://placehold.co/400x400/1a1a2e/white?text=MacBook',
  watch: 'https://placehold.co/400x400/1a1a2e/white?text=Apple+Watch',
  airpods: 'https://placehold.co/400x400/1a1a2e/white?text=AirPods',
  accessory: 'https://placehold.co/400x400/1a1a2e/white?text=Accessory'
};

// Warranty type to Shopee-style label mapping
const WARRANTY_LABELS = {
  resmi_bc: 'BEACUKAI FULLSET',
  ibox: 'RESMI INDONESIA',
  inter: 'RESMI INDONESIA',
  digimap: 'RESMI INDONESIA',
  whitelist: 'RESMI INDONESIA',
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

function formatDisplayName(series, warrantyType, storageGb, category) {
  let name = series.toUpperCase();

  // Normalize iPhone naming (Shopee style: IP 13 PRO)
  const match = name.match(/^IPHONE\s*(\d+)\s*(PRO\s*MAX|PRO|PLUS|MINI|MAX)?\s*(.*)/i);
  if (match) {
    let prefix = 'IP ' + match[1];
    if (match[2]) {
      const variant = match[2].toUpperCase().replace(/\s+/g, ' ');
      prefix += ' ' + variant;
    }
    name = prefix + ' ' + (match[3] || '');

    // Add storage
    if (storageGb && storageGb > 0) {
      name += ' ' + storageGb + 'GB';
    }

    // Add warranty label
    if (warrantyType && WARRANTY_LABELS[warrantyType]) {
      name += ' ' + WARRANTY_LABELS[warrantyType];
    }

    return name.replace(/\s+/g, ' ').trim();
  }

  // Other products (iPad, MacBook, AirPods, etc.)
  if (storageGb && storageGb > 0) {
    name += ' ' + storageGb + 'GB';
  }

  if (warrantyType && WARRANTY_LABELS[warrantyType]) {
    name += ' ' + WARRANTY_LABELS[warrantyType];
  }

  return name.replace(/\s+/g, ' ').trim();
}

function generateSlug(series, warrantyType, storageGb) {
  let slug = series.toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');

  if (warrantyType) {
    slug += '-' + warrantyType;
  }
  if (storageGb && storageGb > 0) {
    slug += '-' + storageGb + 'gb';
  }

  return slug.substring(0, 100); // Limit slug length
}

async function main() {
  console.log('🚀 Starting catalog regeneration...\n');

  // Step 1: Fetch all active master products
  console.log('📦 Fetching master products...');
  const masterRes = await new Promise((resolve, reject) => {
    const options = {
      hostname: 'mreqldvlkkedcgyxcaon.supabase.co',
      path: '/rest/v1/master_products?select=id,series,warranty_type,category,storage_gb&is_active=eq.true&deleted_at=is.null&order=series,storage_gb',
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

  // Step 3: Group master products by series+warranty_type+storage
  const groups = new Map();

  for (const mp of masterProducts) {
    // Skip DUMMY products
    if (mp.series.toUpperCase().startsWith('DUMMY')) continue;

    const key = `${mp.series}|${mp.warranty_type || 'null'}|${mp.storage_gb || 'null'}`;

    if (!groups.has(key)) {
      groups.set(key, {
        product_id: mp.id,
        series: mp.series,
        warranty_type: mp.warranty_type,
        category: mp.category,
        storage_gb: mp.storage_gb
      });
    }
  }

  console.log('   Unique products to create: ' + groups.size + '\n');

  // Step 4: Delete all existing catalog items first (reset)
  console.log('🗑️  Deleting all existing catalog items...');
  if (existingCatalog.length > 0) {
    for (const item of existingCatalog) {
      try {
        await request('DELETE', '/rest/v1/catalog_products?id=eq.' + item.id);
      } catch (e) {
        // ignore
      }
    }
  }
  console.log('   Deleted ' + existingCatalog.length + ' items\n');

  // Step 5: Create new catalog items
  console.log('✨ Creating new catalog items...');

  const items = [];
  for (const [, group] of groups) {
    const displayName = formatDisplayName(
      group.series,
      group.warranty_type,
      group.storage_gb,
      group.category
    );
    const slug = generateSlug(group.series, group.warranty_type, group.storage_gb);
    const defaultImage = DEFAULT_IMAGES[group.category] || DEFAULT_IMAGES.accessory;

    items.push({
      product_id: group.product_id,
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
      catalog_warranty_type: group.warranty_type
    });
  }

  // Insert in batches
  const batchSize = 25;
  let inserted = 0;

  for (let i = 0; i < items.length; i += batchSize) {
    const batch = items.slice(i, i + batchSize);

    try {
      await requestBatch('POST', '/rest/v1/catalog_products', batch);
      inserted += batch.length;
      console.log('   Inserted ' + inserted + '/' + items.length + '...');
    } catch (e) {
      console.log('   Batch error: ' + JSON.stringify(e.error));
      // Try one by one
      for (const item of batch) {
        try {
          await request('POST', '/rest/v1/catalog_products', item);
          inserted++;
        } catch (e2) {
          console.log('   Error inserting: ' + item.display_name);
        }
      }
    }
  }

  console.log('\n✅ DONE! Inserted ' + inserted + ' catalog products.\n');

  console.log('📋 Summary:');
  console.log('   - All thumbnail URLs set to category placeholder images');
  console.log('   - All products published');
  console.log('   - Naming: [MODEL] [STORAGE] [WARRANTY_CATEGORY]');
  console.log('   - Categories: BEACUKAI FULLSET, RESMI INDONESIA\n');

  console.log('📝 Sample display names created:');
  const samples = items.slice(0, 15);
  samples.forEach(item => console.log('   • ' + item.display_name));
  if (items.length > 15) {
    console.log('   ... and ' + (items.length - 15) + ' more');
  }
}

main().catch(err => {
  console.error('❌ Error:', err);
  process.exit(1);
});