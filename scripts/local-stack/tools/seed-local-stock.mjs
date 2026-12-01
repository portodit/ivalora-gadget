// Seed stok aksesoris + service sparepart dari Excel "Database stok utama-3.xlsx".
//
// Aturan stok aksesoris (sesuai spreadsheet sumber):
//   Stok Display  = barang yang sudah ditarik ke etalase toko
//   Stok Gudang   = barang baru masuk, belum ditarik ke etalase
//   Stok Total    = Display + Gudang
//
// Setiap produk aksesoris di-seed sebagai:
//   1 baris 'purchase' ke bucket gudang (qty = Stok Total)
//   1 baris 'display_restock' gudang -Display dan display +Display
// sehingga posisi akhir persis Display/Gudang dari spreadsheet.
//
// Service sparepart masuk ke tabel terpisah public.service_spareparts
// (bukan master produk), sesuai keputusan: "tabel terpisah, tanpa master produk".
//
// Idempoten: boleh dijalankan berulang tanpa menggandakan data.
//
// Pakai: node scripts/local-stack/tools/seed-local-stock.mjs [--dump]
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const XLSX = require("xlsx");

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "..", "..", "..");
const dataDir = join(repoRoot, "scripts", "local-stack", "data");

const XLSX_CANDIDATES = [
  join(dataDir, "Database stok utama-3.xlsx"),
  join(process.env.USERPROFILE || "", "Downloads", "Database stok utama-3.xlsx"),
];

const dumpOnly = process.argv.includes("--dump");

function resolveXlsx() {
  const found = XLSX_CANDIDATES.find((p) => p && existsSync(p));
  if (!found) {
    throw new Error(
      `File Excel tidak ditemukan. Cari di:\n  ${XLSX_CANDIDATES.join("\n  ")}\n` +
      `Salin file aslinya ke scripts/local-stack/data/ lalu jalankan ulang.`
    );
  }
  return found;
}

function readSheet(wb, name) {
  const ws = wb.Sheets[name];
  if (!ws) throw new Error(`Sheet "${name}" tidak ada di workbook`);
  return XLSX.utils.sheet_to_json(ws, { header: 1, defval: null, raw: true });
}

/** Sel tanggal Excel (serial number) → 'YYYY-MM-DD'. Serial 1 = 1900-01-01. */
function excelDateToISO(v) {
  if (v == null || v === "") return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "number" && Number.isFinite(v)) {
    const ms = Math.round((v - 25569) * 86400 * 1000);
    const d = new Date(ms);
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  }
  const s = String(v).trim();
  if (!s) return null;
  const m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
  return null;
}

function toInt(v) {
  if (v == null || v === "") return 0;
  const n = Number(String(v).replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) ? Math.trunc(n) : 0;
}

function toBigInt(v) {
  if (v == null || v === "") return null;
  const n = Number(String(v).replace(/[^\d.-]/g, ""));
  if (!Number.isFinite(n)) return null;
  return Math.round(n);
}

function sqlText(v) {
  if (v == null) return "NULL";
  const s = String(v).replace(/'/g, "''").trim();
  if (!s) return "NULL";
  return `'${s}'`;
}

function sqlNum(v) {
  if (v == null) return "NULL";
  const n = Number(v);
  return Number.isFinite(n) ? String(n) : "NULL";
}

/** Buang baris kosong sepenuhnya. */
function nonEmptyRows(rows) {
  return rows.filter((r) => Array.isArray(r) && r.some((c) => c != null && String(c).trim() !== ""));
}

// ── Sheet Aksesoris ──────────────────────────────────────────────────────────
// Kolom: Merk | Nama Produk | Stok Display | Stok Gudang | Stok Total |
//        tgl update stok | Harga Jual
//
// Kalau baris pertama berisi header, kolom dipetakan dari teks header supaya
// urutan kolom di file tidak harus persis seperti di atas.
function headerIndex(row, patterns) {
  if (!row) return -1;
  const cells = row.map((c) => String(c ?? "").toLowerCase().trim());
  for (let i = 0; i < cells.length; i++) {
    if (!cells[i]) continue;
    if (patterns.some((p) => p.test(cells[i]))) return i;
  }
  return -1;
}

/**
 * Cari kolom berdasarkan beberapa kelompok pola, kelompok demi kelompok.
 * Dipakai kalau pola longgar (mis. "nama") bisa ikut cocok dengan header lain.
 */
function headerIndexByPriority(row, groups) {
  for (const patterns of groups) {
    const idx = headerIndex(row, patterns);
    if (idx >= 0) return idx;
  }
  return -1;
}

function looksLikeHeader(row) {
  if (!row) return false;
  const cells = row.map((c) => String(c ?? "").toLowerCase().trim()).filter(Boolean);
  if (!cells.length) return false;
  const hits = cells.filter((c) =>
    /merk|nama|produk|stok|gudang|display|tgl|harga|grade|jenis|series|barang|jasa/.test(c)
  ).length;
  // Header = mayoritas sel berupa teks yang mengandung kata kunci kolom.
  return hits >= 2 && hits >= cells.length / 2;
}

/**
 * Cari baris header di beberapa baris pertama — file sometimes punya baris
 * judul (mis. "STOK AKSESORIS 2026") sebelum baris header aslinya.
 * Balik -1 kalau tidak ada header → pakai pemetaan posisional.
 */
function findHeaderRow(body) {
  const limit = Math.min(body.length, 5);
  for (let i = 0; i < limit; i++) {
    if (looksLikeHeader(body[i])) return i;
  }
  return -1;
}

function parseAccessories(rows) {
  const body = nonEmptyRows(rows);
  if (!body.length) return [];

  const headIdx = findHeaderRow(body);
  const useHeader = headIdx >= 0;
  const head = useHeader ? body[headIdx] : null;
  const col = {
    merk: useHeader ? headerIndexByPriority(head, [[/^merk/, /^merek/]]) : 0,
    nama: useHeader ? headerIndexByPriority(head, [[/nama\s*produk/], [/^nama/]]) : 1,
    display: useHeader ? headerIndex(head, [/stok\s*display/, /display/]) : 2,
    gudang: useHeader ? headerIndex(head, [/stok\s*gudang/, /gudang/]) : 3,
    total: useHeader ? headerIndex(head, [/stok\s*total/, /total/]) : 4,
    tgl: useHeader ? headerIndex(head, [/tgl/, /tanggal/]) : 5,
    harga: useHeader ? headerIndex(head, [/harga/]) : 6,
  };
  const fallback = { merk: 0, nama: 1, display: 2, gudang: 3, total: 4, tgl: 5, harga: 6 };
  for (const k of Object.keys(fallback)) if (col[k] < 0) col[k] = fallback[k];

  const start = useHeader ? headIdx + 1 : 0;
  const out = [];
  for (const r of body.slice(start)) {
    const merk = String(r[col.merk] ?? "").trim();
    const nama = String(r[col.nama] ?? "").trim();
    if (!merk && !nama) continue;
    const display = toInt(r[col.display]);
    const gudang = toInt(r[col.gudang]);
    const totalSheet = toInt(r[col.total]);
    const tgl = excelDateToISO(r[col.tgl]);
    const harga = toBigInt(r[col.harga]);
    const series = merk && nama ? `${merk} ${nama}` : merk || nama;
    out.push({
      series,
      display,
      gudang,
      // Invariant spreadsheet: Stok Total = Display + Gudang. Kalau sel Total
      // beda, tetep pakai Display + Gudang supaya gudang tidak jadi negatif.
      total: display + gudang,
      totalSheet,
      tgl: tgl ?? new Date().toISOString().slice(0, 10),
      harga,
    });
  }
  return out;
}

// ── Sheet ServiceSparepart ──────────────────────────────────────────────────
// Kolom: A = Jenis barang/Jasa, C = Grade, lalu Series/Nama, Stok,
// tgl update, Harga Jual. Grade dicocokkan ke service_sparepart_grades.
const CANONICAL_GRADES = [
  "Standard",
  "Premium",
  "1:1 Original",
  "Original (Used)",
  "Original (Genuine)",
];

function normalizeGrade(raw) {
  const s = String(raw ?? "").trim();
  if (!s) return null;
  const hit = CANONICAL_GRADES.find((g) => g.toLowerCase() === s.toLowerCase());
  return hit ?? s;
}

function parseSpareparts(rows) {
  const body = nonEmptyRows(rows);
  if (!body.length) return [];

  const headIdx = findHeaderRow(body);
  const useHeader = headIdx >= 0;
  const head = useHeader ? body[headIdx] : null;
  const col = {
    jenis: useHeader ? headerIndexByPriority(head, [[/jenis/], [/^barang/, /^jasa/, /barang|jasa/]]) : 0,
    grade: useHeader ? headerIndex(head, [/grade/]) : 2,
    // Header di sheet aslinya "Seri iPhone" (bukan "Series"), jadi pola
    // /seri/ harus dicek lebih dulu — kalau tidak, kolom ini jatuh ke
    // "Stok Total" dan seri terbaca sebagai angka.
    series: useHeader ? headerIndexByPriority(head, [[/seri/, /series/], [/tipe/, /model/], [/nama/]]) : 3,
    stok: useHeader ? headerIndex(head, [/stok/, /qty/, /jumlah/]) : 4,
    tgl: useHeader ? headerIndex(head, [/tgl/, /tanggal/]) : 5,
    harga: useHeader ? headerIndex(head, [/harga/]) : 6,
  };
  const fallback = { jenis: 0, grade: 2, series: 3, stok: 4, tgl: 5, harga: 6 };
  for (const k of Object.keys(fallback)) if (col[k] < 0) col[k] = fallback[k];

  const start = useHeader ? headIdx + 1 : 0;
  const out = [];
  for (const r of body.slice(start)) {
    const jenis = String(r[col.jenis] ?? "").trim();
    const grade = normalizeGrade(r[col.grade]);
    const series = String(r[col.series] ?? "").trim();
    if (!jenis && !series) continue;
    out.push({
      jenis,
      grade: grade ?? "Standard",
      series: series || jenis,
      stock_total: toInt(r[col.stok]),
      tgl: excelDateToISO(r[col.tgl]) ?? new Date().toISOString().slice(0, 10),
      harga: toBigInt(r[col.harga]),
    });
  }
  return out;
}

// ── SQL builder ─────────────────────────────────────────────────────────────
function buildSql(accessories, spareparts) {
  const lines = [];
  lines.push("-- Generated by seed-local-stock.mjs (idempotent).");
  lines.push("BEGIN;");
  lines.push("");

  lines.push("-- ── Master produk untuk aksesoris (belum ada) ──");
  for (const a of accessories) {
    const id = `md5('mp|' || ${sqlText(a.series)} || '|-|-|-')::uuid`;
    lines.push(`
INSERT INTO public.master_products (id, category, series, storage_gb, color, size_mm, warranty_type, base_price, is_active)
SELECT ${id}, 'accessory', ${sqlText(a.series)}, NULL, NULL, NULL, NULL, ${sqlNum(a.harga)}, true
WHERE NOT EXISTS (
  SELECT 1 FROM public.master_products m
  WHERE m.category = 'accessory' AND lower(m.series) = lower(${sqlText(a.series)}) AND m.deleted_at IS NULL
);`);
  }
  lines.push("");

  lines.push("-- ── Stok awal: gudang + tarik ke display ──");
  for (const a of accessories) {
    lines.push(`
DELETE FROM public.accessory_stock_ledger
WHERE notes LIKE '[seed excel]%' AND master_product_id = (
  SELECT id FROM public.master_products
  WHERE category = 'accessory' AND lower(series) = lower(${sqlText(a.series)}) AND deleted_at IS NULL
  ORDER BY created_at LIMIT 1
);`);

    if (a.total > 0) {
      lines.push(`
INSERT INTO public.accessory_stock_ledger
  (master_product_id, qty, movement_type, stock_area, transaction_date, notes, unit_price)
SELECT
  (SELECT id FROM public.master_products
   WHERE category = 'accessory' AND lower(series) = lower(${sqlText(a.series)}) AND deleted_at IS NULL
   ORDER BY created_at LIMIT 1),
  ${a.total}, 'purchase', 'gudang', ${sqlText(a.tgl)}::date, '[seed excel] stok gudang', ${sqlNum(a.harga)};`);
    }

    if (a.display > 0) {
      lines.push(`
INSERT INTO public.accessory_stock_ledger
  (master_product_id, qty, movement_type, stock_area, transaction_date, notes, unit_price)
SELECT
  (SELECT id FROM public.master_products
   WHERE category = 'accessory' AND lower(series) = lower(${sqlText(a.series)}) AND deleted_at IS NULL
   ORDER BY created_at LIMIT 1),
  ${-a.display}, 'display_restock', 'gudang', ${sqlText(a.tgl)}::date, '[seed excel] tarik ke display', NULL;`);

      lines.push(`
INSERT INTO public.accessory_stock_ledger
  (master_product_id, qty, movement_type, stock_area, transaction_date, notes, unit_price)
SELECT
  (SELECT id FROM public.master_products
   WHERE category = 'accessory' AND lower(series) = lower(${sqlText(a.series)}) AND deleted_at IS NULL
   ORDER BY created_at LIMIT 1),
  ${a.display}, 'display_restock', 'display', ${sqlText(a.tgl)}::date, '[seed excel] tarik ke display', NULL;`);
    }
  }
  lines.push("");

  lines.push("-- ── Grade yang belum ada di legenda ──");
  const extraGrades = [...new Set(spareparts.map((s) => s.grade))].filter(
    (g) => !CANONICAL_GRADES.some((c) => c.toLowerCase() === g.toLowerCase())
  );
  for (const g of extraGrades) {
    lines.push(`
INSERT INTO public.service_sparepart_grades (grade, description, sort_order)
VALUES (${sqlText(g)}, NULL, 99)
ON CONFLICT (grade) DO NOTHING;`);
  }
  lines.push("");

  lines.push("-- ── Service sparepart ──");
  for (const s of spareparts) {
    lines.push(`
INSERT INTO public.service_spareparts (jenis, series, grade, stock_total, harga_jual, tgl_update_stok)
VALUES (${sqlText(s.jenis)}, ${sqlText(s.series)}, ${sqlText(s.grade)}, ${sqlNum(s.stock_total)}, ${sqlNum(s.harga)}, ${sqlText(s.tgl)}::date)
ON CONFLICT (jenis, series, grade) DO UPDATE SET
  stock_total = EXCLUDED.stock_total,
  harga_jual = EXCLUDED.harga_jual,
  tgl_update_stok = EXCLUDED.tgl_update_stok,
  updated_at = now();`);
  }
  lines.push("");
  lines.push("COMMIT;");
  return lines.join("\n");
}

// ── Runner ───────────────────────────────────────────────────────────────────
function dbContainer() {
  const names = execFileSync("docker", ["ps", "--format", "{{.Names}}"], { encoding: "utf8" })
    .split(/\r?\n/)
    .filter((n) => n.startsWith("supabase_db_"));
  if (!names.length) throw new Error("container DB Supabase tidak ditemukan (stack lokal belum jalan?)");
  return names[0];
}

const xlsxPath = resolveXlsx();
const wb = XLSX.readFile(xlsxPath);
console.log(`Sumber: ${xlsxPath}`);
console.log(`Sheets: ${wb.SheetNames.join(", ")}`);

const accessories = parseAccessories(readSheet(wb, "Aksesoris"));
const spareparts = parseSpareparts(readSheet(wb, "ServiceSparepart"));

console.log(`\nAksesoris terbaca: ${accessories.length} baris`);
accessories.forEach((a) =>
  console.log(
    `  - ${a.series} | display=${a.display} gudang=${a.gudang} total=${a.total}` +
    ` (sheet total=${a.totalSheet}${a.totalSheet !== a.total ? " << BEDA" : ""})` +
    ` | ${a.tgl} | Rp ${a.harga ?? "-"}`
  )
);
console.log(`\nServiceSparepart terbaca: ${spareparts.length} baris`);
spareparts.slice(0, 10).forEach((s) =>
  console.log(`  - [${s.jenis}] ${s.series} | grade=${s.grade} | stok=${s.stock_total} | ${s.tgl} | Rp ${s.harga ?? "-"}`)
);
if (spareparts.length > 10) console.log(`  ... (${spareparts.length - 10} baris lagi)`);

if (dumpOnly) {
  console.log("\n--dump selesai, tidak ada yang ditulis ke DB.");
  process.exit(0);
}

const sql = buildSql(accessories, spareparts);
const sqlPath = join(dataDir, "seed-local-stock.generated.sql");
mkdirSync(dataDir, { recursive: true });
writeFileSync(sqlPath, sql, "utf8");
console.log(`\nSQL dibuat: ${sqlPath}`);

const container = dbContainer();
const tmp = "/tmp/seed-local-stock.sql";
execFileSync("docker", ["cp", sqlPath, `${container}:${tmp}`]);
const out = execFileSync(
  "docker",
  ["exec", container, "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-f", tmp],
  { encoding: "utf8" }
);
console.log(out.trim() || "(tanpa output)");

const check = execFileSync(
  "docker",
  [
    "exec", container, "psql", "-U", "postgres", "-d", "postgres", "-t", "-A",
    "-c", "select 'aksesoris=' || (select count(*) from master_products where category='accessory') || ' sparepart=' || (select count(*) from service_spareparts) || ' display=' || (select coalesce(sum(qty_display),0) from accessory_stock_summary) || ' gudang=' || (select coalesce(sum(qty_gudang),0) from accessory_stock_summary)",
  ],
  { encoding: "utf8" }
);
console.log(`Selesai: ${check.trim()}`);
