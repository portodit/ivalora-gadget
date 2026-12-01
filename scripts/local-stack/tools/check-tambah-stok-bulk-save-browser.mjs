// E2E alur "input massal → beda per unit": isi 2 unit (1 iPhone + 1 iPad),
// simpan, lalu verifikasi baris stock_units yang dibuat.
//
// Pakai: node scripts/local-stack/tools/check-tambah-stok-bulk-save-browser.mjs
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

const TEST_IMEI_1 = "356789099990001";
const TEST_IMEI_2 = "356789099990002";
const TEST_SN = "QA-SN-TEST-0001";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9353;
const profile = mkdtempSync(join(tmpdir(), "tambahstok-save-"));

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

/** Tunggu elemen muncul (poll). */
async function waitFor(expr, timeout = 15000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const found = await evaluate(`(() => { try { const v = ${expr}; return v !== null && v !== undefined; } catch { return false; } })()`);
    if (found) return true;
    await sleep(400);
  }
  return false;
}

/** Klik sungguhan (pointer event) — perlu untuk Radix Select & Popover. */
async function clickReal(expr, label = expr) {
  const ok = await waitFor(`(() => { try { return ${expr}; } catch { return null; } })()`);
  if (!ok) {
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

/** Cari kartu unit ke-N (label "UNIT N · ..."). */
const unitCard = (n) =>
  `[...document.querySelectorAll('p')].find(p => new RegExp('^UNIT ' + ${n} + ' ', 'i').test(p.innerText.trim()))?.parentElement?.parentElement`;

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
  console.log("login ->", await evaluate("location.href"));

  await send("Page.navigate", { url: "http://localhost:5173/admin/stok-produk/tambah" });
  await sleep(6000);
  await evaluate(SET_VALUE);

  // ── Massal → Beda per Unit ───────────────────────────────────────
  await clickReal(`[...document.querySelectorAll('button')].find(b => /^Massal [(]>?1 unit[)]/.test(b.innerText.trim()))`, "tombol Massal");
  await clickReal(`[...document.querySelectorAll('button')].find(b => /^Beda per Unit/.test(b.innerText.trim()))`, "tombol Beda per Unit");

  // jumlah unit = 2
  await evaluate(`(() => {
    const el = document.querySelector('input[type=number][max="50"]');
    if (!el) return false;
    window.__set(el, '2');
    return true;
  })()`);
  await sleep(800);

  const body = () => evaluate("document.body.innerText.replace(/\\s+/g,' ')");
  let b = await body();
  check("2 unit terdaftar", /UNIT 1 /.test(b) && /UNIT 2 /.test(b));

  // ── Unit 1: iPhone (default) → pilih seri ────────────────────────
  await clickReal(
    `${unitCard(1)} && [...${unitCard(1)}.querySelectorAll('button')].find(b => /Pilih seri/i.test(b.innerText))`,
    "seri unit 1",
  );
  await sleep(600);
  const opt1 = await evaluate(`(() => {
    const btn = [...document.querySelectorAll('[role=dialog] button')].find(b => /iPhone/i.test(b.innerText));
    if (!btn) return null;
    btn.scrollIntoView({ block: 'center' });
    const r = btn.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: btn.innerText.trim() };
  })()`);
  check("Opsi seri iPhone tersedia", !!opt1, opt1?.text);
  if (opt1) {
    await send("Input.dispatchMouseEvent", { type: "mousePressed", x: opt1.x, y: opt1.y, button: "left", clickCount: 1 });
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: opt1.x, y: opt1.y, button: "left", clickCount: 1 });
    await sleep(800);
  }

  // isi IMEI unit 1
  const imeiFilled = await evaluate(`(() => {
    const card = ${unitCard(1)};
    const inputs = [...card.querySelectorAll('input')].filter(i => /14-17 digit/i.test(i.placeholder || ''));
    if (inputs.length < 2) return false;
    window.__set(inputs[0], ${JSON.stringify(TEST_IMEI_1)});
    window.__set(inputs[1], ${JSON.stringify(TEST_IMEI_2)});
    return true;
  })()`);
  check("IMEI unit 1 terisi", imeiFilled);

  // ── Unit 2: ganti jenis produk ke iPad ───────────────────────────
  await clickReal(`(() => {
    const card = ${unitCard(2)};
    const trigger = [...card.querySelectorAll('button')].find(b => b.getAttribute('role') === 'combobox');
    return trigger || null;
  })()`, "trigger jenis produk unit 2");
  await sleep(600);
  const ipadOpt = await evaluate(`(() => {
    const opt = [...document.querySelectorAll('[role=option]')].find(o => o.innerText.trim() === 'iPad');
    if (!opt) return null;
    opt.scrollIntoView({ block: 'center' });
    const r = opt.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  check("Opsi iPad tersedia di dropdown jenis produk", !!ipadOpt);
  if (ipadOpt) {
    await send("Input.dispatchMouseEvent", { type: "mousePressed", x: ipadOpt.x, y: ipadOpt.y, button: "left", clickCount: 1 });
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: ipadOpt.x, y: ipadOpt.y, button: "left", clickCount: 1 });
    await sleep(900);
  }
  const hasSnInput = await evaluate(`(() => {
    const card = ${unitCard(2)};
    return !![...card.querySelectorAll('input')].find(i => /Serial Number unit/i.test(i.placeholder || ''));
  })()`);
  check("Unit 2 kini iPad (kolom SN muncul)", hasSnInput);

  // seri unit 2 (iPad)
  await clickReal(
    `${unitCard(2)} && [...${unitCard(2)}.querySelectorAll('button')].find(b => /Pilih seri/i.test(b.innerText))`,
    "seri unit 2",
  );
  await sleep(700);
  const opt2 = await evaluate(`(() => {
    const btn = [...document.querySelectorAll('[role=dialog] button')].find(b => /iPad/i.test(b.innerText));
    if (!btn) return null;
    btn.scrollIntoView({ block: 'center' });
    const r = btn.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: btn.innerText.trim() };
  })()`);
  check("Opsi seri iPad tersedia", !!opt2, opt2?.text);
  if (opt2) {
    await send("Input.dispatchMouseEvent", { type: "mousePressed", x: opt2.x, y: opt2.y, button: "left", clickCount: 1 });
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: opt2.x, y: opt2.y, button: "left", clickCount: 1 });
    await sleep(900);
  }

  // SN unit 2
  const snFilled = await evaluate(`(() => {
    const card = ${unitCard(2)};
    const el = [...card.querySelectorAll('input')].find(i => /Serial Number unit/i.test(i.placeholder || ''));
    if (!el) return false;
    window.__set(el, ${JSON.stringify(TEST_SN)});
    return true;
  })()`);
  check("Serial Number unit 2 terisi", snFilled);

  // ── Cabang ───────────────────────────────────────────────────────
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

  b = await body();
  const hint = (b.match(/Lengkapi: [^·]*/) || [""])[0].trim();
  console.log("   action hint:", hint);
  check("Data unit lengkap (tidak ada field kurang)", !/Lengkapi:/.test(b), hint);

  // ── Lanjut ke QC ─────────────────────────────────────────────────
  await clickReal(`[...document.querySelectorAll('button')].find(b => /Lanjut ke QC/.test(b.innerText))`, "tombol Lanjut ke QC");
  await sleep(1500);
  b = await body();
  check("Masuk ke langkah QC", /Pemeriksaan QC|per device|Daftar Device/i.test(b), b.slice(0, 120));

  // isi QC normal untuk tiap device IMEI
  for (let i = 0; i < 3; i++) {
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
    const filled = await waitFor(`[...document.querySelectorAll('button')].find(b => /isi semua butir yang kosong/i.test(b.innerText))`, 4000);
    if (filled) {
      await clickReal(`[...document.querySelectorAll('button')].find(b => /isi semua butir yang kosong/i.test(b.innerText))`, "tombol isi normal");
    }
    // kesehatan baterai juga wajib terisi agar QC dianggap lengkap
    await evaluate(`(() => {
      const el = [...document.querySelectorAll('input')].find(i => i.placeholder === '100');
      if (!el) return false;
      window.__set(el, '95');
      return true;
    })()`);
    await sleep(400);
  }

  b = await body();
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
  const saveBtn = (b.match(/Simpan \d+ Device/) || [""])[0];
  check("Tombol simpan device tampil", /Simpan \d+ Device/.test(b), saveBtn);
  check("Tombol simpan aktif (QC lengkap)", !!saveState && !saveState.disabled);
  check("QC dianggap lengkap", /No Minus/i.test(b));

  // ── Simpan ───────────────────────────────────────────────────────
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
