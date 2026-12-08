// Cek halaman /admin/pengaturan di browser sungguhan (Chrome headless via CDP).
// Login → buka Pengaturan → pastikan segmen SMTP MAIL tampil beserta daftar
// profil, bar kuota, dan hitung mundur kuota.
//
// Pakai: node scripts/local-stack/tools/check-smtp-settings-browser.mjs
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9334;
const profile = mkdtempSync(join(tmpdir(), "smtp-cdp-"));
const shotDir = fileURLToPath(new URL("../logs/", import.meta.url));

const chrome = spawn(CHROME, [
  "--headless=new",
  "--disable-gpu",
  "--remote-debugging-port=" + PORT,
  "--user-data-dir=" + profile,
  "--no-first-run",
  "--window-size=1440,1100",
  "about:blank",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function wsUrl() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const tabs = await res.json();
      const page = tabs.find((t) => t.type === "page");
      if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch { /* belum siap */ }
    await sleep(500);
  }
  throw new Error("Chrome CDP tidak siap");
}

const url = await wsUrl();
const ws = new WebSocket(url);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

let id = 0;
const pending = new Map();
ws.onmessage = (e) => {
  const msg = JSON.parse(e.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
  }
};
function send(method, params = {}) {
  const msgId = ++id;
  return new Promise((resolve, reject) => {
    pending.set(msgId, { resolve, reject });
    ws.send(JSON.stringify({ id: msgId, method, params }));
  });
}
async function evaluate(expression) {
  const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) {
    throw new Error(r.exceptionDetails.text + " " + JSON.stringify(r.exceptionDetails.exception?.description ?? ""));
  }
  return r.result.value;
}

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok });
  console.log(`${ok ? "OK  " : "FAIL"} ${name}${detail ? " -> " + detail : ""}`);
};

try {
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Page.navigate", { url: "http://localhost:5173/admin/login" });
  await sleep(4000);

  // Login
  await evaluate(`(() => {
    const inputs = [...document.querySelectorAll('input')];
    const set = (el, v) => {
      const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set;
      setter.call(el, v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    set(inputs.find(i => i.type === 'email'), 'bliaditdev@gmail.com');
    set(inputs.find(i => i.type === 'password'), 'admin123');
    const btn = [...document.querySelectorAll('button')].find(b => /masuk|login/i.test(b.innerText));
    btn.click();
    return true;
  })()`);
  await sleep(5000);

  // Selesaikan OTP (kode tampil di mode dev). Tunggu sampai halaman OTP benar-benar render.
  let shown = null;
  let otpText = "";
  for (let i = 0; i < 30; i++) {
    otpText = await evaluate("document.body.innerText");
    shown = otpText.match(/kode OTP:\s*\n?\s*(\d{6})/i);
    if (shown) break;
    await sleep(1000);
  }
  if (!shown) {
    check("halaman OTP tampil", false, otpText.replace(/\s+/g, " ").slice(0, 160));
    throw new Error("kode OTP tidak tampil, tidak bisa lanjut");
  }
  await evaluate(`(() => {
    const btn = [...document.querySelectorAll('button')].find(b => /^Verifikasi/i.test(b.innerText.trim()));
    btn.click();
    return true;
  })()`);
  await sleep(4000);

  // Buka Pengaturan
  await send("Page.navigate", { url: "http://localhost:5173/admin/pengaturan" });
  await sleep(5000);

  const page = await evaluate(`({
    url: location.href,
    text: document.body.innerText.replace(/\\s+/g, ' '),
  })`);

  check("halaman pengaturan terbuka", page.url.includes("/admin/pengaturan"), page.url);
  check("baris SMTP Mail ada di Pengaturan Aplikasi", /SMTP Mail/i.test(page.text));
  check(
    "baris SMTP Mail ada di dalam kartu Pengaturan Aplikasi",
    /Pengaturan Aplikasi[\s\S]*SMTP Mail/i.test(page.text),
  );

  // Klik baris SMTP Mail → panel terbuka inline di kartu Pengaturan Aplikasi
  const clicked = await evaluate(`(() => {
    const btn = [...document.querySelectorAll('button')].find(b => /SMTP Mail/i.test(b.innerText));
    if (!btn) return false;
    btn.click();
    return true;
  })()`);
  check("baris SMTP Mail bisa diklik", clicked === true);
  await sleep(3500);

  const panel = await evaluate(`(() => {
    const card = [...document.querySelectorAll('div')].find(d =>
      /Pengaturan Aplikasi/.test(d.innerText || '') && /SMTP Mail/.test(d.innerText || ''));
    const inCard = !!card && /Kuota terpakai|profil siap pakai|Belum ada akun email pengirim/.test(card.innerText);
    return {
      text: document.body.innerText.replace(/\\s+/g, ' '),
      inCard,
      hasDrawer: !!document.querySelector('[role="dialog"]'),
    };
  })()`);

  check("panel SMTP terbuka inline di kartu Pengaturan Aplikasi", panel.inCard === true);
  check("tidak ada drawer lagi", panel.hasDrawer === false);
  check("penjelasan failover tampil", /berpindah|otomatis/i.test(panel.text));
  check("profil SMTP terdaftar tampil", /Gmail Utama/i.test(panel.text), "");
  check("bar kuota tampil", /Kuota terpakai/i.test(panel.text));
  check("hitung mundur kuota tampil", /Kuota terisi lagi dalam|Tersedia lagi dalam/i.test(panel.text));

  // Switch "Dipakai untuk kirim email" harus dalam keadaan menyala untuk profil aktif
  const uiState = await evaluate(`(() => {
    const label = [...document.querySelectorAll('label')].find(l => /Dipakai untuk kirim email/i.test(l.innerText));
    const sw = label?.querySelector('button[role="switch"]');
    const bar = [...document.querySelectorAll('div[role="progressbar"], [data-state]')]
      .find(e => /Kuota terpakai/i.test(e.closest('div')?.parentElement?.innerText ?? ''));
    return {
      switchState: sw?.getAttribute('data-state') ?? null,
      switchLabel: label?.innerText?.replace(/\\s+/g, ' ').trim() ?? null,
      barWidth: bar?.getAttribute('data-state') ?? null,
    };
  })()`);
  check("switch aktif = checked", uiState.switchState === "checked", `data-state=${uiState.switchState}`);
  check("label switch sesuai", /Dipakai untuk kirim email/i.test(uiState.switchLabel ?? ""), uiState.switchLabel ?? "-");

  const summary = panel.text.match(/Profil Aktif\s*(\S+)/i)?.[1];
  console.log("  ringkasan profil aktif:", summary ?? "tidak terbaca");

  // Screenshot untuk diperiksa manual
  const shot = await send("Page.captureScreenshot", { format: "png" });
  const shotPath = join(shotDir, "smtp-settings.png");
  writeFileSync(shotPath, Buffer.from(shot.data, "base64"));
  console.log("  screenshot:", shotPath);

  // Gulir ke profil SMTP untuk memeriksa bar kuota & hitung mundur
  await evaluate(`(() => {
    const el = [...document.querySelectorAll('p')].find(p => /Gmail Utama/i.test(p.innerText));
    el?.scrollIntoView({ block: 'center' });
    return true;
  })()`);
  await sleep(1200);
  const shot2 = await send("Page.captureScreenshot", { format: "png" });
  const shot2Path = join(shotDir, "smtp-settings-profil.png");
  writeFileSync(shot2Path, Buffer.from(shot2.data, "base64"));
  console.log("  screenshot profil:", shot2Path);
} finally {
  try { ws.close(); } catch {}
  chrome.kill();
  await sleep(500);
  try { rmSync(profile, { recursive: true, force: true }); } catch {}
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} cek berhasil`);
process.exit(failed.length ? 1 : 0);
