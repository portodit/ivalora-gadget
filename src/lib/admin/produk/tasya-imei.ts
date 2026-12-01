/** Registrasi IMEI Bea Cukai — dicek ke database CEIR lewat Tasya AI (DJBC). */
import { supabase } from "@/integrations/supabase/client";

const TASYA_ENDPOINT = "https://tasya-oneweb.beacukai.go.id/query";
/** Jeda antar request agar tidak membanjiri server Bea Cukai. */
const REQUEST_DELAY_MS = 500;

/** Status hasil pengecekan IMEI di database CEIR Bea Cukai. */
export type BcImeiStatus = "registered" | "not_registered" | "invalid" | "error";

export interface BcImeiResult {
  imei: string;
  status: BcImeiStatus;
  /** Timestamp registrasi CEIR (ISO) bila IMEI ditemukan. */
  registeredAt: string | null;
  message: string;
  /** "manual" = dikonfirmasi admin/officer, bukan dari balasan Tasya API. */
  source?: "api" | "manual";
}

/**
 * IMEI Bea Cukai selalu 15 digit dan lolos algoritma Luhn.
 * Tasya AI tidak memvalidasi format, jadi pengecekan ini dilakukan di sisi klien.
 */
export function isValidBcImei(value: string): boolean {
  const s = value.trim();
  if (!/^\d{15}$/.test(s)) return false;
  let total = 0;
  for (let i = 14; i >= 0; i--) {
    let digit = Number(s[i]);
    // digit check (paling kanan) tidak dikalikan dua
    if ((14 - i) % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    total += digit;
  }
  return total % 10 === 0;
}

/** Satu IMEI ke Tasya AI: "Data IMEI ... pada tanggal ..." = terdaftar di CEIR. */
async function queryTasya(imei: string): Promise<BcImeiResult> {
  let lastError = "Gagal menghubungi Tasya AI";
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(TASYA_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" },
        body: new URLSearchParams({ txtQuery: `Cek IMEI ${imei}` }).toString(),
      });
      const text = await res.text();
      const dateMatch = text.match(/tanggal\s*"([^"]+)"/i);
      if (dateMatch) {
        return {
          imei,
          status: "registered",
          registeredAt: dateMatch[1],
          message: "Data IMEI telah dikirim ke database CEIR Kementerian Perindustrian",
        };
      }
      return {
        imei,
        status: "not_registered",
        registeredAt: null,
        message: text.replace(/<br\s*\/?>/gi, " ").replace(/\s+/g, " ").trim().slice(0, 200),
      };
    } catch (e) {
      lastError = (e as Error)?.message ?? lastError;
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  return { imei, status: "error", registeredAt: null, message: lastError };
}

/** Cek lewat edge function (server-side, jalur utama). */
async function queryViaEdgeFunction(imeis: string[]): Promise<BcImeiResult[]> {
  const { data, error } = await supabase.functions.invoke("check-imei-bc", {
    body: { imeis },
  });
  if (error) throw new Error(error.message);
  const results = (data as { results?: BcImeiResult[] } | null)?.results;
  if (!Array.isArray(results)) throw new Error("Respons edge function tidak valid");
  return results;
}

/**
 * Cek daftar IMEI ke database CEIR Bea Cukai.
 * IMEI yang format/Luhn-nya tidak valid tidak dikirim ke server.
 */
export async function checkBcImeis(imeis: string[]): Promise<BcImeiResult[]> {
  const unique = [...new Set(imeis.map((v) => v.trim()).filter(Boolean))];
  const results: BcImeiResult[] = [];
  const toCheck: string[] = [];

  for (const imei of unique) {
    if (!/^\d{15}$/.test(imei)) {
      results.push({
        imei,
        status: "invalid",
        registeredAt: null,
        message: "IMEI harus 15 digit angka",
      });
    } else if (!isValidBcImei(imei)) {
      results.push({
        imei,
        status: "invalid",
        registeredAt: null,
        message: "IMEI gagal validasi Luhn",
      });
    } else {
      toCheck.push(imei);
    }
  }

  if (toCheck.length === 0) return results;

  try {
    results.push(...(await queryViaEdgeFunction(toCheck)));
  } catch {
    // Edge function belum terpasang / tidak terjangkau → langsung ke Tasya dari browser.
    for (let i = 0; i < toCheck.length; i++) {
      results.push(await queryTasya(toCheck[i]));
      if (i < toCheck.length - 1) {
        await new Promise((r) => setTimeout(r, REQUEST_DELAY_MS));
      }
    }
  }

  return results;
}

/** Tanggal registrasi CEIR → format singkat "07 Okt 2026". */
export function formatRegisteredAt(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
}
