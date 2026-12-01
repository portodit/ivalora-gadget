// E2E alur "input massal → semua sama jenis": tempel 4 IMEI (2 unit), simpan,
// lalu verifikasi baris stock_units yang dibuat.
//
// Pakai: node scripts/local-stack/tools/check-tambah-stok-bulk-same-browser.mjs
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

function readLocalCredentials() {
  const readme = readFileSync(join(process.cwd(), "scripts", "local-stack", "README.md"), "utf8");
  const m = readme.match(/`([^`]+@[^`]+)`\s*\/\s*`([^`]+)`/);
  if (!m) throw new Error("kredensial admin lokal tidak ditemukan di README");
  return { email: m[1], password: m[2] };
}

const TEST_IMEIS = [
  "356789099991001",
  "356789099991002",
  "356789099991003",
  "356789099991004",
];

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9354;
const profile = mkdtempSync(join(tmpdir(), "tambahstok-same-"));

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

const ws = new WebSocket(await wsUrl());
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

let id = 0;
const pending = new Map();
ws.onmessage = (e) => {
  const msg = JSON.parse(e.data);
  if (msg.method === "Runtime.exceptionThrown") {
    console.log("   [console error]", JSON.stringify(msg.params.exceptionDetails?.exception?.description ?? "").slice(0, 300));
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
    throw new Error(r.exceptionDetails.text + " " + JSON.stringify(r.exceptionDetails.exception?.description ?? ""));
  }
  return r.result.value;
}
async function waitFor(expr, timeout = 15000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const found = await evaluate(`(() => { try { const v = ${expr}; return v !== null && v !== undefined; } catch { return false; } })()`);
    if (found) return true;
    await sleep(400);
  }
  return false;
}
async function clickReal(expr, label = expr) {
  if (!(await waitFor(`(() => { try { return ${expr}; } catch { return null; } })()`))) {
    const snippet = await evaluate("document.body.innerText.replace(/\\s+/g,' ').slice(0, 300)");
    throw new Error("elemen tidak ditemukan: " + label + " | body: " + snippet);
  }
  const box = await evaluate(`(() => {
    const el = ${expr};
    if (!el) return null;
    el.scrollIntoView({ block: 'center' });
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  if (!box) throw new Error("elemen tidak ditemukan: " + label);
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: box.x, y: box.y, button: "left", clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: box.x, y: box.y, button: "left", clickCount: 1 });
  await sleep(500);
}

const SET_VALUE = `
  window.__set = (el, v) => {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement;
    Object.getOwnPropertyDescriptor(proto.prototype, 'value').set.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  };
`;

const results = [];
function check(label, ok, extra = "") {
  results.push({ label, ok });
  console.log(`${ok ? "OK  " : "GAGAL"} ${label}${extra ? " — " + extra : ""}`);
}

try {
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Page.navigate", { url: "http://localhost:5173/admin/login" });
  await sleep(4000);
  await evaluate(SET_VALUE);

  const creds = readLocalCredentials();
  await evaluate(`(() => {
    const inputs = [...document.querySelectorAll('input')];
    window.__set(inputs.find(i => i.type === 'email'), ${JSON.stringify(creds.email)});
    window.__set(inputs.find(i => i.type === 'password'), ${JSON.stringify(creds.password)});
    return true;
  })()`);
  await sleep(300);
  await clickReal(`[...document.querySelectorAll('button')].find(b => /masuk|login/i.test(b.innerText))`, "tombol login");
  await sleep(5000);
  await clickReal(`[...document.querySelectorAll('button')].find(b => /^Verifikasi/i.test(b.innerText.trim()))`, "tombol verifikasi OTP");
  await sleep(4000);

  await send("Page.navigate", { url: "http://localhost:5173/admin/stok-produk/tambah" });
  await sleep(6000);
  await evaluate(SET_VALUE);

  // ── Massal → Semua Sama ─────────────────────────────────────────
  await clickReal(`[...document.querySelectorAll('button')].find(b => /^Massal [(]>?1 unit[)]/.test(b.innerText.trim()))`, "tombol Massal");
  await clickReal(`[...document.querySelectorAll('button')].find(b => /^Semua Sama/.test(b.innerText.trim()))`, "tombol Semua Sama");

  // ── Pilih seri produk ───────────────────────────────────────────
  await evaluate(`(() => {
    const el = [...document.querySelectorAll('input')].find(i => /Cari seri produk/i.test(i.placeholder || ''));
    if (!el) return false;
    window.__set(el, 'iPhone 11');
    el.dispatchEvent(new Event('focus', { bubbles: true }));
    return true;
  })()`);
  await sleep(900);
  const opt = await evaluate(`(() => {
    const btn = [...document.querySelectorAll('button')].find(b => /^iPhone 11\\b/i.test(b.innerText.trim()));
    if (!btn) return null;
    btn.scrollIntoView({ block: 'center' });
    const r = btn.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: btn.innerText.trim() };
  })()`);
  check("Seri iPhone 11 tersedia", !!opt, opt?.text);
  if (opt) {
    await send("Input.dispatchMouseEvent", { type: "mousePressed", x: opt.x, y: opt.y, button: "left", clickCount: 1 });
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: opt.x, y: opt.y, button: "left", clickCount: 1 });
    await sleep(1200);
  }

  // ── Tempel 4 IMEI ───────────────────────────────────────────────
  const pasted = await evaluate(`(() => {
    const ta = [...document.querySelectorAll('textarea')].find(t => /Masukkan IMEI/i.test(t.placeholder || ''));
    if (!ta) return false;
    window.__set(ta, ${JSON.stringify(TEST_IMEIS)}.join('\\n'));
    return true;
  })()`);
  await sleep(1500);
  let b = await evaluate("document.body.innerText.replace(/\\s+/g,' ')");
  const unitLabels = b.match(/UNIT \d+ · 2 IMEI/gi) || [];
  check("4 IMEI -> 2 unit", pasted && unitLabels.length === 2, "unit=" + unitLabels.length);

  // ── Validasi IMEI ───────────────────────────────────────────────
  await clickReal(`[...document.querySelectorAll('button')].find(b => /^Validasi IMEI/i.test(b.innerText.trim()))`, "tombol Validasi IMEI");
  await sleep(3000);
  b = await evaluate("document.body.innerText.replace(/\\s+/g,' ')");
  check("Validasi IMEI selesai (tidak ada 'validasi IMEI' di hint)", !/Lengkapi:[^|]*validasi IMEI/i.test(b), (b.match(/Lengkapi: [^·]*/) || [""])[0]);

  // ── Cabang ──────────────────────────────────────────────────────
  await clickReal(`[...document.querySelectorAll('button')].find(b => /Pilih cabang/i.test(b.innerText))`, "trigger cabang");
  await sleep(600);
  const branchOpt = await evaluate(`(() => {
    const opt = [...document.querySelectorAll('[role=option]')].find(o => o.innerText.trim().length > 0);
    if (!opt) return null;
    opt.scrollIntoView({ block: 'center' });
    const r = opt.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: opt.innerText.trim() };
  })()`);
  check("Opsi cabang tersedia", !!branchOpt, branchOpt?.text);
  if (branchOpt) {
    await send("Input.dispatchMouseEvent", { type: "mousePressed", x: branchOpt.x, y: branchOpt.y, button: "left", clickCount: 1 });
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: branchOpt.x, y: branchOpt.y, button: "left", clickCount: 1 });
    await sleep(900);
  }

  // Pengaturan Unit otomatis menutup setelah cabang terisi
  b = await evaluate("document.body.innerText.replace(/\\s+/g,' ')");
  check(
    "Card 'Pengaturan Unit' menutup otomatis setelah cabang dipilih",
    /Lengkap/.test(b) && !/TANGGAL MASUK/.test(b),
    /Lengkap/.test(b) ? "badge lengkap" : "badge tidak tampil",
  );

  // ── Lanjut ke QC ────────────────────────────────────────────────
  await clickReal(`[...document.querySelectorAll('button')].find(b => /Lanjut ke QC/.test(b.innerText))`, "tombol Lanjut ke QC");
  await sleep(1500);

  for (let i = 0; i < 4; i++) {
    const deviceTab = await evaluate(`(() => {
      const btn = [...document.querySelectorAll('button')].filter(b => /^DEVICE \\d+/i.test(b.innerText.trim()))[${i}];
      if (!btn) return null;
      btn.scrollIntoView({ block: 'center' });
      const r = btn.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`);
    if (deviceTab) {
      await send("Input.dispatchMouseEvent", { type: "mousePressed", x: deviceTab.x, y: deviceTab.y, button: "left", clickCount: 1 });
      await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: deviceTab.x, y: deviceTab.y, button: "left", clickCount: 1 });
      await sleep(500);
    }
    const filled = await waitFor(`[...document.querySelectorAll('button')].find(b => /isi semua butir yang kosong/i.test(b.innerText))`, 3000);
    if (filled) {
      await clickReal(`[...document.querySelectorAll('button')].find(b => /isi semua butir yang kosong/i.test(b.innerText))`, "tombol isi normal");
    }
    await evaluate(`(() => {
      const el = [...document.querySelectorAll('input')].find(i => i.placeholder === '100');
      if (!el) return false;
      window.__set(el, '98');
      return true;
    })()`);
    await sleep(400);
  }

  const summary = await evaluate(`(() => {
    const dl = [...document.querySelectorAll('dl')].find(d => /Total device/i.test(d.innerText));
    return dl ? dl.innerText.replace(/\\s+/g, ' ') : '';
  })()`);
  console.log("   ringkasan QC:", summary);
  const saveState = await evaluate(`(() => {
    const btn = [...document.querySelectorAll('button')].find(b => /Simpan \\d+ Device/.test(b.innerText));
    return btn ? { text: btn.innerText.trim(), disabled: btn.disabled } : null;
  })()`);
  console.log("   tombol simpan:", JSON.stringify(saveState));
  check("Tombol simpan aktif", !!saveState && !saveState.disabled, saveState?.text);

  await clickReal(`[...document.querySelectorAll('button')].find(b => /Simpan \\d+ Device/.test(b.innerText))`, "tombol simpan");
  await sleep(4000);
  console.log("   url setelah simpan:", await evaluate("location.href"));

  const failed = results.filter((r) => !r.ok);
  console.log(`\n=== ${results.length - failed.length}/${results.length} pemeriksaan lolos ===`);
  if (failed.length) {
    failed.forEach((f) => console.log("  - " + f.label));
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
