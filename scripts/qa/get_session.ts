import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.VITE_SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error("Missing credentials in .env");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

async function getSession() {
  const email = process.env.QA_TEST_EMAIL || "test_admin@ivalora.id";
  const password = process.env.QA_TEST_PASSWORD || "password123";

  console.log(`Getting session for ${email}...`);
  
  // Use admin to get user then sign in
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  
  if (error) {
    console.error("Sign in error:", error.message);
    return;
  }

  console.log(JSON.stringify(data.session));
}

getSession();
