// Cek daftar permintaan trade-in di admin: kolom estimasi harus satu nilai.
import { chromium } from "playwright";

const BASE = "http://localhost:5173";
const log = [];
const check = (name, ok, extra = "") => {
  log.push(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? " -> " + extra : ""}`);
  if (!ok) process.exitCode = 1;
};

const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(`${BASE}/admin/login`, { waitUntil: "networkidle" });
  await page.locator("#email").fill("bliaditdev@gmail.com");
  await page.locator("#password").fill("admin123");
  await page.locator("form").getByRole("button", { name: "Masuk" }).click();
  await page.waitForTimeout(3000);
  await page.goto(`${BASE}/admin/trade-in`, { waitUntil: "networkidle" });
  await page.waitForTimeout(3000);

  console.log("url:", page.url());
  console.log((await page.locator("body").innerText()).slice(0, 1500));
  const isi = await page.locator("body").innerText();
  check("tidak ada rentang di daftar", !/Rp [\d.]+ – Rp/.test(isi), "");
  await page.screenshot({ path: "scripts/local-stack/logs/tradein-admin-list.png", fullPage: true });
  await page.close();
} catch (err) {
  log.push(`ERROR  ${err.message.split("\n")[0]}`);
  process.exitCode = 1;
} finally {
  await browser.close();
  console.log(log.join("\n"));
}
