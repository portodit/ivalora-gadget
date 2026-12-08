// Uji simpan nilai di halaman Aturan Trade-In: ubah pengurang grade fisik B,
// simpan, cek toast, lalu kembalikan ke nilai awal.
//
// Pakai: node scripts/local-stack/tools/test-tradein-settings-save-browser.mjs
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9352;
const profile = mkdtempSync(join(tmpdir(), "tradeinsave-cdp-"));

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
  if (r.exceptionDetails) return null;
  return r.result?.value;
}

/** Klik tab Radix (butuh pointer event, bukan click() biasa). */
async function clickTab(label) {
  for (let i = 0; i < 30; i++) {
    const res = await evaluate(`(() => {
      const t = [...document.querySelectorAll('[role=tab]')].find(x => (x.innerText || '').indexOf(${JSON.stringify(label)}) >= 0);
      if (!t) return 'no-tab';
      t.focus();
      t.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }));
      t.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, button: 0 }));
      t.click();
      return 'ok';
    })()`);
    if (res === "ok") {
      await sleep(1500);
      return res;
    }
    await sleep(1000);
  }
  return "no-tab";
}

async function login() {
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
    const btn = [...document.querySelectorAll('button')].find(b => /^Verifikasi/i.test(b.innerText.trim()));
    if (btn) btn.click();
    return true;
  })()`);
  for (let i = 0; i < 30; i++) {
    const p = (await evaluate("location.pathname")) ?? "";
    if (p.startsWith("/admin") && p !== "/admin/login") break;
    await sleep(1000);
  }
  console.log("path setelah login:", await evaluate("location.pathname"));
}

try {
  await send("Page.enable");
  await send("Runtime.enable");
  await login();

  await send("Page.navigate", { url: "http://localhost:5173/admin/pengaturan-trade-in" });
  for (let i = 0; i < 30; i++) {
    const ok = await evaluate(`(() => {
      const t = document.body.innerText || '';
      return t.includes('Aturan Trade-In') && document.querySelectorAll('[role=tab]').length > 0;
    })()`);
    if (ok) break;
    await sleep(1000);
  }
  await sleep(1500);

  console.log("clickTab:", await clickTab("Fisik"));
  console.log("tab aktif:", await evaluate(`(() => {
    const a = [...document.querySelectorAll('[role=tab]')].find(t => t.getAttribute('data-state') === 'active');
    return a ? a.innerText.trim() : 'tidak ada';
  })()`));

  const readGrades = () =>
    evaluate(`(() => {
      const rows = [...document.querySelectorAll('table tbody tr')];
      return rows.map(tr => {
        const td = [...tr.querySelectorAll('td')];
        const input = tr.querySelector('input');
        return { label: (td[0]?.innerText || '').trim(), value: input ? input.value : null };
      });
    })()`);

  const before = await readGrades();
  console.log("\nnilai awal:");
  before.forEach((r) => console.log(`  ${r.label} = ${r.value}`));

  const setRes = await evaluate(`(() => {
    const rows = [...document.querySelectorAll('table tbody tr')];
    const row = rows.find(tr => (tr.querySelector('td')?.innerText || '').trim() === 'B');
    const input = row?.querySelector('input');
    if (!input) return 'no-input';
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value').set.call(input, '200001');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const btn = [...document.querySelectorAll('button')].find(b => b.innerText.trim() === 'Simpan');
    if (!btn) return 'no-save';
    btn.click();
    return 'clicked';
  })()`);
  console.log("\nubah + simpan:", setRes);
  await sleep(3000);

  const toast = await evaluate(`(() => {
    const t = document.body.innerText.replace(/\\s+/g, ' ');
    const i = t.indexOf('Grade fisik disimpan');
    return i >= 0 ? t.slice(i, i + 60) : 'toast tidak terlihat';
  })()`);
  console.log("toast:", toast);

  const after = await readGrades();
  console.log("\nnilai setelah simpan:");
  after.forEach((r) => console.log(`  ${r.label} = ${r.value}`));

  // kembalikan ke 200000
  await evaluate(`(() => {
    const rows = [...document.querySelectorAll('table tbody tr')];
    const row = rows.find(tr => (tr.querySelector('td')?.innerText || '').trim() === 'B');
    const input = row?.querySelector('input');
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value').set.call(input, '200000');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    [...document.querySelectorAll('button')].find(b => b.innerText.trim() === 'Simpan').click();
    return true;
  })()`);
  await sleep(3000);
  const restored = await evaluate(`(() => {
    const rows = [...document.querySelectorAll('table tbody tr')];
    const row = rows.find(tr => (tr.querySelector('td')?.innerText || '').trim() === 'B');
    return row?.querySelector('input')?.value ?? null;
  })()`);
  console.log("\nnilai B dikembalikan:", restored);
} finally {
  try { ws.close(); } catch {}
  chrome.kill();
  await sleep(500);
  try { rmSync(profile, { recursive: true, force: true }); } catch {}
}
