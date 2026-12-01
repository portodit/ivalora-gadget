import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://mreqldvlkkedcgyxcaon.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1yZXFsZHZsa2tlZGNneXhjYW9uIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ3MTA5MTAsImV4cCI6MjA5MDI4NjkxMH0.7H-r1F_cjnrkta3wcp-NkAIjple3ylTGc6IKzZHiKfw';

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

async function findNoCatalogProducts() {
  console.log('=== FINDING ALL PRODUCTS WITHOUT CATALOG ===\n');

  const WAR_MAP = {
    resmi_bc: 'RESMI BEACUKAI',
    ibox: 'RESMI INDONESIA',
    digimap: 'RESMI INDONESIA',
    resmi: 'RESMI INDONESIA',
    inter: 'INTER',
    whitelist: 'WHITELIST'
  };

  const getWG = (wt) => wt ? (WAR_MAP[wt] || wt) : 'RESMI INDONESIA';

  // Get ALL iPhone master products
  console.log('1. Fetching ALL iPhone master_products...');
  const { data: masters, error } = await supabase
    .from('master_products')
    .select('id, series, warranty_type, storage_gb, color, is_active')
    .eq('category', 'iphone')
    .is('deleted_at', null);

  console.log(`   Total iPhone master_products: ${masters?.length || 0}`);
  if (error) {
    console.error('Error:', error);
    return;
  }

  // Get ALL catalog products
  console.log('\n2. Fetching ALL catalog_products...');
  const { data: catalogs } = await supabase
    .from('catalog_products')
    .select('catalog_series, catalog_warranty_type');

  console.log(`   Total catalog_products: ${catalogs?.length || 0}`);

  // Build catKeys
  const catKeys = new Set();
  catalogs.forEach(c => {
    catKeys.add(`${c.catalog_series}|||${getWG(c.catalog_warranty_type)}`);
  });

  console.log(`\n3. Unique catalog combinations: ${catKeys.size}`);

  // Find products WITHOUT catalog
  console.log('\n4. Products WITHOUT catalog:\n');

  const noCatalog = [];
  masters.forEach(m => {
    const key = `${m.series}|||${getWG(m.warranty_type)}`;
    if (!catKeys.has(key)) {
      noCatalog.push({
        id: m.id,
        series: m.series,
        warranty_type: m.warranty_type,
        storage_gb: m.storage_gb,
        color: m.color,
        key
      });
    }
  });

  console.log(`   Total products WITHOUT catalog: ${noCatalog.length}\n`);

  if (noCatalog.length > 0) {
    console.log('=== DETAILS ===\n');

    // Group by series
    const bySeries = {};
    noCatalog.forEach(p => {
      if (!bySeries[p.series]) bySeries[p.series] = [];
      bySeries[p.series].push(p);
    });

    for (const [series, products] of Object.entries(bySeries)) {
      console.log(`📱 ${series}`);
      products.forEach(p => {
        console.log(`   - warranty_type: "${p.warranty_type}" → "${getWG(p.warranty_type)}"`);
        console.log(`     storage: ${p.storage_gb}GB, color: ${p.color || 'N/A'}`);
        console.log(`     key checked: "${p.key}"`);
        console.log(`     in catKeys? ${catKeys.has(p.key) ? 'YES ✅' : 'NO ❌'}`);

        // Check if series exists in catalog at all
        const sameSeriesInCatalog = catalogs.filter(c => c.catalog_series === p.series);
        if (sameSeriesInCatalog.length > 0) {
          console.log(`     ⚠️ Series EXISTS in catalog, warranty types:`);
          sameSeriesInCatalog.forEach(c => {
            console.log(`       - "${c.catalog_warranty_type}" → key: "${c.catalog_series}|||${getWG(c.catalog_warranty_type)}"`);
          });
        }
        console.log('');
      });
    }

    // Summary
    console.log('\n=== SUMMARY ===');
    console.log(`\nProducts without catalog but series exists in catalog (wrong warranty type):`);
    let wrongWarranty = 0;
    let completelyMissing = 0;

    for (const [series, products] of Object.entries(bySeries)) {
      const sameSeriesInCatalog = catalogs.filter(c => c.catalog_series === series);
      if (sameSeriesInCatalog.length > 0) {
        wrongWarranty += products.length;
        console.log(`   ${series}: ${products.length} products with wrong warranty`);
      } else {
        completelyMissing += products.length;
        console.log(`   ${series}: ${products.length} products - series completely missing from catalog`);
      }
    }

    console.log(`\nTotal: ${wrongWarranty} with wrong warranty, ${completelyMissing} completely missing`);
  }

  // Now let's show what SHOULD be in catalog
  console.log('\n\n5. What warranty types exist in master but NOT in catalog for each series:');
  const masterSeries = [...new Set(masters.map(m => m.series))];
  console.log(`   Total unique series in master: ${masterSeries.length}`);

  masterSeries.forEach(series => {
    const masterWarranties = new Set(masters.filter(m => m.series === series).map(m => getWG(m.warranty_type)));
    const catalogWarranties = new Set(catalogs.filter(c => c.catalog_series === series).map(c => getWG(c.catalog_warranty_type)));

    const missing = [...masterWarranties].filter(w => !catalogWarranties.has(w));
    if (missing.length > 0) {
      console.log(`\n   ${series}:`);
      console.log(`     Master has: ${[...masterWarranties].join(', ')}`);
      console.log(`     Catalog has: ${[...catalogWarranties].join(', ')}`);
      console.log(`     ❌ Missing in catalog: ${missing.join(', ')}`);
    }
  });
}

findNoCatalogProducts().catch(console.error);