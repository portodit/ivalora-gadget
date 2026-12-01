const https = require('https');
const token = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1yZXFsZHZsa2tlZGNneXhjYW9uIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ3MTA5MTAsImV4cCI6MjA5MDI4NjkxMH0.7H-r1F_cjnrkta3wcp-NkAIjple3ylTGc6IKzZHiKfw';

function makeRequest(method, path, body = null) {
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
        console.log('Response status:', res.statusCode, 'path:', path);
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve({ status: res.statusCode, data: data });
        } else {
          console.log('Error response:', data.substring(0, 500));
          reject({ status: res.statusCode, error: data });
        }
      });
    });
    req.on('error', e => {
      console.log('Request error:', e.message);
      reject(e);
    });
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

const WARRANTY_LABELS = {
  'resmi_bc': 'BEACUKAI',
  'ibox': 'RESMI INDONESIA',
  'inter': 'INTER',
  'whitelist': 'WHITELIST',
  'digimap': 'DIGIMAP',
  'resmi': 'RESMI INDONESIA',
  'null': 'RESMI INDONESIA'
};

function cleanSeriesName(series) {
  let name = series.replace(/^Iphone\s*/i, 'iPhone ').replace(/^iPhone\s+/i, 'iPhone ');

  const match = name.match(/^iPhone\s*(\d+)(?:\s*(Pro Max|Pro|Plus|Mini|Max))?/i);
  if (match) {
    let prefix = 'IP ' + match[1];
    if (match[2]) {
      const variant = match[2].toLowerCase().replace(' ', '');
      if (variant === 'pro') prefix += ' PRO';
      else if (variant === 'promax') prefix += ' PRO MAX';
      else if (variant === 'plus') prefix += ' PLUS';
      else if (variant === 'mini') prefix += ' MINI';
      else if (variant === 'max') prefix += ' MAX';
    }
    return prefix;
  }

  if (name.includes('iPad')) return name.toUpperCase();
  if (name.includes('MacBook') || name.includes('Macbook') || name.includes('MACBOK')) return name.toUpperCase().replace('MACBOK', 'MACBOOK');
  if (name.includes('Apple Watch')) return name.toUpperCase();
  if (name.includes('AirPods')) return name.toUpperCase();
  if (name.includes('MagSafe') || name.includes('Cable') || name.includes('Charger') || name.includes('Adaptor') || name.includes('Case')) return name.toUpperCase();

  return name.toUpperCase();
}

async function main() {
  console.log('Fetching data...\n');

  // Get all master products
  const masterRes = await new Promise((resolve, reject) => {
    const options = {
      hostname: 'mreqldvlkkedcgyxcaon.supabase.co',
      path: '/rest/v1/master_products?select=id,series,warranty_type,category,storage_gb,color,is_active,deleted_at&limit=500',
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

  const allMasters = masterRes.filter(p => p.is_active && !p.deleted_at);
  console.log('Total active master products:', allMasters.length);

  // Get existing catalog
  const catalogRes = await new Promise((resolve, reject) => {
    const options = {
      hostname: 'mreqldvlkkedcgyxcaon.supabase.co',
      path: '/rest/v1/catalog_products?select=id,product_id,catalog_series,catalog_warranty_type,display_name&limit=500',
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

  console.log('Existing catalog items:', catalogRes.length);

  const existingBySeriesWarranty = new Map();
  catalogRes.forEach(c => {
    const key = c.catalog_series + '|' + (c.catalog_warranty_type || 'null');
    existingBySeriesWarranty.set(key, c);
  });

  const groups = {};
  allMasters.forEach(p => {
    const key = p.series + '|' + (p.warranty_type || 'null');
    if (!groups[key]) {
      groups[key] = {
        series: p.series,
        warranty_type: p.warranty_type || 'null',
        category: p.category,
        product_ids: [],
        storages: new Set(),
        colors: new Set()
      };
    }
    groups[key].product_ids.push(p.id);
    if (p.storage_gb) groups[key].storages.add(p.storage_gb);
    if (p.color) groups[key].colors.add(p.color);
  });

  console.log('Unique series+warranty groups:', Object.keys(groups).length);

  const toInsert = [];
  const toUpdate = [];

  for (const [key, group] of Object.entries(groups)) {
    const warrantyLabel = WARRANTY_LABELS[group.warranty_type] || 'RESMI INDONESIA';
    const seriesClean = cleanSeriesName(group.series);

    const storageArr = [...group.storages].sort((a, b) => a - b);
    const storageStr = storageArr.length > 0
      ? storageArr.map(s => s + 'GB').join('/')
      : '';

    let displayName;
    if (seriesClean.startsWith('IP')) {
      displayName = seriesClean + ' ' + storageStr + ' ' + warrantyLabel;
    } else {
      displayName = seriesClean + (storageStr ? ' ' + storageStr : '') + ' ' + warrantyLabel;
    }
    displayName = displayName.replace(/\s+/g, ' ').trim();

    const slug = displayName.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');

    const existing = existingBySeriesWarranty.get(key);
    if (existing) {
      toUpdate.push({ id: existing.id, display_name: displayName, thumbnail_url: null });
    } else {
      toInsert.push({
        product_id: group.product_ids[0],
        catalog_series: group.series,
        catalog_warranty_type: group.warranty_type === 'null' ? null : group.warranty_type,
        display_name: displayName,
        short_description: null,
        full_description: null,
        thumbnail_url: null,
        gallery_urls: [],
        catalog_status: 'published',
        publish_to_pos: true,
        publish_to_web: true,
        publish_to_marketplace: true,
        price_strategy: 'min_price',
        override_display_price: null,
        highlight_product: false,
        show_condition_breakdown: false,
        promo_label: null,
        slug: slug
      });
    }
  }

  console.log('\n=== SUMMARY ===');
  console.log('To INSERT:', toInsert.length);
  console.log('To UPDATE:', toUpdate.length);

  // Test insert with one item first
  if (toInsert.length > 0) {
    console.log('\nTesting insert with first item...');
    const testItem = toInsert[0];
    console.log('Test item:', JSON.stringify(testItem, null, 2));

    try {
      const result = await makeRequest('POST', '/rest/v1/catalog_products', testItem);
      console.log('Test insert success!');
    } catch (e) {
      console.log('Test insert failed:', e.error || e.message);
    }
  }
}

main().catch(console.error);