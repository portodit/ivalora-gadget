// Smoke test stack Supabase lokal: login, RLS, query data, edge function.
// Pakai: node scripts/local-stack/tools/verify-local.mjs
import { readFileSync } from "node:fs";

const env = {};
for (const line of readFileSync(new URL("../../../.env.local", import.meta.url), "utf8").split(/\r?\n/)) {
  const m = line.match(/^([A-Za-z0-9_]+)=(.*)$/);
  if (m) env[m[1]] = m[2];
}
const URL_BASE = env.VITE_SUPABASE_URL;
const ANON = env.VITE_SUPABASE_ANON_KEY;

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "OK  " : "FAIL"} ${name}${detail ? " -> " + detail : ""}`);
};

const login = await fetch(`${URL_BASE}/auth/v1/token?grant_type=password`, {
  method: "POST",
  headers: { apikey: ANON, "Content-Type": "application/json" },
  body: JSON.stringify({ email: "bliaditdev@gmail.com", password: "admin123" }),
});
const authJson = await login.json().catch(() => ({}));
check("login admin (password)", login.ok && !!authJson.access_token, login.status + (authJson.msg ? " " + authJson.msg : ""));
const token = authJson.access_token;

const authed = (path, extra = {}) =>
  fetch(`${URL_BASE}/rest/v1/${path}`, {
    headers: { apikey: ANON, Authorization: `Bearer ${token}`, ...extra },
  });

if (token) {
  const branches = await authed("branches?select=id,name,code");
  const bJson = await branches.json().catch(() => []);
  check("REST branches (RLS authenticated)", branches.ok && Array.isArray(bJson) && bJson.length > 0, `status=${branches.status} rows=${Array.isArray(bJson) ? bJson.length : "n/a"}`);

  const roles = await authed("user_roles?select=role");
  const rJson = await roles.json().catch(() => []);
  check("REST user_roles (punya role)", roles.ok && rJson.some?.((r) => r.role === "super_admin"), `status=${roles.status} ${JSON.stringify(rJson).slice(0, 80)}`);

  const profiles = await authed("user_profiles?select=id,email,status");
  const pJson = await profiles.json().catch(() => []);
  check("REST user_profiles", profiles.ok && pJson.length > 0, `status=${profiles.status} rows=${pJson.length}`);

  const products = await authed("master_products?select=id&limit=50");
  const pj = await products.json().catch(() => []);
  check("REST master_products", products.ok && Array.isArray(pj), `status=${products.status} rows=${pj.length}`);

  const anon = await fetch(`${URL_BASE}/rest/v1/master_products?select=id&limit=1`, {
    headers: { apikey: ANON },
  });
  check("REST anonymous (tanpa token) tidak error 500", anon.status < 500, `status=${anon.status}`);

  const fn = await fetch(`${URL_BASE}/functions/v1/get-recaptcha-sitekey`, {
    method: "POST",
    headers: { apikey: ANON, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: "{}",
  });
  const fnText = await fn.text().catch(() => "");
  check("edge function get-recaptcha-sitekey", fn.status < 500, `status=${fn.status} body=${fnText.slice(0, 100)}`);
} else {
  check("token ada", false, "tidak bisa lanjut");
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} cek berhasil`);
process.exit(failed.length ? 1 : 0);
