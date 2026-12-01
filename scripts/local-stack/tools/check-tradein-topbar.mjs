import { chromium } from "playwright";

const BASE = "http://localhost:5173";
const log = [];
const check = (name, ok, extra = "") => {
  log.push(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? " -> " + extra : ""}`);
  if (!ok) process.exitCode = 1;
};

async function run(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();

  await page.goto(`${BASE}/trade-in`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1500);

  const topbar = page.locator("div.sticky.top-0.z-30").first();
  const bar = await topbar.boundingBox();
  const inner = await topbar.locator("> div").first().boundingBox();
  check("topbar: satu baris (tinggi < 70px)", inner.height < 70, `${inner.height}px`);

  const pills = topbar.locator("ol > li > span");
  const pillCount = await pills.count();
  check("topbar: 4 pill step", pillCount === 4, String(pillCount));
  check("topbar: pill pertama aktif (primary)", /bg-primary/.test(await pills.nth(0).getAttribute("class") || ""));
  check("topbar: pill kedua belum aktif", !/bg-primary/.test(await pills.nth(1).getAttribute("class") || ""));
  const chevrons = await topbar.locator("ol > li > svg").count();
  check("topbar: 3 chevron pemisah", chevrons === 3, String(chevrons));
  const icons = await topbar.locator("ol > li > span > svg").count();
  check("topbar: tiap pill punya ikon", icons === 4, String(icons));
  const navLinks = await topbar.locator("nav a").count();
  check("topbar: nav 3 item", navLinks === 3, String(navLinks));

  await page.screenshot({ path: "scripts/local-stack/logs/topbar-1-guest.png" });

  // mobile
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(700);
  const mBar = await topbar.locator("> div").first().boundingBox();
  check("mobile: topbar tetap 1 baris", mBar.height < 70, `${mBar.height}px`);
  await page.screenshot({ path: "scripts/local-stack/logs/topbar-2-mobile.png" });
  await page.setViewportSize({ width: 1440, height: 900 });

  // login -> cek step aktif berpindah
  await page.goto(`${BASE}/login?redirect=/trade-in`, { waitUntil: "networkidle" });
  await page.locator("#email").fill("customer.uji@example.com");
  await page.locator("#password").fill("customer123");
  await page.locator("form").getByRole("button", { name: "Masuk" }).click();
  await page.waitForURL(/\/trade-in/, { timeout: 15000 });
  await page.waitForTimeout(4000);
  await page.screenshot({ path: "scripts/local-stack/logs/topbar-3-loggedin.png" });
}

const browser = await chromium.launch({ channel: "chrome" });
try {
  await run(browser);
} catch (err) {
  check("ERROR: " + String(err).split("\n")[0], false);
} finally {
  await browser.close();
  console.log(log.join("\n"));
}
