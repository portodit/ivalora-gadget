import { supabase } from "@/integrations/supabase/client";
import type { Database, Json } from "@/integrations/supabase/types";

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
  /** akun customer yang mengirim (kalau sudah login) */
  userId?: string | null;
}

export async function submitTradeInRequest({
  form,
  answers,
  issues,
  userId,
}: TradeInSubmitInput) {
  const battery = form.bh ? Number(form.bh) : null;

  const payload: Database["public"]["Tables"]["trade_in_requests"]["Insert"] = {
    customer_name: form.nama.trim(),
    customer_phone: form.wa.replace(/[\s-]/g, ""),
    customer_email: form.email.trim() || null,
    product_type: form.produk,
    purpose: form.tujuan || null,
    user_id: userId ?? null,
    warranty_type: form.tipe || null,
    model: form.seri,
    has_original_box: form.tipe === "id" ? form.dus === "ya" : null,
    imei1: form.imei1 || null,
    imei2: form.imei2 || null,
    icloud_status: form.icloud || null,
    battery_health: battery && battery >= 1 && battery <= 100 ? battery : null,
    notes: form.cat.trim() || null,
    answers: answers as Json,
    findings: issues.map((label) => ({ label })) as Json,
    finding_count: issues.length,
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
