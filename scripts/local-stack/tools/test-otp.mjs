// Uji alur OTP login lokal tanpa SMTP: panggil send-login-otp, ambil kode dari
// auth.users.user_metadata (stack lokal tidak punya server email), lalu
// verifikasi kodenya dengan verify-login-otp. Nilai kode tidak dicetak.
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const env = {};
for (const line of readFileSync(new URL("../../../.env.local", import.meta.url), "utf8").split(/\r?\n/)) {
  const m = line.match(/^([A-Za-z0-9_]+)=(.*)$/);
  if (m) env[m[1]] = m[2];
}
const BASE = env.VITE_SUPABASE_URL;
const ANON = env.VITE_SUPABASE_ANON_KEY;

const email = "bliaditdev@gmail.com";

function dbContainer() {
  const names = execFileSync("docker", ["ps", "--format", "{{.Names}}"], { encoding: "utf8" })
    .split(/\r?\n/)
    .filter((n) => n.startsWith("supabase_db_"));
  if (!names.length) throw new Error("container DB Supabase tidak ditemukan (stack lokal belum jalan?)");
  return names[0];
}

function readOtpFromDb(userId) {
  const sql = `select coalesce(raw_user_meta_data->>'login_otp','') from auth.users where id='${userId}'`;
  const out = execFileSync("docker", ["exec", dbContainer(), "psql", "-U", "postgres", "-d", "postgres", "-t", "-A", "-c", sql], {
    encoding: "utf8",
  });
  return out.trim();
}

const login = await fetch(`${BASE}/auth/v1/token?grant_type=password`, {
  method: "POST",
  headers: { apikey: ANON, "Content-Type": "application/json" },
  body: JSON.stringify({ email, password: "admin123" }),
});
const { access_token } = await login.json();
if (!access_token) throw new Error("login gagal");

const me = await (await fetch(`${BASE}/auth/v1/user`, {
  headers: { apikey: ANON, Authorization: `Bearer ${access_token}` },
})).json();
const userId = me.id;

const send = await fetch(`${BASE}/functions/v1/send-login-otp`, {
  method: "POST",
  headers: { apikey: ANON, Authorization: `Bearer ${access_token}`, "Content-Type": "application/json" },
  body: JSON.stringify({ user_id: userId, email }),
});
console.log(`send-login-otp -> ${send.status} ${(await send.text()).slice(0, 120)}`);

const otp = readOtpFromDb(userId);
if (!/^\d{6}$/.test(otp)) throw new Error("OTP tidak tersimpan di user metadata");

const verify = await fetch(`${BASE}/functions/v1/verify-login-otp`, {
  method: "POST",
  headers: { apikey: ANON, "Content-Type": "application/json" },
  body: JSON.stringify({ user_id: userId, code: otp }),
});
const verifyBody = (await verify.text()).slice(0, 120);
console.log(`verify-login-otp -> ${verify.status} ${verifyBody}`);

if (verify.status !== 200) throw new Error("verifikasi OTP gagal");

const after = readOtpFromDb(userId);
console.log(`OTP dibersihkan setelah verifikasi: ${after === "" ? "ya" : "belum"}`);
console.log("OTP tidak dicetak (nilai disembunyikan).");
