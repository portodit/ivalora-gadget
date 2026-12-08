export type PriceTipe = "ibox" | "bc";

export const TIPE_LABELS: Record<string, string> = {
  ibox: "Resmi IBOX",
  bc: "Resmi Bea Cukai",
};

export const TIPE_BADGE: Record<string, string> = {
  ibox: "bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-900/40 dark:text-blue-300 dark:border-blue-700",
  bc: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800/60 dark:text-slate-200 dark:border-slate-600",
};

export interface PriceMasterRow {
  id: string;
  seri: string;
  storage: string;
  tipe: string;
  harga_jual: number | null;
  trade_in_override: number | null;
  source: string;
  is_active: boolean;
  updated_at: string;
}

export interface TradeInParameter {
  key: string;
  value: number;
  label: string;
  description: string | null;
}

export const PARAM_KEYS = {
  rasio: "rasio_harga_trade_in",
  rentang: "rentang_tampil",
  batas: "batas_pengurang",
  bonusIva: "bonus_iva",
  bonusTradeIn: "bonus_tradein",
} as const;

export function formatRupiah(value: number | null | undefined) {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `Rp ${Math.round(value).toLocaleString("id-ID")}`;
}

export function formatRupiahPlain(value: number | null | undefined) {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return Math.round(value).toLocaleString("id-ID");
}

/** Harga trade-in = override manual bila ada, jika tidak harga jual x rasio global. */
export function hitungTradeIn(
  hargaJual: number | null,
  override: number | null,
  rasio: number,
): number | null {
  if (override !== null && override !== undefined) return Math.round(override);
  if (hargaJual === null || hargaJual === undefined) return null;
  return Math.round(hargaJual * rasio);
}

export function formatPersen(value: number) {
  return `${(value * 100).toLocaleString("id-ID", { maximumFractionDigits: 2 })}%`;
}

export const SOURCE_LABELS: Record<string, string> = {
  excel: "flyer",
  master: "master",
};

/** Tipe harga untuk master produk: resmi_bc -> 'bc', garansi resmi Indonesia lain -> 'ibox'. */
export function tipeHargaDariGaransi(warrantyType: string | null): "bc" | "ibox" {
  return warrantyType === "resmi_bc" ? "bc" : "ibox";
}

/** Normalisasi seri agar 'iPhone Xr' dan 'iPhone XR' dianggap sama. */
export function normalisasiSeri(seri: string) {
  return seri.toLowerCase().replace(/\s+/g, "");
}
