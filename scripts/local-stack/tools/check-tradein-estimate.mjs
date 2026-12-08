// Cek kartu estimasi harga trade-in: harus menampilkan SATU nilai (H15),
// bukan rentang. Jalankan: node scripts/local-stack/tools/check-tradein-estimate.mjs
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
  await page.locator("#seri").pressSequentially("iPhone 16 Pro Max", { delay: 30 });
  await page.waitForTimeout(800);
  const opsiSeri = page.locator("#seri").locator("xpath=..").locator("ul li button");
  console.log("opsi seri:", await opsiSeri.allInnerTexts());
  await opsiSeri.first().click({ timeout: 10000 });
  await page.waitForTimeout(2500);

  // Syarat: isi per label (input radio-nya disembunyikan, jadi pakai label).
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
    const radio = page.getByRole("radio", { name: label });
    if ((await radio.count()) === 0) {
      console.log("radio tidak ada:", label);
      continue;
    }
    await radio.first().click({ timeout: 5000 }).catch((e) =>
      console.log("gagal klik:", label, e.message.split("\n")[0]),
    );
    await page.waitForTimeout(200);
  }
  await page.waitForTimeout(2000);
  console.log("lanjut enabled:", await page.getByRole("button", { name: /^Lanjut/ }).isEnabled());

  const lanjut = page.getByRole("button", { name: /^Lanjut/ });
  for (let step = 1; step <= 3; step++) {
    await lanjut.click();
    await page.waitForTimeout(1500);
    const kartu = page.locator("[data-qc-question]");
    const jumlah = await kartu.count();
    for (let i = 0; i < jumlah; i++) {
      const tombol = kartu.nth(i).locator("button").first();
      await tombol.click({ timeout: 3000 }).catch(() => {});
      await page.waitForTimeout(120);
    }
    await page.mouse.move(5, 5);
    await page.waitForTimeout(800);
    console.log(`step ${step}: ${jumlah} butir QC`);
  }
  await page.waitForTimeout(2500);
  await page.locator("#bh").fill("95");
  await page.waitForTimeout(2500);
  const judul = page.getByText("Estimasi harga trade-in").first();
  await judul.waitFor({ timeout: 15000 });
  const teks = await judul.locator("xpath=..").innerText();
  console.log("kartu estimasi:\n" + teks);
  const nilai = (teks.split("\n").find((l) => /Rp\s[\d.]+/.test(l)) ?? "").trim();
  check("estimasi menampilkan satu nilai", /^Rp\s[\d.]+$/.test(nilai), nilai);
  check("pesan menyebut satu nominal", /Rp\s[\d.]+/.test(teks) && !/sampai/.test(teks));
  await page.screenshot({ path: "scripts/local-stack/logs/tradein-estimate.png", fullPage: true });
  await page.close();
} catch (err) {
  log.push(`ERROR  ${err.message.split("\n")[0]}`);
  process.exitCode = 1;
} finally {
  await browser.close();
  console.log(log.join("\n"));
}
