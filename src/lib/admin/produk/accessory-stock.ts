import { supabase } from "@/integrations/supabase/client";

/**
 * Stok aksesoris dipisah dua bucket: display (toko) dan gudang.
 * Penjualan selalu mengurangi display dulu; display bertambah dengan menarik dari gudang.
 * Semua mutasi lewat RPC database agar display & gudang sinkron dan aman dari race.
 */

export type StockArea = "display" | "gudang";

export interface AccessoryStockPosition {
  qty_display: number;
  qty_gudang: number;
}

export async function addStockToGudang(params: {
  masterProductId: string;
  qty: number;
  unitPrice?: number | null;
  supplierId?: string | null;
  notes?: string | null;
  transactionDate?: string;
}): Promise<AccessoryStockPosition> {
  const { data, error } = await supabase.rpc("add_accessory_stock", {
    p_master_product_id: params.masterProductId,
    p_qty: params.qty,
    p_unit_price: params.unitPrice ?? undefined,
    p_supplier_id: params.supplierId ?? undefined,
    p_notes: params.notes ?? undefined,
    p_transaction_date: params.transactionDate ?? today(),
  });
  if (error) throw error;
  return data?.[0] ?? { qty_display: 0, qty_gudang: 0 };
}

export async function moveToDisplay(params: {
  masterProductId: string;
  qty: number;
  notes?: string | null;
  transactionDate?: string;
}): Promise<AccessoryStockPosition> {
  const { data, error } = await supabase.rpc("move_accessory_to_display", {
    p_master_product_id: params.masterProductId,
    p_qty: params.qty,
    p_notes: params.notes ?? undefined,
    p_transaction_date: params.transactionDate ?? today(),
  });
  if (error) throw error;
  return data?.[0] ?? { qty_display: 0, qty_gudang: 0 };
}

export async function deductStock(params: {
  masterProductId: string;
  qty: number;
  movementType: "direct_sale" | "bonus_sale";
  referenceId?: string | null;
  unitPrice?: number | null;
  notes?: string | null;
  transactionDate?: string;
}): Promise<AccessoryStockPosition> {
  const { data, error } = await supabase.rpc("deduct_accessory_stock", {
    p_master_product_id: params.masterProductId,
    p_qty: params.qty,
    p_movement_type: params.movementType,
    p_reference_id: params.referenceId ?? undefined,
    p_unit_price: params.unitPrice ?? undefined,
    p_notes: params.notes ?? undefined,
    p_transaction_date: params.transactionDate ?? today(),
  });
  if (error) throw error;
  return data?.[0] ?? { qty_display: 0, qty_gudang: 0 };
}

export async function restoreStock(params: {
  referenceId: string;
  transactionDate?: string;
}): Promise<number> {
  const { data, error } = await supabase.rpc("restore_accessory_stock", {
    p_reference_id: params.referenceId,
    p_transaction_date: params.transactionDate ?? today(),
  });
  if (error) throw error;
  return data ?? 0;
}

/**
 * Cek ketersediaan stok aksesoris sebelum transaksi dibuat, supaya tidak ada
 * transaksi setengah jadi kalau ternyata display + gudang tidak cukup.
 */
export async function assertAccessoryStockAvailable(
  needed: { id: string; qty: number }[]
): Promise<void> {
  if (!needed.length) return;
  const ids = [...new Set(needed.map((n) => n.id))];
  const { data, error } = await supabase
    .from("accessory_stock_summary")
    .select("master_product_id, name, qty_remaining")
    .in("master_product_id", ids);
  if (error) throw error;

  const rows = new Map<string, { name: string | null; qty_remaining: number | null }>();
  for (const r of data ?? []) {
    if (!r.master_product_id) continue;
    rows.set(r.master_product_id, { name: r.name, qty_remaining: r.qty_remaining });
  }
  const totalNeeded = new Map<string, number>();
  for (const n of needed) totalNeeded.set(n.id, (totalNeeded.get(n.id) ?? 0) + n.qty);

  for (const [id, qty] of totalNeeded) {
    const row = rows.get(id);
    const available = row?.qty_remaining ?? 0;
    if (available < qty) {
      throw new Error(
        `Stok ${row?.name ?? "aksesoris"} tidak cukup — tersedia ${available} unit, dibutuhkan ${qty} unit.`
      );
    }
  }
}

export function today(): string {
  return new Date().toISOString().split("T")[0];
}
