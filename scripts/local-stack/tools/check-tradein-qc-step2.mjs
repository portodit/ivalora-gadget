import { chromium } from "playwright";

const BASE = "http://localhost:5173";
const log = [];
const check = (name, ok, extra = "") => {
  log.push(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? " -> " + extra : ""}`);
  if (!ok) process.exitCode = 1;
};

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto(`${BASE}/login?redirect=/trade-in`, { waitUntil: "networkidle" });
await page.locator("#email").fill("customer.uji@example.com");
await page.locator("#password").fill("customer123");
await page.locator("form").getByRole("button", { name: "Masuk" }).click();
await page.waitForURL(/\/trade-in/, { timeout: 15000 });
await page.waitForTimeout(2500);

const nama = page.locator("#nama");
const wa = page.locator("#wa");
if ((await nama.count()) && !(await nama.inputValue())) {
  await nama.fill("Budi Santoso");
  await page.waitForTimeout(300);
}
if ((await wa.count()) && !(await wa.inputValue())) {
  await wa.fill("081234567890");
  await page.waitForTimeout(2200);
}
await page.getByRole("button", { name: /Jual Putus/ }).click();
await page.waitForTimeout(2200);
await page.getByRole("button", { name: "iPhone", exact: true }).click();
await page.waitForTimeout(300);
await page.getByRole("button", { name: "Resmi Indonesia" }).click();
await page.waitForTimeout(300);
await page.locator("#seri").click();
await page.locator("#seri").pressSequentially("iPhone 13", { delay: 30 });
await page.waitForTimeout(600);
await page.locator("#seri").locator("xpath=..").locator("ul li button").first().click();
await page.waitForTimeout(2500);

for (const label of [
  /Ya, ada dus resmi/,
  /Ya, menyala normal/,
  /Ya, IMEI normal/,
  /Ya, baterai original Apple/,
  /Mulus \/ No Minus/,
  /Ya, ada charger original/,
  /Ya, garansi masih aktif/,
  /Ya, pernah dibeli di Ivalora/,
  /Saya tahu email dan kata sandi Apple ID/,
]) {
  await page.getByRole("radio", { name: label }).click();
  await page.waitForTimeout(1200);
}
await page.waitForTimeout(2000);

const svg = page.locator("svg.ti-ph");
const lanjut = page.getByRole("button", { name: /^Lanjut/ });

// ── Step 1: Layar, bodi, dan port ─────────────────────────────────────
await lanjut.click();
await page.waitForTimeout(1500);
const kartu1 = page.locator("[data-qc-question]");
check("step 1 punya kartu", (await kartu1.count()) >= 5, String(await kartu1.count()));
const tanpaIkon1 = await kartu1.evaluateAll((els) =>
  els.filter((el) => !el.querySelector("svg.lucide")).map((el) => el.getAttribute("data-qc-question")),
);
check("step 1 semua butir ada ikon", tanpaIkon1.length === 0, tanpaIkon1.join(","));

// Isi semua butir step 1 supaya bisa lanjut.
for (const [id, label] of [
  ["k", "Mulus"],
  ["f", "Tidak ada masalah"],
  ["t", "Semua tombol normal"],
  ["p", "Normal"],
  ["s", "Normal"],
]) {
  await page.locator(`[data-qc-question="${id}"] button`, { hasText: label }).first().click();
  await page.waitForTimeout(250);
}
await page.mouse.move(5, 5);
await page.waitForTimeout(400);

// ── Step 2: Sensor, kamera, dan sistem ─────────────────────────────────
await lanjut.click();
await page.waitForTimeout(1500);
const heading2 = await page.locator("main h1").first().innerText();
check("maju ke step sensor", /Sensor/i.test(heading2), heading2);
const kartu2 = page.locator("[data-qc-question]");
const id2 = await kartu2.evaluateAll((els) => els.map((el) => el.getAttribute("data-qc-question")));
const tanpaIkon2 = await kartu2.evaluateAll((els) =>
  els.filter((el) => !el.querySelector("svg.lucide")).map((el) => el.getAttribute("data-qc-question")),
);
check("step 2 semua butir ada ikon", tanpaIkon2.length === 0, tanpaIkon2.join(","));
console.log("butir step 2:", id2.join(","));

// Klik Face ID gagal -> ilustrasi harus menunjukkan adegan face id.
await page.locator('[data-qc-question="faceid"] button', { hasText: "Gagal" }).first().click();
await page.mouse.move(5, 5);
await page.waitForTimeout(600);
const dataI = await svg.getAttribute("data-i");
const dataV = await svg.getAttribute("data-v");
check("klik Face ID gagal -> ilustrasi adegan faceid", dataI === "faceid" && dataV === "bad", `${dataI}/${dataV}`);
await page.screenshot({ path: "scripts/local-stack/logs/tradein-step2.png", fullPage: true });

await browser.close();
console.log(log.join("\n"));
