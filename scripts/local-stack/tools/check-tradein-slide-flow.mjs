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
  await page.waitForTimeout(2000);

  const stageStrip = page.locator("main ol li button");
  const currentStage = async () => {
    const buttons = stageStrip;
    const n = await buttons.count();
    for (let i = 0; i < n; i++) {
      const cls = await buttons.nth(i).getAttribute("class");
      if (cls && cls.includes("bg-primary")) return (await buttons.nth(i).innerText()).trim();
    }
    return "?";
  };
  const onStage = async (label) => (await currentStage()).includes(label);
  const banner = async () => (await page.locator("div.col-span-2.row-start-1").innerText()).trim();
  const lanjut = page.getByRole("button", { name: /^Lanjut/ });
  const kembali = page.getByRole("button", { name: /Kembali/ });

  // ── Auto-geser: begitu sub-bagian selesai, pindah sendiri ─────────────
  await page.waitForTimeout(2200);
  console.log("slide aktif setelah load:", await currentStage());
  check("slide aktif ada", (await currentStage()) !== "?", await currentStage());

  // Data pemohon: lengkapi kalau masih ada yang kurang.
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
  console.log("slide setelah data pemohon:", await currentStage());
  check(
    "sub-bagian lengkap -> geser otomatis",
    !(await onStage("Data pemohon")),
    await currentStage(),
  );

  // Tujuan
  await page.getByRole("button", { name: /Jual Putus/ }).click();
  await page.waitForTimeout(2200);
  check("tujuan terisi -> geser otomatis", await onStage("Unit"), await currentStage());

  // Unit: jenis -> tipe -> seri (pilih dari daftar)
  await page.getByRole("button", { name: "iPhone", exact: true }).click();
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: "Resmi Indonesia" }).click();
  await page.waitForTimeout(300);
  await page.locator("#seri").click();
  await page.locator("#seri").pressSequentially("iPhone 13", { delay: 30 });
  await page.waitForTimeout(600);
  await page.locator("#seri").locator("xpath=..").locator("ul li button").first().click();
  await page.waitForTimeout(2200);
  check("seri dipilih -> geser otomatis", await onStage("Syarat"), await currentStage());

  // Syarat: sub-bagian terakhir step 0. Semua butir QC harus dijawab dulu
  // baru tombol "Lanjut" aktif. Tiap pertanyaan punya radio[name=<questionKey>].
  await page.screenshot({ path: "scripts/local-stack/logs/tradein-slide-syarat.png", fullPage: true });
  console.log("jumlah opsi dus:", await page.getByRole("radio", { name: /Ya, ada dus resmi/ }).count());

  const answerQuestion = async (name, preferredValue = "ya") => {
    const radio = page.locator(`input[type=radio][name="${name}"]`);
    if (!(await radio.count())) return false;
    // Pilih radio yang nilainya preferredValue kalau ada, selain itu ambil yang pertama.
    const preferred = page.locator(`input[type=radio][name="${name}"][value="${preferredValue}"]`);
    const pick = (await preferred.count()) ? preferred.first() : radio.first();
    await pick.check({ force: true });
    await page.waitForTimeout(250);
    return true;
  };

  const step0Questions = [
    "dus",
    "menyala",
    "imeiStatus",
    "bateraiOri",
    "grade",
    "charger",
    "garansi",
    "beliIvalora",
    "icloud",
  ];
  for (const q of step0Questions) {
    // Tunggu sampai pertanyaan ini muncul di sub-bagian yang sedang tampil.
    const radio = page.locator(`input[type=radio][name="${q}"]`);
    for (let i = 0; i < 40 && !(await radio.count()); i++) {
      await page.waitForTimeout(250);
    }
    await answerQuestion(q, q === "icloud" ? "ya" : "ya");
    console.log(`  dijawab: ${q}`);
  }
  await page.waitForTimeout(2200);
  console.log("banner:", await banner());
  check("halaman pertama selesai -> tombol Lanjut aktif", await lanjut.isEnabled());

  // ── Lanjut = pindah halaman ──────────────────────────────────────────
  await lanjut.click();
  await page.waitForTimeout(1200);
  const heading = await page.locator("main h1").first().innerText();
  check("Lanjut pindah ke halaman berikutnya", /Layar/i.test(heading), heading);

  // ── Kembali dari halaman 2 mendarat di sub-bagian terakhir halaman 1 ─
  await kembali.click();
  await page.waitForTimeout(2200);
  check(
    "kembali -> halaman pertama di sub-bagian terakhir",
    await onStage("Syarat"),
    await currentStage(),
  );

  // ── Kembali dalam halaman: mundur satu sub-bagian, tidak memantul balik ─
  await kembali.click();
  await page.waitForTimeout(2500);
  check(
    "kembali -> mundur satu sub-bagian",
    await onStage("Unit"),
    await currentStage(),
  );
  await page.waitForTimeout(2000);
  check(
    "tidak memantul balik otomatis setelah mundur",
    await onStage("Unit"),
    await currentStage(),
  );

  // ── Ketuk sub-bagian untuk lompat ─────────────────────────────────────
  await page.locator("main ol li button", { hasText: "Tujuan" }).click();
  await page.waitForTimeout(2500);
  check("sub-bagian bisa diketuk untuk lompat", await onStage("Tujuan"), await currentStage());

  await page.screenshot({ path: "scripts/local-stack/logs/tradein-slide-flow.png", fullPage: true });
  await page.close();
} catch (err) {
  log.push(`ERROR  ${err.message.split("\n")[0]}`);
  process.exitCode = 1;
} finally {
  await browser.close();
  console.log(log.join("\n"));
}
