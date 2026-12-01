// ── Shared constants & helpers for Master Data Produk ──────────────────────

export type ProductCategory = "iphone" | "ipad" | "accessory" | "macbook" | "watch" | "airpods";
export type WarrantyType = "resmi_bc" | "ibox" | "digimap" | "blibli";

/**
 * Warranty category for catalog grouping.
 * resmi_bc: Bea Cukai
 * resmi_indonesia: iBox, Digimap, Blibli
 */
export type WarrantyCategory = "resmi_bc" | "resmi_indonesia";

export const WARRANTY_CATEGORY_LABELS: Record<WarrantyCategory, string> = {
  resmi_bc: "Resmi BC (Bea Cukai)",
  resmi_indonesia: "Resmi Indonesia",
};

/** Map warranty_type ke warranty_category */
export const WARRANTY_TO_CATEGORY: Record<WarrantyType, WarrantyCategory> = {
  resmi_bc: "resmi_bc",
  ibox: "resmi_indonesia",
  digimap: "resmi_indonesia",
  blibli: "resmi_indonesia",
};

/** Sebaliknya: tipe garansi yang termasuk tiap kelompok */
export const WARRANTY_CATEGORY_TYPES: Record<WarrantyCategory, WarrantyType[]> = {
  resmi_bc: ["resmi_bc"],
  resmi_indonesia: ["ibox", "digimap", "blibli"],
};

export const CATEGORY_LABELS: Record<ProductCategory, string> = {
  iphone: "iPhone",
  ipad: "iPad",
  macbook: "MacBook",
  watch: "Apple Watch",
  airpods: "AirPods",
  accessory: "Aksesoris",
};

export const WARRANTY_LABELS: Record<WarrantyType, string> = {
  resmi_bc: "Resmi BC",
  ibox: "Resmi iBox",
  digimap: "Resmi Digimap",
  blibli: "Resmi Blibli",
};

export const WARRANTY_LABELS_LONG: Record<WarrantyType, string> = {
  resmi_bc: "Resmi Bea Cukai (BC)",
  ibox: "Resmi Indonesia (iBox)",
  digimap: "Resmi Indonesia (Digimap)",
  blibli: "Resmi Indonesia (Blibli)",
};

/**
 * Garansi yang dipakai otomatis untuk kategori yang tidak punya
 * varian garansi (iPad, MacBook, Watch, AirPods).
 */
export const FIXED_RESMI_WARRANTY: WarrantyType = "blibli";

export const STORAGE_OPTIONS = [16, 32, 64, 128, 256, 512, 1024, 2048];

export const WATCH_SIZE_OPTIONS = [38, 40, 41, 42, 44, 45, 46, 49];

/** Kategori yang warranty-nya selalu "Resmi" (tidak bisa diubah user) */
export const FIXED_RESMI_CATEGORIES: ProductCategory[] = ["ipad", "macbook", "watch", "airpods"];

/** Kategori yang memiliki atribut storage */
export const HAS_STORAGE_CATEGORIES: ProductCategory[] = ["iphone", "ipad", "macbook"];

/** Kategori yang memiliki atribut warna */
export const HAS_COLOR_CATEGORIES: ProductCategory[] = ["iphone", "ipad", "macbook", "watch"];

/** Kategori yang memiliki atribut ukuran (size_mm) */
export const HAS_SIZE_CATEGORIES: ProductCategory[] = ["watch"];

/** Kategori yang menggunakan IMEI (iPhone only — Ivalora tidak jual Android) */
export const IMEI_STOCK_CATEGORIES: ProductCategory[] = ["iphone"];

/** Kategori yang menggunakan Serial Number (iPad, MacBook, Watch, AirPods) */
export const SERIAL_STOCK_CATEGORIES: ProductCategory[] = ["ipad", "macbook", "watch", "airpods"];

/** Semua kategori unit-tracked (IMEI + Serial) — bukan aksesoris */
export const UNIT_TRACKED_CATEGORIES: ProductCategory[] = ["iphone", "ipad", "macbook", "watch", "airpods"];

export interface MasterProduct {
  id: string;
  category: ProductCategory;
  series: string;
  storage_gb: number | null;
  color: string | null;
  size_mm: number | null;
  warranty_type: WarrantyType | null;
  base_price: number | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  weight_gram: number | null;
}

/** Helper: format storage untuk tampilan */
export function formatStorage(gb: number | null): string {
  if (!gb) return "—";
  return gb >= 1024 ? `${gb / 1024} TB` : `${gb} GB`;
}

/** Helper: format ukuran Watch */
export function formatSize(mm: number | null): string {
  if (!mm) return "—";
  return `${mm}mm`;
}

/**
 * Label produk satu baris, mengikuti kolom Master Produk:
 * seri + storage + warna + tipe garansi.
 * Contoh: "iPhone 11 64 GB Black Resmi Bea Cukai (BC)".
 */
export function formatProductLabel(
  p: { series: string; storage_gb?: number | null; color?: string | null },
  warrantyLabel?: string | null,
): string {
  return [
    p.series,
    p.storage_gb ? formatStorage(p.storage_gb) : null,
    p.color || null,
    warrantyLabel || null,
  ]
    .filter(Boolean)
    .join(" ");
}
