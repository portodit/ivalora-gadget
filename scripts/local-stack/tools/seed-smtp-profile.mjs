// Seed satu profil SMTP ke DB lokal.
//
// App password dibaca dari env var supaya tidak pernah masuk ke repo:
//   SMTP_PROFILE_EMAIL=akun@gmail.com
//   SMTP_PROFILE_PASSWORD=app-password
//   SMTP_PROFILE_LABEL="Gmail Utama"        (opsional)
//   SMTP_PROFILE_LIMIT=500                  (opsional, batas kirim per jendela)
//   SMTP_PROFILE_WINDOW=1440                (opsional, durasi jendela dalam menit)
//   SMTP_PROFILE_PRIORITY=1                 (opsional, makin kecil makin dulu dipakai)
//
// Pakai: node scripts/local-stack/tools/seed-smtp-profile.mjs
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const env = {};
for (const line of readFileSync(new URL("../../../.env.local", import.meta.url), "utf8").split(/\r?\n/)) {
  const m = line.match(/^([A-Za-z0-9_]+)=(.*)$/);
  if (m) env[m[1]] = m[2];
}
const URL_BASE = env.VITE_SUPABASE_URL;
const ANON = env.VITE_SUPABASE_ANON_KEY;

const email = (process.env.SMTP_PROFILE_EMAIL || "").trim();
const appPassword = (process.env.SMTP_PROFILE_PASSWORD || "").trim();
if (!email || !appPassword) {
  console.error("SMTP_PROFILE_EMAIL dan SMTP_PROFILE_PASSWORD wajib diisi.");
  process.exit(1);
}

const label = (process.env.SMTP_PROFILE_LABEL || email).trim();
const dailyLimit = Number(process.env.SMTP_PROFILE_LIMIT || 500);
const windowMinutes = Number(process.env.SMTP_PROFILE_WINDOW || 1440);
const priority = Number(process.env.SMTP_PROFILE_PRIORITY || 1);

const login = await fetch(`${URL_BASE}/auth/v1/token?grant_type=password`, {
  method: "POST",
  headers: { apikey: ANON, "Content-Type": "application/json" },
  body: JSON.stringify({ email: "bliaditdev@gmail.com", password: "admin123" }),
});
const authJson = await login.json().catch(() => ({}));
if (!authJson.access_token) {
  console.error("Login admin gagal:", authJson.msg || login.status);
  process.exit(1);
}

const call = async (body) => {
  const res = await fetch(`${URL_BASE}/functions/v1/smtp-manage`, {
    method: "POST",
    headers: {
      apikey: ANON,
      Authorization: `Bearer ${authJson.access_token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  return { status: res.status, json: await res.json().catch(() => ({})) };
};

const { json: listed } = await call({ action: "list" });
const existing = (listed.profiles || []).find((p) => p.email === email);

const payload = {
  label,
  email,
  app_password: appPassword,
  host: "smtp.gmail.com",
  port: 465,
  use_tls: true,
  daily_limit: dailyLimit,
  window_minutes: windowMinutes,
  priority,
};

const result = existing
  ? await call({ action: "update", id: existing.id, ...payload })
  : await call({ action: "create", ...payload });

if (result.status >= 400 || result.json.error) {
  console.error("Gagal menyimpan profil:", result.json.error || result.status);
  process.exit(1);
}

console.log(`Profil SMTP tersimpan: ${label} <${email}>`);
console.log(`  batas kirim : ${dailyLimit} per ${windowMinutes} menit`);
console.log(`  prioritas    : ${priority}`);
