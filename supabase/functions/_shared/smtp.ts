// Helper pengiriman email multi-profil SMTP.
//
// Profil diambil dari tabel smtp_profiles lewat RPC smtp_claim_profile() yang
// mengunci slot kuota secara atomik. Kalau satu profil gagal (mis. kuota Gmail
// habis), sistem otomatis coba profil berikutnya.
//
// Pola ini dipakai bersama oleh smtp-manage (kirim email dari UI) dan
// send-login-otp (kirim kode OTP).

import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

export interface SmtpProfile {
  id: string;
  label: string;
  email: string;
  host: string;
  port: number;
  use_tls: boolean;
  daily_limit: number;
  used_count: number;
  window_started_at: string | null;
  window_minutes: number;
  cooldown_until: string | null;
  priority: number;
  is_active: boolean;
  status: "active" | "limited" | "error";
  last_used_at: string | null;
  last_error: string | null;
}

export interface SendOutcome {
  ok: boolean;
  /** true = tidak ada profil SMTP yang bisa dipakai (mis. belum dikonfigurasi). */
  skipped?: boolean;
  error?: string;
  /** true = penyebab kegagalan adalah kuota pengirim yang habis. */
  limitHit?: boolean;
  profileLabel?: string | null;
  attempts: number;
}

export interface SendRequest {
  supabase: SupabaseClient;
  to: string;
  subject: string;
  html: string;
  fromName?: string;
  /** Berapa profil yang boleh dicoba sebelum menyerah. */
  maxAttempts?: number;
}

// Pola error yang menandai kuota akun sudah habis (Gmail 4.7.28 / 5.7.28).
const QUOTA_PATTERNS = [
  /daily sending limit/i,
  /sending quota/i,
  /quota exceeded/i,
  /exceeded the daily/i,
  /daily limit/i,
  /too many messages/i,
  /4\.7\.28/i,
  /5\.7\.28/i,
];

export function isQuotaError(message: string): boolean {
  return QUOTA_PATTERNS.some((pattern) => pattern.test(message));
}

async function report(
  supabase: SupabaseClient,
  profileId: string,
  success: boolean,
  error: string | null,
  limitHit: boolean,
) {
  const { error: rpcError } = await supabase.rpc("smtp_report_result", {
    p_profile_id: profileId,
    p_success: success,
    p_error: error,
    p_limit_hit: limitHit,
  });
  if (rpcError) console.error("[smtp] gagal melaporkan hasil:", rpcError.message);
}

export async function logSend(
  supabase: SupabaseClient,
  profileId: string | null,
  profileLabel: string | null,
  recipient: string,
  subject: string,
  status: "sent" | "failed" | "skipped",
  error: string | null,
) {
  const { error: rpcError } = await supabase.rpc("smtp_log_send", {
    p_profile_id: profileId,
    p_profile_label: profileLabel,
    p_recipient: recipient,
    p_subject: subject,
    p_status: status,
    p_error: error,
  });
  if (rpcError) console.error("[smtp] gagal menulis log:", rpcError.message);
}

/** Kirim satu email lewat satu profil. Melempar Error kalau gagal. */
export async function deliverViaProfile(
  profile: SmtpProfile,
  appPassword: string,
  request: { to: string; subject: string; html: string; fromName: string },
): Promise<void> {
  const { SMTPClient } = await import("https://deno.land/x/denomailer@1.6.0/mod.ts");

  const client = new SMTPClient({
    connection: {
      hostname: profile.host,
      port: profile.port,
      // denomailer: tls=true = implicit TLS (port 465), tls=false = STARTTLS.
      tls: profile.port === 465 ? profile.use_tls : false,
      auth: { username: profile.email, password: appPassword },
    },
  });

  try {
    await client.send({
      from: `${request.fromName} <${profile.email}>`,
      to: request.to,
      subject: request.subject,
      html: request.html,
    });
  } finally {
    await client.close();
  }
}

/**
 * Kirim email dengan failover antar profil.
 *
 * Urutan: ambil profil paling prioritas yang masih punya kuota → coba kirim →
 * kalau gagal, laporkan hasilnya ke DB dan coba profil berikutnya. Profil yang
 * kuartanya habis ditandai 'limited' sehingga tidak dipakai lagi sampai jendela
 * kuotanya terisi.
 */
export async function sendWithFailover(request: SendRequest): Promise<SendOutcome> {
  const { supabase, to, subject, html } = request;
  const fromName = request.fromName ?? "Ivalora Gadget";
  const maxAttempts = request.maxAttempts ?? 5;

  let lastError = "";
  let limitHit = false;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const { data, error: claimError } = await supabase.rpc("smtp_claim_profile");
    if (claimError) {
      return {
        ok: false,
        error: `Gagal mengambil profil SMTP: ${claimError.message}`,
        attempts: attempt,
      };
    }

    const profile = (data ?? null) as SmtpProfile | null;
    if (!profile) {
      // Semua profil sudah dipakai / kena limit / error.
      return {
        ok: false,
        skipped: true,
        error: lastError || "Tidak ada profil SMTP aktif yang punya kuota tersisa",
        limitHit,
        attempts: attempt,
      };
    }

    const { data: credential, error: credentialError } = await supabase
      .from("smtp_credentials")
      .select("app_password")
      .eq("profile_id", profile.id)
      .maybeSingle();

    if (credentialError) {
      console.error("[smtp] gagal membaca kredensial:", credentialError.message);
    }

    if (!credential?.app_password) {
      lastError = `App password belum diisi untuk profil "${profile.label}"`;
      await report(supabase, profile.id, false, lastError, false);
      await logSend(supabase, profile.id, profile.label, to, subject, "failed", lastError);
      continue;
    }

    try {
      await deliverViaProfile(profile, credential.app_password, { to, subject, html, fromName });
      await report(supabase, profile.id, true, null, false);
      await logSend(supabase, profile.id, profile.label, to, subject, "sent", null);
      console.log(`[smtp] email terkirim lewat profil "${profile.label}" ke ${to}`);
      return { ok: true, profileLabel: profile.label, attempts: attempt + 1 };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const quota = isQuotaError(message);
      lastError = message;
      limitHit = quota || limitHit;

      await report(supabase, profile.id, false, message, quota);
      await logSend(supabase, profile.id, profile.label, to, subject, "failed", message);
      console.warn(`[smtp] profil "${profile.label}" gagal: ${message}`);
    }
  }

  return {
    ok: false,
    error: lastError || "Semua profil SMTP gagal mengirim email",
    limitHit,
    attempts: maxAttempts,
  };
}
