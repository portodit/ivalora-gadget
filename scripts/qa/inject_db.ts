import { createClient } from '@supabase/supabase-js';

const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

async function inject() {
  console.log("Mencoba menyuntikkan 1 data stok langsung ke database dengan skema yang benar...");
  
  const { data: prod } = await supabase.from("master_products").select("id").limit(1).single();
  const { data: branch } = await supabase.from("branches").select("id, name").limit(1).single();
  
  const dummyData = {
    product_id: prod?.id,
    branch_id: branch?.id || null,
    stock_status: "available",
    condition_status: "no_minus",
    imei: `359999888877776`,
    selling_price: 15000000,
    cost_price: 14000000,
    supplier: "SYSTEM TEST OK",
    received_at: new Date().toISOString(),
  };

  // Menggunakan insert dan meminta pengembalian data
  const { data, error } = await supabase.from("stock_units").insert(dummyData).select();
  
  if (error) {
    console.error("Gagal menyuntikkan stok:", JSON.stringify(error, null, 2));
  } else {
    console.log("SUKSES SUNTIK STOK! Data yang masuk:", JSON.stringify(data, null, 2));
  }
}

inject();