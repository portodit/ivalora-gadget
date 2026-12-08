import { chromium } from "playwright";

const BASE = "http://localhost:5173";
const log = [];
const check = (name, ok, extra = "") => {
  log.push(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? " -> " + extra : ""}`);
  if (!ok) process.exitCode = 1;
};

const browser = await chromium.launch({ channel: "chrome" });
const step = (s) => console.log(">> " + s);

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(`${BASE}/login?redirect=/trade-in`, { waitUntil: "networkidle" });
  await page.locator("#email").fill("customer.uji@example.com");
  await page.locator("#password").fill("customer123");
  await page.locator("form").getByRole("button", { name: "Masuk" }).click();
  await page.waitForURL(/\/trade-in/, { timeout: 15000 });
  await page.waitForTimeout(2500);

  // ── Selesaikan halaman 1 (data unit) ───────────────────────────────
  const namaField = page.locator("#nama");
  const waField = page.locator("#wa");
  if ((await namaField.count()) && !(await namaField.inputValue())) {
    await namaField.fill("Budi Santoso");
    await page.waitForTimeout(300);
  }
  if ((await waField.count()) && !(await waField.inputValue())) {
    await waField.fill("081234567890");
    await page.waitForTimeout(2200);
  }
  step("tujuan"); await page.getByRole("button", { name: /Jual Putus/ }).click();
  await page.waitForTimeout(2200);
  step("jenis"); await page.getByRole("button", { name: "iPhone", exact: true }).click();
  await page.waitForTimeout(300);
  step("tipe"); await page.getByRole("button", { name: "Resmi Indonesia" }).click();
  await page.waitForTimeout(300);
  step("seri"); await page.locator("#seri").click();
  await page.locator("#seri").pressSequentially("iPhone 13", { delay: 30 });
  await page.waitForTimeout(600);
  await page.locator("#seri").locator("xpath=..").locator("ul li button").first().click();
  await page.waitForTimeout(2200);
  step("syarat");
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
    await page.waitForTimeout(1500);
  }
  await page.waitForTimeout(2500);
step("lanjut"); await page.getByRole("button", { name: /^Lanjut/ }).click();
  await page.waitForTimeout(1500);

  const heading = await page.locator("main h1").first().innerText();
  check("maju ke halaman QC", /Layar/i.test(heading), heading);

  // ── Layout: kartu per pertanyaan + ikon ────────────────────────────
  const cards = page.locator("[data-qc-question]");
  const cardCount = await cards.count();
  check("kartu pertanyaan dirender", cardCount >= 5, String(cardCount));

  const withIcon = await cards.evaluateAll((els) =>
    els.map((el) => ({
      id: el.getAttribute("data-qc-question"),
      icon: !!el.querySelector("svg.lucide"),
      pills: el.querySelectorAll("button[aria-pressed]").length,
    })),
  );
  const tanpaIkon = withIcon.filter((c) => !c.icon).map((c) => c.id);
  check("semua butir punya ikon", tanpaIkon.length === 0, tanpaIkon.join(","));
  console.log("butir:", JSON.stringify(withIcon));

  // ── Klik satu opsi: ilustrasi harus ikut berubah ───────────────────
  const svg = page.locator("svg.ti-ph");
  await page.locator('[data-qc-question="k"] button', { hasText: "Retak atau pecah" }).click();
  await page.mouse.move(10, 10); // lepaskan hover supaya ilustrasi ikut jawaban
  await page.waitForTimeout(600);
  const dataK = await svg.getAttribute("data-k");
  check("klik 'Retak atau pecah' -> ilustrasi retak", dataK === "cr", String(dataK));

  // ── Multi-pilih: dua masalah harus tampil bergantian, bukan ditumpuk ─
  const f = page.locator('[data-qc-question="f"]');
  await f.locator("button", { hasText: "Burn-in" }).click();
  await page.waitForTimeout(300);
  await f.locator("button", { hasText: "White spot" }).click();
  await page.mouse.move(10, 10);
  await page.waitForTimeout(400);

  const samples = [];
  for (let i = 0; i < 24; i++) {
    const v = await svg.getAttribute("data-f");
    if (samples[samples.length - 1] !== v) samples.push(v);
    await page.waitForTimeout(300);
  }
  console.log("urutan data-f:", samples.join(" -> "));
  const uniq = new Set(samples.filter(Boolean));
  check("tidak pernah dua efek sekaligus", samples.every((v) => !String(v).includes(" ")), samples.join(","));
  check("efek bergantian >1 nilai", uniq.size >= 2, [...uniq].join(","));

  // ── Opsi yang diklik terakhir harus langsung tampil ─────────────────
  await page.locator('[data-qc-question="f"] button', { hasText: "Garis vertikal" }).click();
  await page.mouse.move(10, 10);
  await page.waitForTimeout(500);
  const segera = await svg.getAttribute("data-f");
  check("opsi yang diklik langsung tampil", segera === "ln", String(segera));

  await page.screenshot({ path: "scripts/local-stack/logs/tradein-qc-list.png", fullPage: true });

  await page.close();
} catch (err) {
  log.push(`ERROR  ${err.message.split("\n")[0]}`);
  process.exitCode = 1;
} finally {
  await browser.close();
  console.log(log.join("\n"));
}
