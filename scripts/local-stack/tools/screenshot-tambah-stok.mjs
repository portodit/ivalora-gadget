// Ambil screenshot halaman Tambah Stok untuk cek tampilan section yang diminimize.
// Pakai: node scripts/local-stack/tools/screenshot-tambah-stok.mjs
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

function readLocalCredentials() {
  const readme = readFileSync(join(process.cwd(), "scripts", "local-stack", "README.md"), "utf8");
  const m = readme.match(/`([^`]+@[^`]+)`\s*\/\s*`([^`]+)`/);
  if (!m) throw new Error("kredensial admin lokal tidak ditemukan di README");
  return { email: m[1], password: m[2] };
}

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9355;
const profile = mkdtempSync(join(tmpdir(), "tambahstok-shot-"));

const chrome = spawn(CHROME, [
  "--headless=new",
  "--disable-gpu",
  "--remote-debugging-port=" + PORT,
  "--user-data-dir=" + profile,
  "--no-first-run",
  "--window-size=1600,1200",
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
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
  return r.result.value;
}
async function shot(file) {
  const { data } = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(file, Buffer.from(data, "base64"));
  console.log("   ->", file);
}

const SET_VALUE = `
  window.__set = (el, v) => {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement;
    Object.getOwnPropertyDescriptor(proto.prototype, 'value').set.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  };
`;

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
  await evaluate(`[...document.querySelectorAll('button')].find(b => /masuk|login/i.test(b.innerText)).click()`);
  await sleep(5000);
  await evaluate(`[...document.querySelectorAll('button')].find(b => /^Verifikasi/i.test(b.innerText.trim())).click()`);
  await sleep(4000);

  await send("Page.navigate", { url: "http://localhost:5173/admin/stok-produk/tambah" });
  await sleep(6000);
  await evaluate(SET_VALUE);

  await shot("tambah-stok-1-awal.png");

  await evaluate(`[...document.querySelectorAll('button')].find(b => /^Massal [(]>?1 unit[)]/.test(b.innerText.trim())).click()`);
  await sleep(1200);
  await shot("tambah-stok-2-massal.png");

  await evaluate(`[...document.querySelectorAll('button')].find(b => /^Beda per Unit/.test(b.innerText.trim())).click()`);
  await sleep(1200);
  await shot("tambah-stok-3-beda.png");
} catch (e) {
  console.error("ERROR:", e.message);
  process.exitCode = 1;
} finally {
  try { ws.close(); } catch {}
  chrome.kill();
  await sleep(500);
  try { rmSync(profile, { recursive: true, force: true }); } catch {}
}
