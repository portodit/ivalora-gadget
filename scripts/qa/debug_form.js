import { chromium } from 'playwright';
import fs from 'fs';

const SESSION_DATA = process.env.QA_SESSION_DATA;
if (!SESSION_DATA) {
  console.error("QA_SESSION_DATA belum di-set (JSON session login admin).");
  process.exit(1);
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  
  await page.goto("http://localhost:8080/admin/login");
  await page.evaluate((sessionData) => {
      localStorage.setItem('sb-mreqldvlkkedcgyxcaon-auth-token', sessionData);
      localStorage.setItem('ivalora_otp_verified', JSON.stringify({userId: "dc978b5e-f208-40b0-9fa5-3d91c6f2ed9f", timestamp: Date.now()}));
  }, SESSION_DATA);
  
  await page.goto("http://localhost:8080/admin/stok-produk/tambah");
  await page.waitForTimeout(3000);

  // KASUS 3: Aksesoris (To check why it fails)
  console.log("Memulai simulasi Aksesoris...");
  await page.click('button:has-text("Semua Kategori")');
  await page.click('div[role="option"]:has-text("Aksesoris")');
  
  // Select Product
  await page.click('input[placeholder="Cari produk..."]');
  await page.fill('input[placeholder="Cari produk..."]', "Charger");
  await page.waitForTimeout(2000);
  await page.click('div.absolute button:has-text("Charger") >> nth=0');
  await page.waitForTimeout(1000);

  // Select Supplier
  const supplierName = "Sup " + Date.now();
  await page.fill('input[placeholder="Cari supplier..."]', supplierName);
  await page.waitForTimeout(1500);
  await page.click(`button:has-text("Tambah \\"${supplierName}\\"")`);
  await page.waitForTimeout(1000);

  // Fill Inputs
  const inputs = await page.$$('input');
  for (const input of inputs) {
      const placeholder = await input.getAttribute('placeholder');
      if (placeholder && placeholder.includes('Jumlah')) {
          await input.fill("50");
      }
      if (placeholder === 'Rp...') {
          await input.fill("250000"); // Fill all Rp... with a safe number
      }
      if (placeholder && placeholder.includes('Harga Jual')) {
          await input.fill("250000");
      }
      if (placeholder && placeholder.includes('Harga Modal')) {
          await input.fill("150000");
      }
  }

  console.log("Klik Simpan...");
  await page.click('button:has-text("Simpan Stok")');
  await page.waitForTimeout(1000);
  
  // Check for HTML5 Validation
  const invalidHtml5 = await page.evaluate(() => {
      return Array.from(document.querySelectorAll(':invalid'))
        .map(el => el.placeholder || el.name || el.tagName)
        .join(', ');
  });
  console.log("HTML5 Invalid Elements:", invalidHtml5 || "None");

  // Dump all input values to see if they were filled
  const allInputs = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('input'))
        .map(el => (el.placeholder || el.name) + '=' + el.value)
        .join(' | ');
  });
  console.log("Input Values:", allInputs);
  
  await browser.close();
})();