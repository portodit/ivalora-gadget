const https = require('https');
const fs = require('fs');

const token = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1yZXFsZHZsa2tlZGNneXhjYW9uIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3NDcxMDkxMCwiZXhwIjoyMDkwMjg2OTEwfQ.2J9Xo7Jr8u4gn7UbfAGqyouoip51h2AVf4b6_SN9M_U';

function getThumbnail(displayName) {
  const name = displayName.toLowerCase();
  if (name.includes('iphone')) return 'https://placehold.co/400x300/e5e7eb/6b7280?text=iPhone';
  if (name.includes('ipad')) return 'https://placehold.co/400x300/e5e7eb/6b7280?text=iPad';
  if (name.includes('macbook')) return 'https://placehold.co/400x300/e5e7eb/6b7280?text=MacBook';
  if (name.includes('apple watch')) return 'https://placehold.co/400x300/e5e7eb/6b7280?text=Apple+Watch';
  if (name.includes('airpod')) return 'https://placehold.co/400x300/e5e7eb/6b7280?text=AirPods';
  if (name.includes('charger') || name.includes('cable') || name.includes('adaptor') || name.includes('case')) return 'https://placehold.co/400x300/e5e7eb/6b7280?text=Accessory';
  return 'https://placehold.co/400x300/e5e7eb/6b7280?text=Product';
}

function request(method, path, body) {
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
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => resolve({ status: res.statusCode, data: d }));
    });
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

async function main() {
  // Fetch all catalogs
  const res = await new Promise((resolve, reject) => {
    const options = {
      hostname: 'mreqldvlkkedcgyxcaon.supabase.co',
      path: '/rest/v1/catalog_products?select=id,display_name&order=display_name',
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

  console.log('Updating', res.length, 'catalog thumbnails...');

  for (const item of res) {
    const thumb = getThumbnail(item.display_name);
    const result = await request('PATCH', '/rest/v1/catalog_products?id=eq.' + item.id, {
      thumbnail_url: thumb
    });
    if (result.status >= 400) {
      console.log('Error:', item.display_name, result.status);
    }
  }

  console.log('Done! All thumbnails updated to gray style with category icons.');
}

main().catch(console.error);