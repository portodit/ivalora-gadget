import { supabase } from "@/integrations/supabase/client";
import { formatStorage } from "@/lib/admin/produk/master-products";
import {
  normalisasiSeri,
  tipeHargaDariGaransi,
} from "@/lib/admin/produk/harga-produk";

/**
 * Setelah item Master Produk iPhone dibuat/diubah, barisnya langsung muncul di
 * halaman Harga Produk. Baris yang sudah ada (mis. dari sheet Harga Ambil) tidak
 * ditimpa — harga tetap memakai flyer, hanya baris baru yang ditambahkan.
 */
export async function sinkronHargaDariProduk(params: {
  series: string;
  storageGb: number | null;
  warrantyType: string | null;
}) {
  const { series, storageGb, warrantyType } = params;
  if (!series || !storageGb) return;

  const storage = formatStorage(storageGb);
  const tipe = tipeHargaDariGaransi(warrantyType);
  const key = normalisasiSeri(series);

  const { data: existing } = await supabase
    .from("trade_in_price_master")
    .select("seri")
    .limit(5000);
  const canonical =
    (existing ?? []).find((r) => normalisasiSeri(r.seri) === key)?.seri ?? series;

  await supabase.from("trade_in_price_master").upsert(
    { seri: canonical, storage, tipe, harga_jual: null, source: "master" },
    { onConflict: "seri,storage,tipe", ignoreDuplicates: true },
  );
}

/** Hapus baris harga asal master yang sudah tidak dipakai produk manapun. */
export async function hapusHargaYatim(params: {
  series: string;
  storageGb: number | null;
  warrantyType: string | null;
}) {
  const { series, storageGb, warrantyType } = params;
  if (!series || !storageGb) return;

  const storage = formatStorage(storageGb);
  const tipe = tipeHargaDariGaransi(warrantyType);
  const key = normalisasiSeri(series);

  const { data: dipakai } = await supabase
    .from("master_products")
    .select("series, storage_gb, warranty_type")
    .eq("category", "iphone")
    .is("deleted_at", null);

  const masihDipakai = (dipakai ?? []).some(
    (p) =>
      normalisasiSeri(p.series) === key &&
      p.storage_gb === storageGb &&
      tipeHargaDariGaransi(p.warranty_type) === tipe,
  );
  if (masihDipakai) return;

  const { data: rows } = await supabase
    .from("trade_in_price_master")
    .select("id, seri, storage, tipe")
    .eq("source", "master")
    .eq("storage", storage)
    .eq("tipe", tipe);
  const target = (rows ?? []).find((r) => normalisasiSeri(r.seri) === key);
  if (target) {
    await supabase.from("trade_in_price_master").delete().eq("id", target.id);
  }
}
