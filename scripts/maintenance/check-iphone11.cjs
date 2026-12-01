const https = require('https');
const token = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!token) {
  console.error('SUPABASE_SERVICE_ROLE_KEY belum di-set.');
  process.exit(1);
}

function fetch(path) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'mreqldvlkkedcgyxcaon.supabase.co',
      path: path,
      method: 'GET',
      headers: { 'apikey': token, 'Authorization': 'Bearer ' + token }
    };
    const req = https.request(options, res => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => resolve(JSON.parse(d)));
    });
    req.on('error', reject);
    req.end();
  });
}

function insert(data) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'mreqldvlkkedcgyxcaon.supabase.co',
      path: '/rest/v1/catalog_products',
      method: 'POST',
      headers: {
        'apikey': token,
        'Authorization': 'Bearer ' + token,
        'Content-Type': 'application/json',
        'Prefer': 'return=representation'
      }
    };
    const req = https.request(options, res => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(d) });
        } catch (e) {
          resolve({ status: res.statusCode, data: d });
        }
      });
    });
    req.on('error', reject);
    req.write(JSON.stringify(data));
    req.end();
  });
}

async function main() {
  // Check master products for iPhone 11 Basic
  const masterRes = await fetch('/rest/v1/master_products?select=id,series,warranty_type,storage_gb,color&series=eq.iPhone%2011%20Basic&is_active=eq.true&order=warranty_type');

  console.log('iPhone 11 Basic master products:', masterRes.length);

  // Group by warranty type
  const byWT = {};
  masterRes.forEach(m => {
    const wt = m.warranty_type || 'NULL';
    if (!byWT[wt]) byWT[wt] = [];
    byWT[wt].push(m);
  });

  console.log('\nBy warranty_type:');
  Object.keys(byWT).sort().forEach(wt => {
    const products = byWT[wt];
    const storages = [...new Set(products.map(p => p.storage_gb))].filter(Boolean).sort((a,b)=>a-b);
    const colors = [...new Set(products.map(p => p.color))].filter(Boolean);
    console.log('\n' + wt + ':');
    console.log('  Storage: ' + storages.join('/') + 'GB');
    console.log('  Colors: ' + colors.join(', '));
  });

  // Check existing catalog
  const catalogRes = await fetch('/rest/v1/catalog_products?select=catalog_series,catalog_warranty_type&catalog_series=eq.iPhone%2011%20Basic');
  console.log('\nExisting catalog:', catalogRes.length);
  catalogRes.forEach(c => console.log('  - ' + c.catalog_warranty_type));

  // Find missing and insert
  const existingWT = new Set(catalogRes.map(c => c.catalog_warranty_type));
  const toInsert = [];

  Object.keys(byWT).forEach(wt => {
    if (!existingWT.has(wt)) {
      const products = byWT[wt];
      const storages = [...new Set(products.map(p => p.storage_gb))].filter(Boolean).sort((a,b)=>a-b);
      const storageText = storages.join('/');
      const displayName = 'iPhone 11 Basic ' + storageText + 'GB ' + wt + ' FULLSET';
      toInsert.push({
        product_id: products[0].id,
        display_name: displayName,
        slug: displayName.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-'),
        catalog_status: 'published',
        publish_to_pos: true,
        publish_to_web: true,
        publish_to_marketplace: true,
        price_strategy: 'min_price',
        thumbnail_url: 'https://placehold.co/400x300/e5e7eb/6b7280?text=iPhone',
        gallery_urls: [],
        catalog_series: 'iPhone 11 Basic',
        catalog_warranty_type: wt
      });
      console.log('\nWill insert: ' + displayName);
    }
  });

  if (toInsert.length > 0) {
    console.log('\nInserting...');
    for (const item of toInsert) {
      const result = await insert(item);
      console.log('  Result:', result.status, item.display_name);
    }
  } else {
    console.log('\nNo missing entries');
  }
}

main().catch(console.error);