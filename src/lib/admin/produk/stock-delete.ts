import { supabase } from "@/integrations/supabase/client";

/** Baris sentinel yang dikecualikan dari penghapusan massal. */
export const NIL_UUID = "00000000-0000-0000-0000-000000000000";

const DELETE_CHUNK = 200;
const LOCK_CHECK_CHUNK = 100;

/**
 * Unit yang tidak bisa dihapus karena tabel lain memegang FK RESTRICT ke
 * stock_units: transaksi, opname, dan klaim garansi (unit pengganti).
 * Unit seperti ini dipertahankan supaya riwayat tetap utuh.
 *
 * Tabel `warranty_claims.unit_id` memakai ON DELETE CASCADE, jadi klaim
 * ikut terhapus dan tidak menahan unit-nya.
 */
export async function fetchLockedUnitIds(): Promise<Set<string>> {
  const locked = new Set<string>();
  const collect = (rows: unknown, key: string) => {
    for (const row of (rows ?? []) as Record<string, string | null>[]) {
      if (row?.[key]) locked.add(row[key] as string);
    }
  };

  const [soldRes, scannedRes, snapshotRes, replacementRes] = await Promise.all([
    supabase.from("transaction_items").select("stock_unit_id").not("stock_unit_id", "is", null),
    supabase.from("opname_scanned_items").select("stock_unit_id").not("stock_unit_id", "is", null),
    supabase.from("opname_snapshot_items").select("stock_unit_id, unit_id"),
    // Kolom replacement_unit_id belum ada di schema lama — abaikan kalau 42703.
    supabase.from("warranty_claims").select("replacement_unit_id").not("replacement_unit_id", "is", null),
  ]);

  collect(soldRes.data, "stock_unit_id");
  collect(scannedRes.data, "stock_unit_id");
  collect(snapshotRes.data, "stock_unit_id");
  collect(snapshotRes.data, "unit_id");
  if (replacementRes.error?.code !== "42703") collect(replacementRes.data, "replacement_unit_id");

  // Referensi yang menunjuk unit yang sudah dihapus tidak boleh ikut dihitung.
  const existing = new Set<string>();
  const ids = [...locked];
  for (let i = 0; i < ids.length; i += LOCK_CHECK_CHUNK) {
    const chunk = ids.slice(i, i + LOCK_CHECK_CHUNK);
    const { data } = await supabase.from("stock_units").select("id").in("id", chunk);
    for (const row of (data ?? []) as { id: string }[]) existing.add(row.id);
  }
  return existing;
}

/** Hapus unit stok berdasarkan daftar id, per batch supaya tidak kena limit URL. */
export async function deleteStockUnitsById(ids: string[]): Promise<number> {
  let deleted = 0;
  for (let i = 0; i < ids.length; i += DELETE_CHUNK) {
    const chunk = ids.slice(i, i + DELETE_CHUNK);
    const { error, count } = await supabase
      .from("stock_units")
      .delete({ count: "exact" })
      .in("id", chunk);
    if (error) throw error;
    deleted += count ?? 0;
  }
  return deleted;
}
