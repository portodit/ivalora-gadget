/**
 * TEST: Verifikasi sistem import project berjalan dengan benar
 * Menggunakan kode project persis: importStockFromCSV dari ai-import.ts
 * + XLSX library yang sama dengan ImportStockModal.tsx
 */

// Polyfill browser APIs sebelum import supabase
// @ts-ignore
globalThis.localStorage = {
  _store: {} as Record<string, string>,
  getItem(k: string) { return (this._store as any)[k] ?? null; },
  setItem(k: string, v: string) { (this._store as any)[k] = v; },
  removeItem(k: string) { delete (this._store as any)[k]; },
  clear() { this._store = {}; },
};
// @ts-ignore
globalThis.window = globalThis;

import * as XLSX from "xlsx";
import * as fs from "fs";

// Dynamic import agar polyfill terpasang dulu
const { importStockFromCSV } = await import("@/lib/admin/produk/ai-import");
const { supabase } = await import("@/integrations/supabase/client");

const XLSX_PATH = "C:/Users/USER/Downloads/Database stok utama (1).xlsx";
const BRANCH_ID = "f9c66fcb-841f-4966-9afb-5fdbb1513d27";
const ADMIN_EMAIL = "bliaditdev@gmail.com";
const ADMIN_PASS  = "admin123";

async function deleteAllStock() {
  console.log("Menghapus semua stock_units...");
  const { error } = await supabase
    .from("stock_units")
    .delete()
    .neq("id", "00000000-0000-0000-0000-000000000000");
  if (error) throw new Error(`Delete failed: ${error.message}`);

  const { count } = await supabase
    .from("stock_units")
    .select("*", { count: "exact", head: true });
  console.log(`  Sisa setelah delete: ${count}`);
}

async function testImportSheet(
  wb: XLSX.WorkBook,
  sheetName: string,
  importType: "imei" | "serial_number" | "qty"
) {
  console.log(`\nTest sheet: "${sheetName}" (type: ${importType})`);

  // Konversi persis seperti ImportStockModal.tsx line 118
  const ws = wb.Sheets[sheetName];
  const csv = XLSX.utils.sheet_to_csv(ws, { blankrows: false });

  const lines = csv.trim().split("\n");
  console.log(`  Rows di CSV: ${lines.length - 1}`);
  console.log(`  Header    : ${lines[0]}`);
  console.log(`  Baris 2   : ${lines[1]}`);
  console.log(`  Baris 3   : ${lines[2]}`);

  const result = await importStockFromCSV({
    csv,
    branch_id: BRANCH_ID,
    import_type: importType,
    delete_existing: false,
    create_new_labels: true,
    onProgress: (pct: number) => process.stdout.write(`\r  Progress: ${pct}%   `),
  });

  console.log(`\n  Imported          : ${result.imported}`);
  console.log(`  Produk baru dibuat: ${result.new_products_created}`);
  console.log(`  Duplikat skip     : ${result.duplicates_merged}`);
  if (result.errors.length > 0) {
    console.log(`  Errors (${result.errors.length}):`);
    result.errors.slice(0, 5).forEach((e: string) => console.log(`    ${e}`));
  }
  return result;
}

async function verifyDB() {
  console.log("\nVerifikasi data di DB:");

  const { count: total } = await supabase
    .from("stock_units").select("*", { count: "exact", head: true });
  const { count: available } = await supabase
    .from("stock_units").select("*", { count: "exact", head: true })
    .eq("stock_status", "available");
  const { count: sold } = await supabase
    .from("stock_units").select("*", { count: "exact", head: true })
    .eq("stock_status", "sold");

  console.log(`  Total    : ${total}`);
  console.log(`  Tersedia : ${available}`);
  console.log(`  Terjual  : ${sold}`);

  const { data: soldSamples } = await supabase
    .from("stock_units").select("imei, stock_status, sold_at")
    .eq("stock_status", "sold").limit(3);
  console.log(`\n  Sample SOLD:`);
  soldSamples?.forEach((u: any) => console.log(`    IMEI ${u.imei} | sold_at: ${u.sold_at}`));

  const { data: availSamples } = await supabase
    .from("stock_units").select("imei, stock_status")
    .eq("stock_status", "available").limit(3);
  console.log(`\n  Sample AVAILABLE:`);
  availSamples?.forEach((u: any) => console.log(`    IMEI ${u.imei} | status: ${u.stock_status}`));

  return { total, available, sold };
}

async function main() {
  console.log("=".repeat(55));
  console.log("TEST: Sistem Import Project IVALORA");
  console.log("=".repeat(55));

  // Login sebagai admin agar RLS tidak memblokir
  console.log(`\nLogin sebagai ${ADMIN_EMAIL}...`);
  const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
    email: ADMIN_EMAIL,
    password: ADMIN_PASS,
  });
  if (authError) throw new Error(`Login failed: ${authError.message}`);
  console.log(`  Login berhasil: ${authData.user?.email}`);

  await deleteAllStock();

  console.log(`\nBaca file xlsx...`);
  const fileBuffer = fs.readFileSync(XLSX_PATH);
  const wb = XLSX.read(fileBuffer, { type: "buffer" });
  console.log(`  Sheets: ${wb.SheetNames.join(", ")}`);

  await testImportSheet(wb, "iphone", "imei");
  await testImportSheet(wb, "Akseoris", "qty");

  const { total, available, sold } = await verifyDB();

  console.log("\n" + "=".repeat(55));
  console.log("VERDICT:");
  const okAvailable = (available ?? 0) <= 40;
  const okSold      = (sold ?? 0) >= 290;
  console.log(`  Tersedia ${available} (expected <=40) : ${okAvailable ? "BENAR" : "SALAH"}`);
  console.log(`  Terjual  ${sold} (expected >=290): ${okSold ? "BENAR" : "SALAH"}`);
  console.log(`\n  => Sistem import project: ${okAvailable && okSold ? "BERFUNGSI BENAR" : "ADA MASALAH"}`);
  console.log("=".repeat(55));
}

main().catch(console.error);
