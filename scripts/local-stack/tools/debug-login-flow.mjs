// Debug alur login admin: isi form, klik Masuk, amazon network + console.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9348;
const profile = mkdtempSync(join(tmpdir(), "dbglogin-cdp-"));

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
  if (msg.method === "Network.responseReceived") {
    const r = msg.params.response;
    if (/token|functions\/v1|otp/i.test(r.url)) {
      net.push(`${r.status} ${r.url}`);
    }
  }
  if (msg.method === "Network.loadingFailed") {
    net.push(`FAILED ${msg.params.errorText} ${msg.params.type}`);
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

try {
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Network.enable");
  await send("Page.navigate", { url: "http://localhost:5173/admin/login" });

  for (let i = 0; i < 40; i++) {
    const n = await evaluate("document.querySelectorAll('input').length");
    if (typeof n === "number" && n > 0) break;
    await sleep(1000);
  }

  await evaluate(`(() => {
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
  await sleep(500);

  const clicked = await evaluate(`(() => {
    const btn = [...document.querySelectorAll('button')].find(b => /masuk|login/i.test(b.innerText));
    if (!btn) return 'no-button';
    btn.click();
    return 'clicked';
  })()`);
  console.log("klik:", clicked);
  await sleep(10000);

  const state = await evaluate(`(() => ({
    url: location.href,
    body: document.body.innerText.replace(/\\s+/g, ' ').slice(0, 700),
    inputs: [...document.querySelectorAll('input')].map(i => i.type),
    otpBoxes: document.querySelectorAll('[data-slot], .otp-input, input[inputmode="numeric"]').length,
  }))()`);
  console.log("\nstate:", JSON.stringify(state, null, 2));
  console.log("\nnetwork:\n" + net.join("\n"));
  console.log("\nconsole:\n" + logs.slice(-25).join("\n"));
} finally {
  try { ws.close(); } catch {}
  chrome.kill();
  await sleep(500);
  try { rmSync(profile, { recursive: true, force: true }); } catch {}
}
