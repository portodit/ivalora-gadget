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
  const inner = await topbar.locator("> div").first().boundingBox();
  check("topbar: satu baris (tinggi < 70px)", inner.height < 70, `${inner.height}px`);

  // Kiri = logo Ivalora Gadget, bukan link navigasi
  const logos = topbar.locator('img[alt*="Ivalora" i]');
  const logoCount = await logos.count();
  check("topbar: logo Ivalora Gadget di kiri", logoCount >= 1, String(logoCount));
  const visibleLogo = await logos.filter({ visible: true }).count();
  check("topbar: ada logo yang tampil", visibleLogo >= 1, String(visibleLogo));
  const navLinks = await topbar.locator("nav a").count();
  check("topbar: tanpa nav link", navLinks === 0, String(navLinks));

  // Kanan = pill step ringkas: ikon + judul, bukan angka saja
  const pills = topbar.locator("ol > li > span:last-child");
  const pillCount = await pills.count();
  check("topbar: 4 pill step", pillCount === 4, String(pillCount));
  check("topbar: pill pertama aktif (primary)", /bg-primary/.test(await pills.nth(0).getAttribute("class") || ""));
  check("topbar: pill kedua belum aktif", !/bg-primary/.test(await pills.nth(1).getAttribute("class") || ""));
  const icons = await topbar.locator("ol > li > span:last-child > svg").count();
  check("topbar: tiap pill punya ikon", icons >= 4, String(icons));
  const labels = await topbar.locator("ol > li > span:last-child").allInnerTexts();
  check(
    "topbar: tiap pill punya teks judul",
    ["Data unit", "Layar dan bodi", "Sensor dan kamera", "Suara dan konektivitas"].every((t) =>
      labels.some((l) => l.includes(t)),
    ),
    labels.join(" | "),
  );
  const overflow = await topbar.locator("ol").evaluate((el) => el.scrollWidth - el.clientWidth);
  check("topbar: tidak scroll horizontal", overflow <= 1, `overflow=${overflow}px`);

  await page.screenshot({ path: "scripts/local-stack/logs/topbar-1-guest.png" });

  // mobile
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(700);
  const mBar = await topbar.locator("> div").first().boundingBox();
  check("mobile: topbar tetap 1 baris", mBar.height < 70, `${mBar.height}px`);
  const mOverflow = await topbar.locator("ol").evaluate((el) => el.scrollWidth - el.clientWidth);
  check("mobile: topbar tidak scroll horizontal", mOverflow <= 1, `overflow=${mOverflow}px`);
  await page.screenshot({ path: "scripts/local-stack/logs/topbar-2-mobile.png" });
  await page.setViewportSize({ width: 1440, height: 900 });

  // login -> cek step aktif berpindah
  await page.goto(`${BASE}/login?redirect=/trade-in`, { waitUntil: "networkidle" });
  await page.locator("#email").fill("customer.uji@example.com");
  await page.locator("#password").fill("customer123");
  await page.locator("form").getByRole("button", { name: "Masuk" }).click();
  await page.waitForURL(/\/trade-in/, { timeout: 15000 });
  await page.waitForTimeout(3000);
  await page.screenshot({ path: "scripts/local-stack/logs/topbar-3-loggedin.png" });

  // Step 0 muncul bertahap: isi step 0 tidak sekaligus ditampilkan
  const bodyText = () => page.locator("main").innerText();
  let text = await bodyText();

  // Sub-bagian step 0 dipindah lewat stripnya (tombol Lanjut sekarang hanya
  // untuk pindah halaman).
  const stageChip = (label) =>
    page.locator("main ol li button").filter({ hasText: label }).first();

  // Buka sub-bagian pertama supaya isiannya ada di layar.
  await stageChip("Data pemohon").click();
  await page.waitForTimeout(600);

  // Input form harus putih, bukan ikut abu seperti bg halaman
  const inputBg = await page.evaluate(() => {
    const i = document.querySelector("main input");
    return i ? getComputedStyle(i).backgroundColor : "";
  });
  check("input: background putih", inputBg === "rgb(255, 255, 255)", inputBg);

  // Sub-stage punya nomor + label yang jelas
  const stageLabels = await page.locator("main ol li button").allInnerTexts();
  check(
    "sub-stage: 4 label bernomor",
    ["Data pemohon", "Tujuan", "Unit", "Syarat"].every((t) =>
      stageLabels.some((l) => l.includes(t)),
    ),
    stageLabels.join(" | "),
  );

  await stageChip("Data pemohon").click();
  await page.waitForTimeout(600);
  text = await bodyText();
  check("step 0 (1/4): hanya Data pemohon", text.includes("Nomor WhatsApp") && !text.includes("Pilih apa yang ingin kamu lakukan"));

  await stageChip("Tujuan").click();
  await page.waitForTimeout(600);
  text = await bodyText();
  check("step 0 (2/4): hanya Tujuan", text.includes("Pilih apa yang ingin kamu lakukan") && !text.includes("Nomor WhatsApp"));

  await page.getByRole("button", { name: /Kembali/ }).click();
  await page.waitForTimeout(600);
  text = await bodyText();
  check("step 0: Kembali kembali ke Data pemohon", text.includes("Nomor WhatsApp") && !text.includes("Pilih apa yang ingin kamu lakukan"));

  await stageChip("Unit").click();
  await page.waitForTimeout(600);
  // Blok "Seri produk" baru muncul setelah "Tipe produk" dipilih.
  await page.getByRole("button", { name: "Resmi Indonesia" }).click();
  await page.waitForTimeout(600);
  text = await bodyText();
  check("step 0 (3/4): hanya Unit", text.includes("Jenis produk") && text.includes("Seri produk") && !text.includes("Pilih apa yang ingin kamu lakukan"));

  const scrollH = await page.evaluate(() => document.documentElement.scrollHeight);
  check("step 0: tidak perlu scroll jauh", scrollH <= 1250, `scrollHeight=${scrollH}`);
  await page.screenshot({ path: "scripts/local-stack/logs/topbar-4-step0-unit.png", fullPage: true });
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
