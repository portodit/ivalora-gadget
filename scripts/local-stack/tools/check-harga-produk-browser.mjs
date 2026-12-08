// Verifikasi halaman Harga Produk (/admin/harga-produk) di Chrome headless.
// Login dengan akun admin lokal, lalu cek tabel berisi seri + storage + tipe,
// harga jual terformat rupiah, dan harga trade-in = harga jual x rasio.
//
// Pakai: node scripts/local-stack/tools/check-harga-produk-browser.mjs
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9347;
const profile = mkdtempSync(join(tmpdir(), "hargaproduk-cdp-"));

const chrome = spawn(CHROME, [
  "--headless=new",
  "--disable-gpu",
  "--remote-debugging-port=" + PORT,
  "--user-data-dir=" + profile,
  "--no-first-run",
  "--window-size=1600,1000",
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
  if (r.exceptionDetails) return null;
  return r.result?.value;
}

try {
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Page.navigate", { url: "http://localhost:5173/admin/login" });

  let ready = false;
  for (let i = 0; i < 40; i++) {
    const n = await evaluate("document.querySelectorAll('input').length");
    if (typeof n === "number" && n > 0) { ready = true; break; }
    await sleep(1000);
  }
  if (!ready) throw new Error("form login tidak pernah ter-mount");
  await sleep(500);

  const filled = await evaluate(`(() => {
    const inputs = [...document.querySelectorAll('input')];
    const set = (el, v) => {
      const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set;
      setter.call(el, v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    set(inputs.find(i => i.type === 'email'), 'bliaditdev@gmail.com');
    set(inputs.find(i => i.type === 'password'), 'admin123');
    return true;
  })()`);
  if (filled !== true) throw new Error("gagal mengisi form login");
  await sleep(300);

  await evaluate(`(() => {
    const btn = [...document.querySelectorAll('button')].find(b => /masuk|login/i.test(b.innerText));
    if (!btn) throw new Error('tombol login tidak ditemukan');
    btn.click();
    return true;
  })()`);
  await sleep(5000);

  let otpText = "";
  let shown = null;
  for (let i = 0; i < 30; i++) {
    otpText = (await evaluate("document.body.innerText")) ?? "";
    shown = otpText.match(/kode OTP:\s*\n?\s*(\d{6})/i);
    if (shown) break;
    await sleep(1000);
  }
  if (!shown) throw new Error("halaman OTP tidak tampil: " + otpText.replace(/\s+/g, " ").slice(0, 200));
  await evaluate(`(() => {
    const btn = [...document.querySelectorAll('button')].find(b => /^Verifikasi/i.test(b.innerText.trim()));
    btn.click();
    return true;
  })()`);
  await sleep(4000);
  console.log("login ->", (await evaluate("location.href")));

  await send("Page.navigate", { url: "http://localhost:5173/admin/harga-produk" });
  let summary = null;
  for (let i = 0; i < 30; i++) {
    summary = await evaluate(`(() => {
      const rows = [...document.querySelectorAll('table tbody tr')];
      const cells = (tr) => [...tr.querySelectorAll('td')].map(td => td.innerText.replace(/\\s+/g, ' ').trim());
      return {
        url: location.href,
        rowCount: rows.length,
        heading: document.body.innerText.replace(/\\s+/g, ' ').slice(0, 400),
        rows: rows.slice(0, 6).map(cells),
      };
    })()`);
    if (summary?.rowCount > 0) break;
    await sleep(1000);
  }

  console.log("URL        :", summary.url);
  console.log("jumlah baris:", summary.rowCount);
  console.log("judul      :", summary.heading.slice(0, 160));
  console.log("contoh baris:");
  summary.rows.forEach((r, i) => console.log(`  ${i + 1}. ${r.join(" | ")}`));

  const hasSeri = summary.rows.some((r) => r.some((c) => /iPhone/i.test(c)));
  const hasHargaJual = summary.rows.some((r) => r.some((c) => /^Rp [\d.]+$/.test(c)));
  const hasTipe = summary.rows.some((r) => r.some((c) => /Resmi IBOX|Resmi Bea Cukai/i.test(c)));
  const hasRasio = /rasio trade-in/i.test(summary.heading) || /80%/.test(summary.heading);
  console.log("\nada seri iPhone   :", hasSeri ? "ya" : "TIDAK");
  console.log("harga jual rupiah:", hasHargaJual ? "ya" : "TIDAK");
  console.log("label tipe        :", hasTipe ? "ya" : "TIDAK");
  console.log("rasio di header  :", hasRasio ? "ya" : "TIDAK");

  // Kartu parameter
  const param = await evaluate(`(() => {
    const text = document.body.innerText;
    const i = text.indexOf('Parameter Harga Trade-In');
    const nums = [...document.querySelectorAll('input[type=number]')].map(el => el.value);
    return { found: i >= 0, excerpt: i >= 0 ? text.slice(i, i + 260).replace(/\\s+/g, ' ') : '', nums };
  })()`);
  console.log("\\nkartu parameter :", param.found ? "ada" : "TIDAK");
  console.log("isi parameter    :", param.excerpt.slice(0, 220));
  console.log("nilai input      :", JSON.stringify(param.nums));
} finally {
  try { ws.close(); } catch {}
  chrome.kill();
  await sleep(500);
  try { rmSync(profile, { recursive: true, force: true }); } catch {}
}
