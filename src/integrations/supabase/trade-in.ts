import { supabase } from "@/integrations/supabase/client";
import type { Database, Json } from "@/integrations/supabase/types";
import type { TradeInEstimate } from "@/lib/trade-in/estimate";

export type TradeInRequestStatus =
  | "pending"
  | "in_review"
  | "contacted"
  | "approved"
  | "rejected"
  | "cancelled";

export interface TradeInSubmitInput {
  form: {
    nama: string;
    email: string;
    wa: string;
    tujuan: string;
    produk: string;
    tipe: string;
    seri: string;
    dus: string;
    charger: string;
    garansi: string;
    menyala: string;
    bateraiOri: string;
    grade: string;
    imeiStatus: string;
    beliIvalora: string;
    imei1: string;
    imei2: string;
    icloud: string;
    bh: string;
    cat: string;
  };
  /** jawaban checklist: nilai string untuk radio, array untuk multi-select */
  answers: Record<string, string | string[]>;
  /** ringkasan temuan (butir selain normal) */
  issues: string[];
  /** hasil hitungan harga dari RPC estimate_trade_in */
  estimate?: TradeInEstimate | null;
  /** akun customer yang mengirim (kalau sudah login) */
  userId?: string | null;
}

/** Ubah "ya"/"tidak" jadi boolean untuk kolom DB; string lain jadi null. */
function yaTidak(value: string): boolean | null {
  if (value === "ya") return true;
  if (value === "tidak") return false;
  return null;
}

export async function submitTradeInRequest({
  form,
  answers,
  issues,
  estimate,
  userId,
}: TradeInSubmitInput) {
  const battery = form.bh ? Number(form.bh) : null;
  const round = (value: number | null | undefined) =>
    value === null || value === undefined ? null : Math.round(value);

  const payload: Database["public"]["Tables"]["trade_in_requests"]["Insert"] = {
    customer_name: form.nama.trim(),
    customer_phone: form.wa.replace(/[\s-]/g, ""),
    customer_email: form.email.trim() || null,
    product_type: form.produk,
    purpose: form.tujuan || null,
    user_id: userId ?? null,
    warranty_type: form.tipe || null,
    model: form.seri,
    has_original_box: yaTidak(form.dus),
    has_original_charger: yaTidak(form.charger),
    warranty_active: yaTidak(form.garansi),
    device_turns_on: yaTidak(form.menyala),
    battery_is_original: yaTidak(form.bateraiOri),
    bought_at_ivalora: yaTidak(form.beliIvalora),
    physical_grade: form.grade || null,
    imei1: form.imei1 || null,
    imei2: form.imei2 || null,
    icloud_status: form.icloud || null,
    battery_health: battery && battery >= 1 && battery <= 100 ? battery : null,
    notes: form.cat.trim() || null,
    answers: answers as Json,
    findings: issues.map((label) => ({ label })) as Json,
    finding_count: issues.length,
    estimate_status: estimate?.status ?? null,
    estimate_amount: round(estimate?.estimasi),
    estimate_range_low: round(estimate?.rentang_bawah),
    estimate_range_high: round(estimate?.rentang_atas),
    estimate_detail: estimate ? (estimate as unknown as Json) : null,
    status: "pending",
  };

  // Tanpa .select(): PostgREST memakai INSERT ... RETURNING, dan RLS akan
  // ikut memeriksa policy SELECT yang memang tidak diberikan untuk anon.
  const { error } = await supabase.from("trade_in_requests").insert(payload);

  if (error) {
    throw new Error(
      error.message === "Row-level security policy violation"
        ? "Permintaan belum bisa disimpan. Coba lagi sebentar."
        : error.message,
    );
  }

  return { id: null, created_at: new Date().toISOString() };
}

export async function updateTradeInRequestStatus(
  id: string,
  status: TradeInRequestStatus,
) {
  const { error } = await supabase
    .from("trade_in_requests")
    .update({ status })
    .eq("id", id);

  if (error) throw new Error(error.message);
}

export async function listTradeInRequests(status?: TradeInRequestStatus) {
  let query = supabase
    .from("trade_in_requests")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);

  if (status) query = query.eq("status", status);

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data ?? [];
}
