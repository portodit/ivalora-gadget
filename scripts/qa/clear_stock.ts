import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.VITE_SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error("Missing Supabase credentials in .env");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

async function clearAll() {
  console.log("--- Menghapus Data Transaksi & Stok (Resetting) ---");

  // Order: transaction_items -> sales_transactions -> stock_units
  
  console.log("Menghapus transaction_items...");
  const { error: err1 } = await supabase.from('transaction_items').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  if (err1) console.error("Error clearing transaction_items:", err1.message);

  console.log("Menghapus sales_transactions...");
  const { error: err2 } = await supabase.from('sales_transactions').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  if (err2) console.error("Error clearing sales_transactions:", err2.message);

  console.log("Menghapus stock_units...");
  const { error: err3 } = await supabase.from('stock_units').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  if (err3) console.error("Error clearing stock_units:", err3.message);
  else console.log("Berhasil mengosongkan tabel stock_units.");
}

clearAll();
