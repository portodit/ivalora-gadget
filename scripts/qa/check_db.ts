import { createClient } from '@supabase/supabase-js';

const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

async function check() {
  console.log("Memeriksa tabel stock_units di database Supabase...");
  const { data: stock, error: stockErr } = await supabase
    .from('stock_units')
    .select(`*`)
    .order('created_at', { ascending: false })
    .limit(10);
    
  if (stockErr) {
    console.error("Error baca stock:", stockErr.message);
  } else if (stock && stock.length > 0) {
    console.log(`Ditemukan ${stock.length} data stok terbaru:`);
    stock.forEach((item, i) => {
      console.log(`  ${i+1}. Produk ID: ${item.product_id} | Kondisi: ${item.condition} | Harga: ${item.selling_price} | IMEI/Serial: ${item.imei || item.serial_number || 'N/A'}`);
    });
  } else {
    console.log("Tabel stock_units KOSONG atau tidak ada data yang masuk.");
  }
}

check();