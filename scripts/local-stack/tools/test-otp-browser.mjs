// Uji alur login + OTP di browser sungguhan (Chrome headless via CDP).
// Menavigasi ke halaman login, mengisi kredensial, lalu memastikan halaman OTP
// menampilkan kode 6 digit (mode dev, tanpa SMTP) dan verifikasi berhasil.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9333;
const profile = mkdtempSync(join(tmpdir(), "otp-cdp-"));

const chrome = spawn(CHROME, [
  "--headless=new",
  "--disable-gpu",
  "--remote-debugging-port=" + PORT,
  "--user-data-dir=" + profile,
  "--no-first-run",
  "--window-size=1280,900",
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
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + " " + JSON.stringify(r.exceptionDetails.exception?.description ?? ""));
  return r.result.value;
}

try {
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Page.navigate", { url: "http://localhost:5173/admin/login" });
  await sleep(4000);

  const title = await evaluate("document.body.innerText.slice(0, 120)");
  console.log("halaman login:", title.replace(/\s+/g, " ").slice(0, 80));

  // Isi form
  await evaluate(`(() => {
    const inputs = [...document.querySelectorAll('input')];
    const set = (el, v) => {
      const proto = Object.getPrototypeOf(el);
      const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
      setter.call(el, v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    set(inputs.find(i => i.type === 'email'), 'bliaditdev@gmail.com');
    set(inputs.find(i => i.type === 'password'), 'admin123');
    return inputs.map(i => i.type + ':' + i.name);
  })()`);
  await sleep(300);

  // Submit
  await evaluate(`(() => {
    const btn = [...document.querySelectorAll('button')].find(b => /masuk|login/i.test(b.innerText));
    if (!btn) throw new Error('tombol login tidak ditemukan');
    btn.click();
    return btn.innerText;
  })()`);
  await sleep(5000);

  const otpText = await evaluate("document.body.innerText");
  const shown = otpText.match(/kode OTP:\s*\n?\s*(\d{6})/i);
  console.log("halaman OTP:", /verifikasi otp/i.test(otpText) ? "tampil" : "TIDAK tampil");
  if (!shown) {
    console.log("isi layar:", otpText.replace(/\s+/g, " ").slice(0, 300));
    throw new Error("kode OTP tidak tampil di halaman");
  }
  const code = shown[1];
  console.log("kode OTP tampil di UI:", code.length === 6 ? "ya (6 digit, nilai tidak ditampilkan)" : "tidak valid");

  // Verifikasi
  await evaluate(`(() => {
    const btn = [...document.querySelectorAll('button')].find(b => /^Verifikasi/i.test(b.innerText.trim()));
    if (!btn) throw new Error('tombol verifikasi tidak ditemukan');
    btn.click();
    return true;
  })()`);
  await sleep(4000);

  const after = await evaluate("({ url: location.href, text: document.body.innerText.replace(/\\s+/g,' ').slice(0, 160) })");
  console.log("setelah verifikasi ->", after.url);
  console.log("  layar:", after.text);
  console.log("  login berhasil:", !after.url.includes("/admin/login") ? "ya" : "MASIH DI HALAMAN LOGIN");
} finally {
  try { ws.close(); } catch {}
  chrome.kill();
  await sleep(500);
  try { rmSync(profile, { recursive: true, force: true }); } catch {}
}
