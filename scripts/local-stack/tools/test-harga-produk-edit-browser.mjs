// Uji alur edit harga: buka editor, isi harga trade-in manual, simpan, cek DB.
// Pakai: node scripts/local-stack/tools/test-harga-produk-edit-browser.mjs
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9348;
const profile = mkdtempSync(join(tmpdir(), "hargaproduk-edit-"));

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

const ws = new WebSocket(await wsUrl());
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
  if (r.exceptionDetails) return { error: r.exceptionDetails.text };
  return r.result?.value;
}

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
      const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set;
      setter.call(el, v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    set(inputs.find(i => i.type === 'email'), 'bliaditdev@gmail.com');
    set(inputs.find(i => i.type === 'password'), 'admin123');
    [...document.querySelectorAll('button')].find(b => /masuk|login/i.test(b.innerText)).click();
    return true;
  })()`);
  await sleep(5000);

  for (let i = 0; i < 30; i++) {
    const txt = (await evaluate("document.body.innerText")) ?? "";
    if (/kode OTP:\s*\n?\s*(\d{6})/i.test(txt)) break;
    await sleep(1000);
  }
  await evaluate(`(() => {
    [...document.querySelectorAll('button')].find(b => /^Verifikasi/i.test(b.innerText.trim())).click();
    return true;
  })()`);
  await sleep(4000);

  await send("Page.navigate", { url: "http://localhost:5173/admin/harga-produk" });
  for (let i = 0; i < 30; i++) {
    const n = await evaluate("document.querySelectorAll('button[title=\"Edit harga\"]').length");
    if (typeof n === "number" && n > 0) break;
    await sleep(1000);
  }

  // Klik tombol edit di baris pertama
  const opened = await evaluate(`(() => {
    const btn = document.querySelector('table tbody tr button[title="Edit harga"]');
    if (!btn) return false;
    btn.click();
    return true;
  })()`);
  console.log("editor dibuka   :", opened);
  await sleep(1200);

  const sheet = await evaluate(`(() => {
    const d = document.querySelector('[role=dialog]');
    if (!d) return null;
    return {
      text: d.innerText.replace(/\\s+/g, ' ').slice(0, 300),
      inputs: [...d.querySelectorAll('input')].map(i => ({ type: i.type, value: i.value })),
    };
  })()`);
  console.log("isi sheet       :", JSON.stringify(sheet));

  // Centang override manual
  await evaluate(`(() => {
    const d = document.querySelector('[role=dialog]');
    const cb = d.querySelector('#override');
    cb.click();
    return true;
  })()`);
  await sleep(1000);

  const saved = await evaluate(`(() => {
    const d = document.querySelector('[role=dialog]');
    if (!d) return 'no-dialog';
    const target = [...d.querySelectorAll('input')].find(i => i.placeholder === 'Nominal rupiah');
    if (!target) return 'no-override-input';
    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(target), 'value').set;
    setter.call(target, '12345678');
    target.dispatchEvent(new Event('input', { bubbles: true }));
    const btn = [...d.querySelectorAll('button')].find(b => /simpan/i.test(b.innerText));
    btn.click();
    return 'clicked';
  })()`);
  console.log("aksi simpan     :", saved);
  await sleep(2500);

  const after = await evaluate(`(() => {
    const rows = [...document.querySelectorAll('table tbody tr')].slice(0, 2);
    return rows.map(tr => [...tr.querySelectorAll('td')].map(td => td.innerText.replace(/\\s+/g, ' ').trim()));
  })()`);
  console.log("baris setelah   :", JSON.stringify(after));
} finally {
  try { ws.close(); } catch {}
  chrome.kill();
  await sleep(500);
  try { rmSync(profile, { recursive: true, force: true }); } catch {}
}
