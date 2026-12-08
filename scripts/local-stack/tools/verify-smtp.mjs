// Uji logika kuota + failover SMTP tanpa mengirim email sungguhan.
//
// Memakai RPC smtp_claim_profile / smtp_report_result / smtp_reset_usage
// untuk memastikan: slot kuota naik, kuota penuh membuat profil tidak dipakai,
// status 'limited' menahan profil, dan reset pemakaian mengembalikannya.
//
// Pakai: node scripts/local-stack/tools/verify-smtp.mjs
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const env = {};
for (const line of readFileSync(new URL("../../../.env.local", import.meta.url), "utf8").split(/\r?\n/)) {
  const m = line.match(/^([A-Za-z0-9_]+)=(.*)$/);
  if (m) env[m[1]] = m[2];
}
const URL_BASE = env.VITE_SUPABASE_URL;
const ANON = env.VITE_SUPABASE_ANON_KEY;

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok });
  console.log(`${ok ? "OK  " : "FAIL"} ${name}${detail ? " -> " + detail : ""}`);
};

// Service-role key dibutuhkan untuk memanggil RPC kuota (EXECUTE-nya cuma
// untuk service_role). Key-nya diambil dari output `supabase status`.
function serviceRoleKey() {
  const workdir = resolve(fileURLToPath(new URL("../../local-supabase", import.meta.url)));
  const out = execFileSync("supabase", ["status", "--workdir", workdir], {
    encoding: "utf8",
    shell: true,
  });
  const line = out.split(/\r?\n/).reverse().find((l) => l.trim().startsWith("{"));
  return line ? JSON.parse(line).SERVICE_ROLE_KEY : null;
}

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
const token = authJson.access_token;

const admin = (body) =>
  fetch(`${URL_BASE}/functions/v1/smtp-manage`, {
    method: "POST",
    headers: { apikey: ANON, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).then((r) => r.json().catch(() => ({})));

const serviceKey = serviceRoleKey();
if (!serviceKey) {
  console.error("Service-role key tidak ditemukan (jalankan `supabase status`).");
  process.exit(1);
}

const rpc = (name, args = {}) =>
  fetch(`${URL_BASE}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
  }).then(async (r) => ({ status: r.status, json: await r.json().catch(() => null) }));

const listed = await admin({ action: "list" });
if (listed.error) {
  console.error("smtp-manage list gagal:", listed.error);
  process.exit(1);
}
const profiles = listed.profiles || [];
check("smtp-manage list mengembalikan profil", profiles.length > 0, `jumlah=${profiles.length}`);
if (profiles.length === 0) process.exit(1);

const profile = profiles[0];
const originalLimit = profile.daily_limit;

// ── Klaim slot kuota naikkan counter ──────────────────────────────────────
await rpc("smtp_reset_usage", { p_profile_id: profile.id });
const first = await rpc("smtp_claim_profile");
check("smtp_claim_profile mengembalikan profil", first.json?.id === profile.id, `id=${first.json?.id ?? "null"}`);

const afterClaim = await admin({ action: "list" });
const usedAfterClaim = afterClaim.profiles.find((p) => p.id === profile.id)?.used_count;
check("counter pemakaian naik setelah klaim", usedAfterClaim === 1, `used_count=${usedAfterClaim}`);

// ── Kuota penuh → profil tidak boleh diklaim lagi ──────────────────────────
await admin({ action: "update", id: profile.id, daily_limit: 1 });
await rpc("smtp_reset_usage", { p_profile_id: profile.id });
await rpc("smtp_claim_profile");
const second = await rpc("smtp_claim_profile");
check("profil dengan kuota penuh tidak diklaim", second.json === null, `hasil=${JSON.stringify(second.json)}`);

await admin({ action: "update", id: profile.id, daily_limit: originalLimit });

// ── Error kuota dari provider → status limited + cooldown ──────────────────
await rpc("smtp_reset_usage", { p_profile_id: profile.id });
await rpc("smtp_report_result", {
  p_profile_id: profile.id,
  p_success: false,
  p_error: "450-4.7.28 Daily sending limit exceeded",
  p_limit_hit: true,
});
const afterLimit = await admin({ action: "list" });
const limited = afterLimit.profiles.find((p) => p.id === profile.id);
check("status jadi limited saat kuota habis", limited.status === "limited", `status=${limited.status}`);
check("cooldown_until terisi", !!limited.cooldown_until, `cooldown=${limited.cooldown_until}`);
check("used_count = batas kuota", limited.used_count === limited.daily_limit, `${limited.used_count}/${limited.daily_limit}`);

const claimedWhileLimited = await rpc("smtp_claim_profile");
check(
  "profil limited tidak diklaim selama cooldown",
  claimedWhileLimited.json === null || claimedWhileLimited.json.id !== profile.id,
  `id=${claimedWhileLimited.json?.id ?? "null"}`,
);

// ── Reset pemakaian mengembalikan profil ke aktif ───────────────────────────
await rpc("smtp_reset_usage", { p_profile_id: profile.id });
const afterReset = await admin({ action: "list" });
const restored = afterReset.profiles.find((p) => p.id === profile.id);
check("reset pemakaian → status active", restored.status === "active", `status=${restored.status}`);
check("reset pemakaian → counter 0", restored.used_count === 0, `used_count=${restored.used_count}`);

// ── Failover: profil A dibatasi → sistem harus pilih profil B ───────────────
const spare = await admin({
  action: "create",
  label: "Spare (tes failover)",
  email: "spare-failover@example.test",
  app_password: "dummy-app-password",
  daily_limit: 500,
  priority: 2,
});
if (spare.error) {
  check("buat profil cadangan untuk tes failover", false, spare.error);
} else {
  const spareId = spare.profile.id;
  await rpc("smtp_reset_usage", { p_profile_id: profile.id });
  await rpc("smtp_report_result", {
    p_profile_id: profile.id,
    p_success: false,
    p_error: "450-4.7.28 Daily sending limit exceeded",
    p_limit_hit: true,
  });
  const failover = await rpc("smtp_claim_profile");
  check(
    "failover: profil dibatasi dilewati, profil lain dipakai",
    failover.json?.id === spareId,
    `dipakai=${failover.json?.id ?? "null"} (spare=${spareId})`,
  );
  await admin({ action: "delete", id: spareId });
}

// ── Tinggalkan DB dalam kondisi semula ────────────────────────────────────
await rpc("smtp_reset_usage", { p_profile_id: profile.id });
await admin({ action: "update", id: profile.id, daily_limit: originalLimit });

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} cek berhasil`);
process.exit(failed.length ? 1 : 0);
