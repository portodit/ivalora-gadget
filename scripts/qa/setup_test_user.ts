import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.VITE_SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error("Missing credentials in .env");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false }
});

async function setupTestUser() {
  const email = process.env.QA_TEST_EMAIL || "test_admin@ivalora.id";
  const password = process.env.QA_TEST_PASSWORD || "password123";
  const otp = process.env.QA_TEST_OTP || "123456";

  console.log(`--- Menyiapkan User Test: ${email} ---`);

  // 1. Create or Update user in auth.users
  const { data: { user }, error: authErr } = await supabase.auth.admin.createUser({
    email, password, email_confirm: true,
    user_metadata: { login_otp: otp, login_otp_expires: new Date(Date.now() + 1000 * 60 * 60).toISOString() }
  });

  let userId = user?.id;

  if (authErr && authErr.message.includes("already registered")) {
    console.log("User sudah ada, melakukan update metadata OTP...");
    const { data: { users } } = await supabase.auth.admin.listUsers();
    const existing = users.find(u => u.email === email);
    if (existing) {
      userId = existing.id;
      await supabase.auth.admin.updateUserById(userId, {
        password, // Reset password to be sure
        user_metadata: { login_otp: otp, login_otp_expires: new Date(Date.now() + 1000 * 60 * 60).toISOString() }
      });
    }
  } else if (authErr) {
    console.error("Error creating user:", authErr.message);
    return;
  }

  if (!userId) return;

  // 2. Ensure user_profiles entry exists
  const { error: profErr } = await supabase.from('user_profiles').upsert({
    id: userId, email, full_name: "QA Admin", status: "active"
  } as never);
  if (profErr) console.error("Error upserting profile:", profErr.message);

  // 3. Ensure super_admin role
  const { error: roleErr } = await supabase.from('user_roles').upsert({
    user_id: userId, role: "super_admin"
  } as never);
  if (roleErr) console.error("Error upserting role:", roleErr.message);

  console.log(`User ${email} siap. Password: ${password}, OTP: ${otp}`);
}

setupTestUser();
