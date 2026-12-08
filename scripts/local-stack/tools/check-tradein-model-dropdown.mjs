import { chromium } from "playwright";

const BASE = "http://localhost:5173";
const log = [];
const check = (name, ok, extra = "") => {
  log.push(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? " -> " + extra : ""}`);
  if (!ok) process.exitCode = 1;
};

const browser = await chromium.launch({ channel: "chrome" });

async function openTradeIn(page) {
  await page.goto(`${BASE}/login?redirect=/trade-in`, { waitUntil: "networkidle" });
  await page.locator("#email").fill("customer.uji@example.com");
  await page.locator("#password").fill("customer123");
  await page.locator("form").getByRole("button", { name: "Masuk" }).click();
  await page.waitForURL(/\/trade-in/, { timeout: 15000 });
  await page.waitForTimeout(2000);
  // Sub-bagian step 0 dipindah lewat stripnya (tombol Lanjut sekarang hanya
  // untuk pindah halaman).
  const stageChip = (label) =>
    page.locator("main ol li button").filter({ hasText: label }).first();

  await stageChip("Tujuan").click();
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: /Jual Putus/ }).click();
  await page.waitForTimeout(300);
  await stageChip("Unit").click();
  await page.waitForTimeout(800);
  await page.getByRole("button", { name: "Resmi Indonesia" }).click();
  await page.waitForTimeout(500);
}

const dropdownOf = (page) => page.locator("#seri").locator("xpath=..").locator("ul");

try {
  for (const vp of [
    { width: 1440, height: 900, tag: "desktop" },
    { width: 390, height: 844, tag: "mobile" },
  ]) {
    const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
    await openTradeIn(page);

    const input = page.locator("#seri");
    const dropdown = dropdownOf(page);
    const bar = page.locator("[data-tradein-bottombar]");

    // ── Ketik: teks harus muncul di field dan placeholder hilang ────────
    await input.click();
    await page.waitForTimeout(300);
    await input.pressSequentially("iPhone 13", { delay: 40 });
    await page.waitForTimeout(600);

    const typed = await input.inputValue();
    check(`[${vp.tag}] ketik: teks tampil di field`, typed === "iPhone 13", typed);
    check(
      `[${vp.tag}] ketik: dropdown muncul`,
      await dropdown.isVisible(),
      `${await dropdown.locator("li").count()} item`,
    );
    check(
      `[${vp.tag}] ketik: daftar terfilter sesuai yang diketik`,
      (await dropdown.locator("li button").allInnerTexts()).every((t) =>
        t.toLowerCase().includes("iphone 13"),
      ),
      (await dropdown.locator("li button").allInnerTexts()).slice(0, 3).join(" | "),
    );

    // ── Dropdown harus utuh dan tidak tertutup di belakang bottom bar ──
    const box = await dropdown.boundingBox();
    const barBox = await bar.boundingBox();
    const inputBox = await input.boundingBox();
    const below = box.y + box.height <= barBox.y + 1;
    const above = box.y >= 0 && box.y + box.height <= inputBox.y + 1;
    check(
      `[${vp.tag}] dropdown: tidak menutupi bottom bar`,
      below || above,
      `dropdown y=${Math.round(box.y)} h=${Math.round(box.height)} | bar y=${Math.round(barBox.y)}`,
    );
    check(
      `[${vp.tag}] dropdown: seluruhnya di dalam viewport`,
      box.y >= -1 && box.y + box.height <= vp.height + 1,
      `y=${Math.round(box.y)} bottom=${Math.round(box.y + box.height)}`,
    );

    await page.screenshot({ path: `scripts/local-stack/logs/tradein-model-dropdown-${vp.tag}.png` });

    // ── Pilih model: field terisi penuh dan dropdown tertutup ───────────
    await dropdown.locator("li button").first().click();
    await page.waitForTimeout(500);
    const chosen = await input.inputValue();
    check(`[${vp.tag}] pilih model: field terisi`, chosen.length > 0, chosen);
    check(`[${vp.tag}] pilih model: dropdown tertutup`, !(await dropdown.isVisible()));

    // ── Ketik lagi di field yang sudah terisi: teks lama diganti, bukan
    //    disambung di belakang. ───────────────────────────────────────────
    await input.click();
    await page.waitForTimeout(300);
    await input.pressSequentially("iPhone 15", { delay: 40 });
    await page.waitForTimeout(600);
    const retyped = await input.inputValue();
    check(
      `[${vp.tag}] ketik ulang: teks lama tidak disambung`,
      retyped === "iPhone 15",
      retyped,
    );
    check(
      `[${vp.tag}] ketik ulang: daftar terfilter`,
      (await dropdown.locator("li button").allInnerTexts()).every((t) =>
        t.toLowerCase().includes("iphone 15"),
      ),
      (await dropdown.locator("li button").allInnerTexts()).slice(0, 3).join(" | "),
    );

    await page.close();
  }

  // ── Dropdown di posisi rendah harus membuka ke atas ───────────────────
  for (const vp of [
    { width: 1200, height: 520, tag: "viewport pendek" },
    { width: 390, height: 520, tag: "mobile pendek" },
  ]) {
    const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
    await openTradeIn(page);

    const input = page.locator("#seri");
    const dropdown = dropdownOf(page);
    const bar = page.locator("[data-tradein-bottombar]");

    // Dorong field sedekat mungkin ke bawah viewport.
    await page.evaluate(() => {
      const el = document.querySelector("#seri");
      const r = el.getBoundingClientRect();
      window.scrollBy(0, r.top - (window.innerHeight - 120));
    });
    await page.waitForTimeout(400);
    await input.click();
    await page.waitForTimeout(300);
    await input.pressSequentially("iPhone 1", { delay: 40 });
    await page.waitForTimeout(600);

    const box = await dropdown.boundingBox();
    const barBox = await bar.boundingBox();
    const inputBox = await input.boundingBox();
    check(
      `[${vp.tag}] posisi rendah: dropdown membuka ke atas`,
      box.y + box.height <= inputBox.y + 1,
      `dropdown bottom=${Math.round(box.y + box.height)} input top=${Math.round(inputBox.y)}`,
    );
    check(
      `[${vp.tag}] posisi rendah: tidak menutupi bottom bar`,
      box.y + box.height <= barBox.y + 1 || box.y >= 0,
      `dropdown y=${Math.round(box.y)} h=${Math.round(box.height)} bar y=${Math.round(barBox.y)}`,
    );
    check(
      `[${vp.tag}] posisi rendah: tidak keluar viewport`,
      box.y >= -1 && box.y + box.height <= vp.height + 1,
      `y=${Math.round(box.y)} bottom=${Math.round(box.y + box.height)}`,
    );

    await page.screenshot({ path: `scripts/local-stack/logs/tradein-model-low-${vp.tag}.png` });
    await page.close();
  }
} catch (err) {
  log.push(`ERROR  ${err.message}`);
  process.exitCode = 1;
} finally {
  await browser.close();
  console.log(log.join("\n"));
}
