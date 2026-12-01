import { createClient } from '@supabase/supabase-js';
const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

async function checkAcc() {
  const { data, error } = await supabase.from('accessory_stock_ledger').select('*').limit(1);
  if (error) {
    console.error("Ledger error:", error.message);
  } else {
    console.log("Ledger exists! Data:", data);
  }
}

checkAcc();