// Login admin lalu buka Master Produk, dump teks + respons rest/v1.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9349;
const profile = mkdtempSync(join(tmpdir(), "dbgmp-cdp-"));

const chrome = spawn(CHROME, [
  "--headless=new", "--disable-gpu",
  "--remote-debugging-port=" + PORT,
  "--user-data-dir=" + profile,
  "--no-first-run", "--window-size=1600,1000", "about:blank",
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

const url = await wsUrl();
const ws = new WebSocket(url);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

let id = 0;
const pending = new Map();
const logs = [];
const net = [];
ws.onmessage = (e) => {
  const msg = JSON.parse(e.data);
  if (msg.method === "Runtime.consoleAPICalled") {
    logs.push(msg.params.type + ": " + msg.params.args.map((a) => a.value ?? a.description ?? "").join(" "));
  }
  if (msg.method === "Runtime.exceptionThrown") {
    logs.push("EXCEPTION: " + (msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text));
  }
  if (msg.method === "Network.responseReceived" && /\/rest\/v1\//.test(msg.params.response.url)) {
    net.push(`${msg.params.response.status} ${msg.params.response.url.slice(0, 160)}`);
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
  if (r.exceptionDetails) return null;
  return r.result?.value;
}
async function waitFor(expr, tries = 40) {
  for (let i = 0; i < tries; i++) {
    const v = await evaluate(expr);
    if (v) return v;
    await sleep(1000);
  }
  return null;
}

try {
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Network.enable");
  await send("Page.navigate", { url: "http://localhost:5173/admin/login" });
  await waitFor("document.querySelectorAll('input').length > 0");

  await evaluate(`(() => {
    const inputs = [...document.querySelectorAll('input')];
    const set = (el, v) => {
      const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set;
      setter.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    set(inputs.find(i => i.type === 'email'), 'bliaditdev@gmail.com');
    set(inputs.find(i => i.type === 'password'), 'admin123');
    return true;
  })()`);
  await sleep(500);
  await evaluate(`(() => { [...document.querySelectorAll('button')].find(b => /masuk/i.test(b.innerText))?.click(); return true; })()`);

  const otp = await waitFor("(() => { const t = document.body.innerText; const m = t.match(/kode OTP:\\s*\\n?\\s*(\\d{6})/i); return m ? m[1] : null; })()");
  console.log("kode OTP:", otp);
  if (!otp) throw new Error("OTP tidak muncul");

  await evaluate(`(() => {
    const boxes = [...document.querySelectorAll('input')].filter(i => i.inputMode === 'numeric' || i.maxLength === 1);
    return true;
  })()`);
  // Isi OTP lewat keyboard-friendly: ketik digit per box
  await evaluate(`(() => {
    const code = "${otp}";
    const boxes = [...document.querySelectorAll('input')].filter(i => i.maxLength === 1 || i.inputMode === 'numeric');
    boxes.slice(0, 6).forEach((el, i) => {
      const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set;
      setter.call(el, code[i]); el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    return boxes.length;
  })()`);
  await sleep(1000);
  const clickedVerify = await evaluate(`(() => {
    const btn = [...document.querySelectorAll('button')].find(b => /^Verifikasi/i.test(b.innerText.trim()));
    if (!btn) return 'no-btn';
    btn.click(); return 'clicked';
  })()`);
  console.log("verifikasi:", clickedVerify);
  await waitFor("location.pathname.includes('/admin/dashboard')", 30);

  net.length = 0;
  await send("Page.navigate", { url: "http://localhost:5173/admin/master-produk" });
  await sleep(15000);

  const state = await evaluate(`(() => {
    const rows = [...document.querySelectorAll('table tbody tr')];
    return {
      url: location.href,
      body: document.body.innerText.replace(/\\s+/g,' ').slice(0, 900),
      rowCount: rows.length,
      firstRows: rows.slice(0, 5).map(tr => [...tr.querySelectorAll('td')].map(td => td.innerText.replace(/\\s+/g,' ').trim()).join(' | ')),
    };
  })()`);
  console.log("\nstate:", JSON.stringify(state, null, 2));
  console.log("\nrest calls:\n" + net.join("\n"));
  console.log("\nconsole:\n" + logs.slice(-20).join("\n"));
} finally {
  try { ws.close(); } catch {}
  chrome.kill();
  await sleep(500);
  try { rmSync(profile, { recursive: true, force: true }); } catch {}
}
