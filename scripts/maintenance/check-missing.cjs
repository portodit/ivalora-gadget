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

async function main() {
  // Get all master products
  const masterRes = await fetch('/rest/v1/master_products?select=id,series,warranty_type,storage_gb&is_active=eq.true&order=series');

  // Get all catalog items
  const catalogRes = await fetch('/rest/v1/catalog_products?select=catalog_series,catalog_warranty_type');

  // Build catalog key set
  const catalogKeys = new Set();
  catalogRes.forEach(c => {
    const wg = c.catalog_warranty_type || '';
    catalogKeys.add(c.catalog_series + '|' + wg);
  });

  // Group master products
  const masterBySeries = {};
  masterRes.forEach(m => {
    const wt = m.warranty_type || 'unknown';
    const wg = wt === 'resmi_bc' ? 'RESMI BEACUKAI' :
                ['ibox', 'digimap', 'resmi'].includes(wt) ? 'RESMI INDONESIA' :
                wt === 'inter' ? 'INTER' :
                wt === 'whitelist' ? 'WHITELIST' : wt;

    if (!masterBySeries[m.series]) masterBySeries[m.series] = {};
    if (!masterBySeries[m.series][wg]) masterBySeries[m.series][wg] = { count: 0, storages: new Set() };
    masterBySeries[m.series][wg].count++;
    if (m.storage_gb) masterBySeries[m.series][wg].storages.add(m.storage_gb);
  });

  // Find missing
  const missing = [];
  Object.keys(masterBySeries).sort().forEach(series => {
    Object.keys(masterBySeries[series]).sort().forEach(wg => {
      const key = series + '|' + wg;
      if (!catalogKeys.has(key)) {
        const data = masterBySeries[series][wg];
        missing.push({
          series,
          warrantyGroup: wg,
          count: data.count,
          storages: [...data.storages].sort((a,b)=>a-b).join('/')
        });
      }
    });
  });

  console.log('=== MASTER PRODUCTS YANG BELUM ADA DI KATALOG ===\n');
  if (missing.length === 0) {
    console.log('✓ Semua master products sudah ada di katalog!');
  } else {
    console.log('Total missing:', missing.length, 'entries\n');

    // Group by series
    const bySeries = {};
    missing.forEach(m => {
      if (!bySeries[m.series]) bySeries[m.series] = [];
      bySeries[m.series].push(m);
    });

    Object.keys(bySeries).sort().forEach(series => {
      console.log('\n📱 ' + series);
      bySeries[series].forEach(m => {
        console.log('   └─ ' + m.warrantyGroup + ' | ' + m.count + ' products | storage: ' + m.storages + 'GB');
      });
    });
  }
}

main().catch(console.error);