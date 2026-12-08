import { chromium } from "playwright";

const BASE = "http://localhost:5173";
const log = [];
const check = (name, ok, extra = "") => {
  log.push(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? " -> " + extra : ""}`);
  if (!ok) process.exitCode = 1;
};

const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

  await page.goto(`${BASE}/login?redirect=/trade-in`, { waitUntil: "networkidle" });
  await page.locator("#email").fill("customer.uji@example.com");
  await page.locator("#password").fill("customer123");
  await page.locator("form").getByRole("button", { name: "Masuk" }).click();
  await page.waitForURL(/\/trade-in/, { timeout: 15000 });
  await page.waitForTimeout(2500);

  // Sub-bagian step 0 dipindah lewat stripnya (tombol Lanjut sekarang hanya
  // untuk pindah halaman).
  const stageChip = (label) =>
    page.locator("main ol li button").filter({ hasText: label }).first();

  // Stage Tujuan -> cek card putih
  await stageChip("Tujuan").click();
  await page.waitForTimeout(700);

  const cardBg = await page.evaluate(() => {
    const btn = [...document.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Jual Putus"),
    );
    return btn ? getComputedStyle(btn).backgroundColor : "";
  });
  check("card Tujuan: background putih", cardBg === "rgb(255, 255, 255)", cardBg);

  await page.getByRole("button", { name: /Jual Putus/ }).click();
  await page.waitForTimeout(400);
  await stageChip("Unit").click();
  await page.waitForTimeout(900);

  // Pilih tipe produk (dropdown hanya aktif setelah tipe dipilih)
  await page.getByRole("button", { name: "Resmi Indonesia" }).click();
  await page.waitForTimeout(600);

  await page.locator("#seri").click();
  await page.locator("#seri").fill("iPhone 13");
  await page.waitForTimeout(1500);

  const items = (await page.locator("ul li button").allInnerTexts()).filter(Boolean);
  check("dropdown: model dari master_products muncul", items.length > 0, `${items.length} item`);
  check(
    "dropdown: format series + storage + warna",
    items.some((t) => /iPhone 13 .*\d+GB/.test(t)),
    items.slice(0, 4).join(" | "),
  );
  check(
    "dropdown: tidak ada model fiktif dari daftar lama",
    !items.includes("iPhone 11 64GB Green"),
  );

  // Pilih salah satu -> isi field terisi
  await page.locator("ul li button").first().click();
  await page.waitForTimeout(500);
  const seri = await page.locator("#seri").inputValue();
  check("dropdown: memilih model mengisi field", seri.length > 0, seri);

  // Daftar dropdown harus identik dengan isi master_products di DB.
  // Diberi lewat env dari pemanggil: DB_MODELS_JSON berisi daftar nama model.
  const dbModels = JSON.parse(process.env.DB_MODELS_JSON || "[]");
  if (dbModels.length) {
    const sample = items.filter((t) => dbModels.includes(t));
    check(
      "dropdown: semua item ada di master_products",
      sample.length === items.length,
      `${sample.length}/${items.length} cocok`,
    );
    const missing = items.filter((t) => !dbModels.includes(t));
    check("dropdown: tidak ada model di luar master_products", missing.length === 0, missing.join(" | "));
  }

  await page.screenshot({ path: "scripts/local-stack/logs/tradein-model-dropdown.png" });
  console.log("contoh model:", items.slice(0, 6).join(" | "));
} catch (err) {
  check("ERROR: " + String(err).split("\n")[0], false);
} finally {
  await browser.close();
  console.log(log.join("\n"));
}
