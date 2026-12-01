import { createClient } from '@supabase/supabase-js';

const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

async function checkIsView() {
  console.log("Memeriksa apakah stock_units adalah View atau Table...");
  
  // Menggunakan REST API untuk querying views / tables jika bisa.
  // Tapi PostgREST biasanya tidak expose information_schema.
  // Alternatif terbaik: Coba insert data sengaja salah tipe (misal branch_id isi 'XYZ')
  // untuk memaksa PostgreSQL melempar error murni yang menunjukkan nama objek asli.
  
  const { error } = await supabase.from('stock_units').insert({ branch_id: 'XYZ' });
  console.log("Error dari server:", error?.message);
}

checkIsView();