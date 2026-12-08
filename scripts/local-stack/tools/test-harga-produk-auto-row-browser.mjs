// Uji: item Master Produk iPhone baru langsung muncul di halaman Harga Produk.
// Pakai: node scripts/local-stack/tools/test-harga-produk-auto-row-browser.mjs
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9350;
const profile = mkdtempSync(join(tmpdir(), "hargaproduk-auto-"));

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
    } catch {}
    await sleep(500);
  }
  throw new Error("Chrome CDP tidak siap");
}

const ws = new WebSocket(await wsUrl());
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

let id = 0;
const pending = new Map();
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    const p = pending.get(m.id);
    pending.delete(m.id);
    m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result);
  }
};
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const msgId = ++id;
    pending.set(msgId, { resolve, reject });
    ws.send(JSON.stringify({ id: msgId, method, params }));
  });
async function evaluate(expression) {
  const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) return { error: r.exceptionDetails.text };
  return r.result?.value;
}

const SERI = "iPhone 99 Uji Harga";

try {
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Page.navigate", { url: "http://localhost:5173/admin/login" });

  for (let i = 0; i < 40; i++) {
    const n = await evaluate("document.querySelectorAll('input').length");
    if (typeof n === "number" && n > 0) break;
    await sleep(1000);
  }
  await sleep(500);
  await evaluate(`(() => {
    const inputs = [...document.querySelectorAll('input')];
    const set = (el, v) => {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    set(inputs.find(i => i.type === 'email'), 'bliaditdev@gmail.com');
    set(inputs.find(i => i.type === 'password'), 'admin123');
    [...document.querySelectorAll('button')].find(b => /masuk|login/i.test(b.innerText)).click();
    return true;
  })()`);
  await sleep(5000);
  for (let i = 0; i < 30; i++) {
    const t = (await evaluate("document.body.innerText")) ?? "";
    if (/kode OTP/i.test(t)) break;
    await sleep(1000);
  }
  await evaluate(`(() => {
    [...document.querySelectorAll('button')].find(b => /^Verifikasi/i.test(b.innerText.trim())).click();
    return true;
  })()`);
  await sleep(4000);

  // ── Tambah master produk iPhone baru ──
  await send("Page.navigate", { url: "http://localhost:5173/admin/master-produk" });
  for (let i = 0; i < 30; i++) {
    const n = await evaluate("[...document.querySelectorAll('button')].filter(b => /tambah produk/i.test(b.innerText)).length");
    if (typeof n === "number" && n > 0) break;
    await sleep(1000);
  }
  await evaluate(`(() => {
    [...document.querySelectorAll('button')].find(b => /tambah produk/i.test(b.innerText)).click();
    return true;
  })()`);
  await sleep(1500);

  const filled = await evaluate(`(() => {
    const d = document.querySelector('[role=dialog]');
    if (!d) return 'no-dialog';
    const inputs = [...d.querySelectorAll('input')];
    const set = (el, v) => {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const seri = inputs.find(i => i.placeholder && /iPhone 15 Pro Max/i.test(i.placeholder));
    if (!seri) return 'no-seri-input';
    set(seri, ${JSON.stringify(SERI)});
    // storage: pilih 256 GB lewat trigger combobox bila ada
    const storageInput = inputs.find(i => i.placeholder && /128 GB/i.test(i.placeholder));
    if (storageInput) set(storageInput, '256 GB');
    return inputs.map(i => i.placeholder || i.type).join(',');
  })()`);
  console.log("form input     :", filled);
  await sleep(1200);

  const submitted = await evaluate(`(() => {
    const d = document.querySelector('[role=dialog]');
    const btn = [...d.querySelectorAll('button')].find(b => /^tambah produk$/i.test(b.innerText.trim()));
    if (!btn) return 'no-submit';
    btn.click();
    return 'clicked';
  })()`);
  console.log("submit         :", submitted);
  await sleep(3500);

  const toastText = await evaluate("document.body.innerText.slice(0, 300).replace(/\\s+/g,' ')");
  console.log("setelah submit :", toastText.slice(0, 160));

  // ── Cek di halaman Harga Produk ──
  await send("Page.navigate", { url: "http://localhost:5173/admin/harga-produk" });
  for (let i = 0; i < 30; i++) {
    const n = await evaluate("document.querySelectorAll('button[title=\"Edit harga\"]').length");
    if (typeof n === "number" && n > 0) break;
    await sleep(1000);
  }
  await sleep(1000);

  const search = await evaluate(`(() => {
    const input = [...document.querySelectorAll('input')].find(i => i.placeholder === 'Cari seri...');
    if (!input) return 'no-search';
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value').set.call(input, ${JSON.stringify("iPhone 99")});
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return 'ok';
  })()`);
  console.log("pencarian      :", search);
  await sleep(2500);

  const rows = await evaluate(`(() => {
    const rs = [...document.querySelectorAll('table tbody tr')];
    return rs.map(tr => [...tr.querySelectorAll('td')].map(td => td.innerText.replace(/\\s+/g, ' ').trim()));
  })()`);
  console.log("baris di Harga Produk:");
  rows.forEach((r, i) => console.log(`  ${i + 1}. ${r.join(" | ")}`));
  const muncul = JSON.stringify(rows).includes("iPhone 99");
  console.log("\\nbaris produk baru muncul di Harga Produk:", muncul ? "ya" : "TIDAK");
} finally {
  try { ws.close(); } catch {}
  chrome.kill();
  await sleep(500);
  try { rmSync(profile, { recursive: true, force: true }); } catch {}
}
