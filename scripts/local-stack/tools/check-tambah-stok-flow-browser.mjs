// Verifikasi alur "Tambah Stok Produk" yang baru (/admin/stok-produk/tambah):
//   1. escolha jumlah unit dulu (1 unit / massal)
//   2. kalau massal -> tanya "semua sama jenis" atau "beda per unit"
//   3. baru muncul pencarian jenis produk & seri produk
//
// Pakai: node scripts/local-stack/tools/check-tambah-stok-flow-browser.mjs
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** Kredensial admin lokal dibaca dari README stack lokal (tidak di-hardcode). */
function readLocalCredentials() {
  const readme = readFileSync(
    join(process.cwd(), "scripts", "local-stack", "README.md"),
    "utf8",
  );
  const m = readme.match(/`([^`]+@[^`]+)`\s*\/\s*`([^`]+)`/);
  if (!m) throw new Error("kredensial admin lokal tidak ditemukan di README");
  return { email: m[1], password: m[2] };
}

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9351;
const profile = mkdtempSync(join(tmpdir(), "tambahstok-cdp-"));

const chrome = spawn(CHROME, [
  "--headless=new",
  "--disable-gpu",
  "--remote-debugging-port=" + PORT,
  "--user-data-dir=" + profile,
  "--no-first-run",
  "--window-size=1600,1100",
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
  if (msg.method === "Runtime.exceptionThrown") {
    console.log("   [console error]", JSON.stringify(msg.params.exceptionDetails?.exception?.description ?? msg.params.exceptionDetails?.text));
  }
  if (msg.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(msg.params.type)) {
    console.log("   [console " + msg.params.type + "]", msg.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 300));
  }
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
    throw new Error(
      r.exceptionDetails.text + " " + JSON.stringify(r.exceptionDetails.exception?.description ?? ""),
    );
  }
  return r.result.value;
}

/** Helper yang di-inject ke halaman. */
const HELPERS = `
  window.__t = {
    set(el, v) {
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement;
      const setter = Object.getOwnPropertyDescriptor(proto.prototype, 'value').set;
      setter.call(el, v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    },
    byText(sel, re) {
      return [...document.querySelectorAll(sel)].find((e) => re.test((e.innerText || e.value || '').trim()));
    },
    body: () => document.body.innerText.replace(/\\s+/g, ' '),
  };
`;

const results = [];
function check(label, ok, extra = "") {
  results.push({ label, ok });
  console.log(`${ok ? "OK  " : "GAGAL"} ${label}${extra ? " — " + extra : ""}`);
}

async function clickText(sel, re) {
  const done = await evaluate(`(() => {
    const el = window.__t.byText(${JSON.stringify(sel)}, ${re.toString()});
    if (!el) return false;
    el.click();
    return true;
  })()`);
  if (!done) throw new Error(`tidak bisa klik ${sel} / ${re}`);
  await sleep(700);
}

try {
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Page.navigate", { url: "http://localhost:5173/admin/login" });
  await sleep(4000);
  await evaluate(HELPERS);

  // ── Login ────────────────────────────────────────────────────────
  const creds = readLocalCredentials();
  await evaluate(`(() => {
    const inputs = [...document.querySelectorAll('input')];
    window.__t.set(inputs.find(i => i.type === 'email'), ${JSON.stringify(creds.email)});
    window.__t.set(inputs.find(i => i.type === 'password'), ${JSON.stringify(creds.password)});
    return true;
  })()`);
  await sleep(300);
  await clickText("button", /masuk|login/i);
  await sleep(5000);

  const otpText = await evaluate("window.__t.body()");
  const shown = otpText.match(/kode OTP:\s*(\d{6})/i);
  if (!shown) throw new Error("halaman OTP tidak tampil: " + otpText.slice(0, 600));
  await evaluate(`(() => {
    const el = window.__t.byText('div', /^\d{6}$/);
    return !!el;
  })()`);
  await clickText("button", /^Verifikasi/i);
  await sleep(4000);
  console.log("login ->", await evaluate("location.href"));

  // ── Buka halaman Tambah Stok ─────────────────────────────────────
  await send("Page.navigate", { url: "http://localhost:5173/admin/stok-produk/tambah" });
  await sleep(6000);
  await evaluate(HELPERS);

  const state = () =>
    evaluate(`(() => ({
      url: location.href,
      body: window.__t.body(),
      inputs: [...document.querySelectorAll('input')].map(i => ({
        ph: i.placeholder, type: i.type, val: i.value,
      })),
      textareas: [...document.querySelectorAll('textarea')].map(t => t.placeholder),
      buttons: [...document.querySelectorAll('button')].map(b => b.innerText.trim()).filter(Boolean),
    }))()`);

  // Tahap 0: belum pilih jumlah unit
  let s = await state();
  console.log("   url:", s.url);
  console.log("   body:", s.body.slice(0, 400));
  console.log("   buttons:", JSON.stringify(s.buttons));
  check("Tahap awal: card 'Jumlah Unit' muncul", /Jumlah Unit/.test(s.body));
  check("Tahap awal: card 'Produk (SKU)' BELUM muncul", !/Produk \(SKU\)/.test(s.body));
  check(
    "Tahap awal: kolom kanan minta tentukan jumlah unit dulu",
    /Pilih jumlah unit dulu|Tentukan jumlah unit dulu/.test(s.body),
  );

  // Tahap 1: pilih Massal
  await clickText("button", /^Massal \(>1 unit\)/);
  s = await state();
  check("Setelah pilih Massal: card 'Jenis Produk Unit' muncul", /Jenis Produk Unit/.test(s.body));
  check("Setelah pilih Massal: belum ada 'Produk (SKU)'", !/Produk \(SKU\)/.test(s.body));
  check(
    "Setelah pilih Massal: pertanyaan 'sama atau beda' tampil",
    /Semua Sama/.test(s.body) && /Beda per Unit/.test(s.body),
  );
  check(
    "Setelah pilih Massal: kolom kanan minta tentukan jenis produk unit dulu",
    /Tentukan dulu jenis produk unit/.test(s.body),
  );
  check(
    "Card 'Jumlah Unit' otomatis menutup setelah dipilih",
    !/Hanya satu unit/.test(s.body),
    /Massal \(>1 unit\)/.test(s.body) ? "ringkasan di header" : "ringkasan tidak tampil",
  );

  // Tahap 2: pilih Beda per Unit
  await clickText("button", /^Beda per Unit/);
  s = await state();
  check("Mode 'Beda per Unit': input jumlah unit tampil", /Berapa unit yang ditambahkan/i.test(s.body));
  check("Mode 'Beda per Unit': 'Daftar Unit' tampil", /Daftar Unit/.test(s.body));
  check("Mode 'Beda per Unit': tiap unit punya pilihan 'Jenis Produk'", /Jenis Produk/.test(s.body));
  check("Mode 'Beda per Unit': tidak ada input IMEI massal", !/Input IMEI/.test(s.body));
  check(
    "Card 'Jenis Produk Unit' otomatis menutup setelah dipilih",
    !/Tiap unit pilih jenis & seri sendiri/.test(s.body),
    /Beda per Unit/.test(s.body) ? "ringkasan di header" : "ringkasan tidak tampil",
  );

  // Card yang sudah terjawab bisa dibuka lagi lewat header-nya
  await clickText("button", /^Jumlah Unit/);
  s = await state();
  check("Header 'Jumlah Unit' bisa dibuka lagi", /Hanya satu unit/.test(s.body));

  await clickText("button", /^Jenis Produk Unit/);
  s = await state();
  check(
    "Header 'Jenis Produk Unit' bisa dibuka lagi",
    /Tiap unit pilih jenis & seri sendiri/.test(s.body),
  );

  // Tahap 3: ganti ke Semua Sama -> SKU search muncul
  await clickText("button", /^Semua Sama/);
  s = await state();
  check("Mode 'Semua Sama': card 'Produk (SKU)' muncul", /Produk \(SKU\)/.test(s.body));
  check(
    "Mode 'Semua Sama': ada pencarian seri produk",
    s.inputs.some((i) => /Cari seri produk/i.test(i.ph ?? "")),
  );
  check(
    "Mode 'Semua Sama': kolom kanan minta pilih jenis & seri dulu",
    /Pilih jenis & seri produk dulu/.test(s.body),
  );

  // Tahap 4: pilih jenis produk (kategori) lalu seri
  const catPicked = await evaluate(`(() => {
    const trigger = [...document.querySelectorAll('button')].find(b => /Semua Kategori|Pilih jenis produk/i.test(b.innerText));
    if (!trigger) return false;
    trigger.click();
    return true;
  })()`);
  await sleep(600);
  if (catPicked) {
    await clickText("[role=option], li", /^iPhone$/i);
    await sleep(600);
  }
  s = await state();
  check("Kategori iPhone terpilih", /iPhone/.test(s.body));

  // ketik seri, pilih hasil pertama
  const seried = await evaluate(`(() => {
    const el = [...document.querySelectorAll('input')].find(i => /Cari seri produk/i.test(i.placeholder || ''));
    if (!el) return false;
    window.__t.set(el, 'iPhone');
    el.dispatchEvent(new Event('focus', { bubbles: true }));
    return true;
  })()`);
  if (!seried) throw new Error("input cari seri produk tidak ditemukan");
  await sleep(900);
  const picked = await evaluate(`(() => {
    const btn = [...document.querySelectorAll('button')].find(b => /^iPhone\\s/i.test(b.innerText.trim()));
    if (!btn) return false;
    btn.click();
    return true;
  })()`);
  await sleep(1200);
  s = await state();
  check("Seri produk terpilih -> input IMEI massal muncul", /Input IMEI/.test(s.body), picked ? "" : "seri tidak ketemu");

  // Tahap 5: tempel 4 IMEI = 2 unit
  const pasted = await evaluate(`(() => {
    const ta = [...document.querySelectorAll('textarea')].find(t => /Masukkan IMEI/i.test(t.placeholder || ''));
    if (!ta) return false;
    window.__t.set(ta, '356789012345678\\n356789012345679\\n356789012345680\\n356789012345681');
    return true;
  })()`);
  await sleep(1200);
  s = await state();
  console.log("   textarea value:", JSON.stringify((await evaluate(`document.querySelector('textarea')?.value`)) ?? null));
  console.log("   ada 'Daftar Unit'?", /Daftar Unit/.test(s.body));
  console.log("   cuplikan:", s.body.slice(s.body.indexOf("Input IMEI"), s.body.indexOf("Input IMEI") + 500));
  const unitLabels = (s.body.match(/Unit \d+ · 2 IMEI/gi) || []);
  check("Tempel 4 IMEI -> 2 unit terbentuk", pasted && unitLabels.length === 2, "unit=" + unitLabels.length);
  check("Tempel 4 IMEI -> tombol 'Validasi IMEI' muncul", /Validasi IMEI/.test(s.body));

  // Tahap 6: tombol Lanjut ke QC
  const actionHint = await evaluate(`(() => {
    const bar = [...document.querySelectorAll('p')].map(p => p.innerText).find(t => /Lengkapi:|Data unit lengkap/.test(t));
    return bar || '';
  })()`);
  console.log("   action hint:", actionHint);

  // Tahap 7: mode 1 unit
  await clickText("button", /^1 Unit/);
  s = await state();
  check("Mode '1 Unit': kolom IMEI 1 & 2 muncul", /IMEI 1/.test(s.body) && /IMEI 2/.test(s.body));
  check("Mode '1 Unit': tidak ada textarea IMEI massal", !/Input IMEI/.test(s.body));

  const failed = results.filter((r) => !r.ok);
  console.log(`\n=== ${results.length - failed.length}/${results.length} pemeriksaan lolos ===`);
  if (failed.length) {
    console.log("gagal:");
    failed.forEach((f) => console.log("  -", f.label));
    process.exitCode = 1;
  }
} catch (e) {
  console.error("ERROR:", e.message);
  process.exitCode = 1;
} finally {
  try { ws.close(); } catch {}
  chrome.kill();
  await sleep(500);
  try { rmSync(profile, { recursive: true, force: true }); } catch {}
}
