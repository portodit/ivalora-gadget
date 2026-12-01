const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const TASYA_ENDPOINT = "https://tasya-oneweb.beacukai.go.id/query";
/** Jeda antar request agar tidak membanjiri server Bea Cukai. */
const REQUEST_DELAY_MS = 500;

type Status = "registered" | "not_registered" | "invalid" | "error";

interface Result {
  imei: string;
  status: Status;
  registeredAt: string | null;
  message: string;
}

/** IMEI Bea Cukai selalu 15 digit dan lolos algoritma Luhn. */
function isValidImei(value: string): boolean {
  if (!/^\d{15}$/.test(value)) return false;
  let total = 0;
  for (let i = 14; i >= 0; i--) {
    let digit = Number(value[i]);
    if ((14 - i) % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    total += digit;
  }
  return total % 10 === 0;
}

/** Satu IMEI ke Tasya AI: "Data IMEI ... pada tanggal ..." = terdaftar di CEIR. */
async function queryTasya(imei: string): Promise<Result> {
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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  let imeis: string[] = [];
  try {
    const body = await req.json();
    if (Array.isArray(body?.imeis)) imeis = body.imeis.map((v: unknown) => String(v ?? "").trim());
  } catch {
    imeis = [];
  }
  imeis = [...new Set(imeis.filter(Boolean))].slice(0, 50);

  const results: Result[] = [];
  for (let i = 0; i < imeis.length; i++) {
    const imei = imeis[i];
    if (!isValidImei(imei)) {
      results.push({
        imei,
        status: "invalid",
        registeredAt: null,
        message: !/^\d{15}$/.test(imei) ? "IMEI harus 15 digit angka" : "IMEI gagal validasi Luhn",
      });
      continue;
    }
    results.push(await queryTasya(imei));
    if (i < imeis.length - 1) await new Promise((r) => setTimeout(r, REQUEST_DELAY_MS));
  }

  return new Response(JSON.stringify({ results }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
