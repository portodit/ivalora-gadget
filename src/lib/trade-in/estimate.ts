import { supabaseCustomer } from "@/integrations/supabase/customer-client";
import type { Json } from "@/integrations/supabase/types";

/**
 * Hasil hitungan harga trade-in. Cermin sheet 'Trade-In Simulator' pada
 * Simulator_Trade_In_Ivalora-3.xlsx, dihitung di database lewat RPC
 * `public.estimate_trade_in` supaya data harga tidak terbuka ke publik.
 */
export interface TradeInEstimate {
  status: string;
  kode: string;
  pesan: string;
  harga_dasar: number | null;
  pengurang_fisik: number;
  pengurang_baterai: number;
  pengurang_qc: number;
  pengurang_kelengkapan: number;
  total_pengurang: number;
  persen_pengurang: number;
  bonus_iva: number;
  bonus_tradein: number;
  estimasi: number | null;
  rentang_bawah: number | null;
  rentang_atas: number | null;
  rincian_qc: Record<string, number>;
}

export interface TradeInEstimateInput {
  seri: string;
  storage: string;
  tipe: "ibox" | "bc" | "inter";
  menyala: boolean;
  baterai_ori: boolean;
  bh: number;
  grade: string;
  box: boolean;
  charger: boolean;
  garansi: boolean;
  beli_di_ivalora: boolean;
  rencana_tukar_tukar: boolean;
  /** titik QC -> true berarti bermasalah */
  qc: Record<string, boolean>;
}

export async function estimateTradeIn(
  input: TradeInEstimateInput,
): Promise<TradeInEstimate | null> {
  const { data, error } = await supabaseCustomer.rpc("estimate_trade_in", {
    p_input: input as unknown as Json,
  });
  if (error) throw new Error(error.message);
  return (data as unknown as TradeInEstimate) ?? null;
}
