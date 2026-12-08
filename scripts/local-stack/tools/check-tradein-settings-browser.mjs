// Verifikasi halaman Aturan Trade-In (/admin/pengaturan-trade-in) dan CTA di
// /admin/trade-in (dulam /admin/tukar-tukar).
//
// Pakai: node scripts/local-stack/tools/check-tradein-settings-browser.mjs
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9351;
const profile = mkdtempSync(join(tmpdir(), "tradeinset-cdp-"));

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
    [...document.querySelectorAll('button')].find(b => /^Verifikasi/i.test(b.innerText.trim())).click();
    return true;
  })()`);
  await sleep(4000);
  console.log("login ->", await evaluate("location.href"));
}

try {
  await send("Page.enable");
  await send("Runtime.enable");
  await login();

  // ── URL lama harus redirect ke /admin/trade-in ──
  await send("Page.navigate", { url: "http://localhost:5173/admin/tukar-tukar" });
  await sleep(3000);
  console.log("\nredirect /admin/tukar-tukar ->", await evaluate("location.pathname"));

  const cta = await evaluate(`(() => {
    const btn = [...document.querySelectorAll('button')].find(b => /aturan trade-in/i.test(b.innerText));
    return btn ? btn.innerText.trim() : null;
  })()`);
  console.log("CTA di halaman trade-in :", cta ?? "TIDAK");

  // ── Halaman Aturan Trade-In ──
  await send("Page.navigate", { url: "http://localhost:5173/admin/pengaturan-trade-in" });
  await sleep(4000);

  const tabs = await evaluate(`(() => [...document.querySelectorAll('[role=tab]')].map(t => t.innerText.trim()))()`);
  console.log("teks halaman   :", ((await evaluate("document.body.innerText")) ?? "").replace(/\s+/g, " ").slice(0, 600));
  console.log("tab yang ada            :", JSON.stringify(tabs));

  const paramCard = await evaluate(`(() => {
    const text = document.body.innerText.replace(/\\s+/g, ' ');
    const i = text.indexOf('Parameter Harga Trade-In');
    return { found: i >= 0, excerpt: i >= 0 ? text.slice(i, i + 200) : '' };
  })()`);
  console.log("kartu parameter         :", paramCard.found ? "ada" : "TIDAK");

  // tab Fisik & Kelengkapan
  await evaluate(`(() => {
    const t = [...document.querySelectorAll('[role=tab]')].find(x => /Fisik/i.test(x.innerText));
    t.focus();
    t.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }));
    t.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, button: 0 }));
    t.click();
    return true;
  })()`);
  await sleep(1500);
  const fisik = await evaluate(`(() => {
    const rows = [...document.querySelectorAll('table tbody tr')];
    const cells = tr => [...tr.querySelectorAll('td')].map(td => td.innerText.replace(/\\s+/g, ' ').trim());
    return rows.map(cells);
  })()`);
  console.log("\ntab Fisik & Kelengkapan:");
  fisik.forEach((r, i) => console.log(`  ${i + 1}. ${r.join(" | ")}`));

  // tab Battery per BH
  await evaluate(`(() => {
    const t = [...document.querySelectorAll('[role=tab]')].find(x => /Battery/i.test(x.innerText));
    t.focus();
    t.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }));
    t.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, button: 0 }));
    t.click();
    return true;
  })()`);
  await sleep(1500);
  const battery = await evaluate(`(() => {
    const rows = [...document.querySelectorAll('table tbody tr')];
    return rows.map(tr => [...tr.querySelectorAll('td')].map(td => td.innerText.replace(/\\s+/g, ' ').trim()));
  })()`);
  console.log("\ntab Battery per BH:");
  battery.forEach((r, i) => console.log(`  ${i + 1}. ${r.join(" | ")}`));

  // tab Pengurang per Seri
  await evaluate(`(() => {
    const t = [...document.querySelectorAll('[role=tab]')].find(x => /Pengurang/i.test(x.innerText));
    t.focus();
    t.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }));
    t.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, button: 0 }));
    t.click();
    return true;
  })()`);
  await sleep(1500);
  const pengurang = await evaluate(`(() => {
    const rows = [...document.querySelectorAll('table tbody tr')];
    const seri = document.querySelector('[role=combobox]')?.innerText.trim();
    return { seri, rows: rows.map(tr => [...tr.querySelectorAll('td')].map(td => td.innerText.replace(/\\s+/g, ' ').trim())) };
  })()`);
  console.log("\ntab Pengurang per Seri (seri:", pengurang.seri, ")");
  pengurang.rows.forEach((r, i) => console.log(`  ${i + 1}. ${r.join(" | ")}`));
} finally {
  try { ws.close(); } catch {}
  chrome.kill();
  await sleep(500);
  try { rmSync(profile, { recursive: true, force: true }); } catch {}
}
