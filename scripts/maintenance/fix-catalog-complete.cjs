const https = require('https');
const token = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1yZXFsZHZsa2tlZGNneXhjYW9uIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3NDcxMDkxMCwiZXhwIjoyMDkwMjg2OTEwfQ.2J9Xo7Jr8u4gn7UbfAGqyouoip51h2AVf4b6_SN9M_U';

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

function patch(id, data) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'mreqldvlkkedcgyxcaon.supabase.co',
      path: '/rest/v1/catalog_products?id=eq.' + id,
      method: 'PATCH',
      headers: {
        'apikey': token,
        'Authorization': 'Bearer ' + token,
        'Content-Type': 'application/json',
        'Prefer': 'return=minimal'
      }
    };
    const req = https.request(options, res => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => resolve({ status: res.statusCode, id }));
    });
    req.on('error', reject);
    req.write(JSON.stringify(data));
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

const WARRANTY_MAP = {
  resmi_bc: 'RESMI BEACUKAI',
  ibox: 'RESMI INDONESIA',
  digimap: 'RESMI INDONESIA',
  resmi: 'RESMI INDONESIA',
  inter: 'INTER',
  whitelist: 'WHITELIST'
};

function getWarrantyGroup(wt) {
  return WARRANTY_MAP[wt] || wt || 'RESMI INDONESIA';
}

async function main() {
  console.log('📦 Fetching master products...');
  const masterRes = await fetch('/rest/v1/master_products?select=id,series,warranty_type,storage_gb,color&is_active=eq.true&order=series,warranty_type');

  console.log('📋 Fetching catalog...');
  const catalogRes = await fetch('/rest/v1/catalog_products?select=id,display_name,catalog_series,catalog_warranty_type');

  // Build master products map
  const masterMap = {}; // key: series|warranty_group, value: {storages, colors, productIds}
  masterRes.forEach(m => {
    const wt = m.warranty_type || 'unknown';
    const wg = getWarrantyGroup(wt);
    const key = m.series + '|' + wg;

    if (!masterMap[key]) {
      masterMap[key] = { series: m.series, warranty_group: wg, storages: new Set(), colors: new Set(), productIds: [] };
    }
    masterMap[key].storages.add(m.storage_gb);
    masterMap[key].colors.add(m.color);
    masterMap[key].productIds.push(m.id);
  });

  // Build catalog key set
  const catalogKeys = new Set();
  const catalogById = {};
  catalogRes.forEach(c => {
    const key = c.catalog_series + '|' + (c.catalog_warranty_type || '');
    catalogKeys.add(key);
    catalogById[key] = c;
  });

  console.log('\\n🔍 Finding missing entries...');

  const toInsert = [];
  const toUpdate = [];

  Object.keys(masterMap).sort().forEach(key => {
    const m = masterMap[key];

    if (catalogKeys.has(key)) {
      // Already exists, check if display name needs update
      const cat = catalogById[key];
      const storages = [...m.storages].filter(Boolean).sort((a,b)=>a-b);
      const expectedName = m.series + ' ' + storages.join('/') + 'GB ' + m.warranty_group + ' FULLSET';

      if (cat.display_name !== expectedName) {
        toUpdate.push({ id: cat.id, display_name: expectedName, catalog_warranty_type: m.warranty_group });
        console.log('  📝 Update: ' + cat.display_name + ' -> ' + expectedName);
      }
    } else {
      // Missing, need to insert
      const storages = [...m.storages].filter(Boolean).sort((a,b)=>a-b);
      const displayName = m.series + ' ' + storages.join('/') + 'GB ' + m.warranty_group + ' FULLSET';
      toInsert.push({
        product_id: m.productIds[0],
        display_name: displayName,
        slug: displayName.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-').substring(0, 100),
        catalog_status: 'published',
        publish_to_pos: true,
        publish_to_web: true,
        publish_to_marketplace: true,
        price_strategy: 'min_price',
        thumbnail_url: 'https://placehold.co/400x300/e5e7eb/6b7280?text=iPhone',
        gallery_urls: [],
        catalog_series: m.series,
        catalog_warranty_type: m.warranty_group
      });
      console.log('  ➕ Missing: ' + displayName);
    }
  });

  console.log('\n📊 Summary:');
  console.log('   To insert:', toInsert.length);
  console.log('   To update:', toUpdate.length);

  // Execute updates
  if (toUpdate.length > 0) {
    console.log('\n📝 Updating...');
    for (const item of toUpdate) {
      await patch(item.id, { display_name: item.display_name, catalog_warranty_type: item.catalog_warranty_type });
    }
  }

  // Execute inserts
  if (toInsert.length > 0) {
    console.log('\n➕ Inserting...');
    for (const item of toInsert) {
      const result = await insert(item);
      console.log('   ' + item.display_name + ': ' + (result.status === 201 ? 'OK' : result.status));
    }
  }

  console.log('\n✅ Done!');
}

main().catch(console.error);