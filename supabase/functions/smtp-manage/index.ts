// Manajemen profil SMTP untuk halaman /admin/pengaturan.
//
// Semua operasi lewat edge function ini (bukan langsung dari browser) supaya
// app password tidak pernah terekspos ke sisi klien, dan kuota tidak bisa
// dimanipulasi dari luar.
//
// Actions: list | create | update | delete | reset_usage | test_send

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { deliverViaProfile, isQuotaError, logSend, type SmtpProfile } from "../_shared/smtp.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const ADMIN_ROLES = ["super_admin", "admin_branch"];

function jsonResp(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResp({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, serviceKey);

  // ── Otorisasi: hanya admin yang boleh mengelola kredensial SMTP ──────────
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return jsonResp({ error: "Unauthorized" }, 401);

  const { data: userData, error: userError } = await supabase.auth.getUser(
    authHeader.replace("Bearer ", ""),
  );
  if (userError || !userData?.user) return jsonResp({ error: "Unauthorized" }, 401);

  const { data: roleRows } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userData.user.id);
  const roles = (roleRows ?? []).map((row) => row.role as string);
  if (!roles.some((role) => ADMIN_ROLES.includes(role))) {
    return jsonResp({ error: "Forbidden: hanya admin yang boleh mengelola SMTP" }, 403);
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return jsonResp({ error: "Invalid JSON" }, 400);
  }

  const action = body.action as string;

  try {
    switch (action) {
      case "list":
        return jsonResp(await listProfiles(supabase));
      case "create":
        return jsonResp(await createProfile(supabase, body), 201);
      case "update":
        return jsonResp(await updateProfile(supabase, body));
      case "delete":
        return jsonResp(await deleteProfile(supabase, body));
      case "reset_usage":
        return jsonResp(await resetUsage(supabase, body));
      case "test_send":
        return jsonResp(await testSend(supabase, body));
      default:
        return jsonResp({ error: `Unknown action: ${action}` }, 400);
    }
  } catch (error) {
    console.error(`[smtp-manage] error pada action=${action}:`, error);
    return jsonResp({ error: (error as Error).message }, 500);
  }
});

// ─────────────────────────────────────────────────────────────
// list — profil + riwayat pengiriman terakhir
// ─────────────────────────────────────────────────────────────
async function listProfiles(supabase: ReturnType<typeof createClient>) {
  const { data: profiles, error } = await supabase
    .from("smtp_profiles")
    .select("*")
    .order("priority", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);

  const { data: credentials } = await supabase
    .from("smtp_credentials")
    .select("profile_id");
  const withPassword = new Set((credentials ?? []).map((row) => row.profile_id as string));

  const { data: logs } = await supabase
    .from("smtp_send_logs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(30);

  // App password tidak pernah dikembalikan, hanya penanda apakah profil punya password.
  const sanitized = (profiles ?? []).map((profile) => {
    const { ...rest } = profile as SmtpProfile & Record<string, unknown>;
    return { ...rest, has_password: withPassword.has(profile.id) };
  });

  return { profiles: sanitized, logs: logs ?? [] };
}

// ─────────────────────────────────────────────────────────────
// create — profil baru + app password
// ─────────────────────────────────────────────────────────────
async function createProfile(supabase: ReturnType<typeof createClient>, body: Record<string, unknown>) {
  const label = String(body.label ?? "").trim();
  const email = String(body.email ?? "").trim();
  const appPassword = String(body.app_password ?? "").trim();

  if (!label) throw new Error("Nama profil tidak boleh kosong");
  if (!email) throw new Error("Alamat email tidak boleh kosong");
  if (!appPassword) throw new Error("App password tidak boleh kosong");

  const { data: profile, error } = await supabase
    .from("smtp_profiles")
    .insert({
      label,
      email,
      host: String(body.host ?? "smtp.gmail.com").trim(),
      port: Number(body.port ?? 465),
      use_tls: body.use_tls !== false,
      daily_limit: Number(body.daily_limit ?? 500),
      window_minutes: Number(body.window_minutes ?? 1440),
      priority: Number(body.priority ?? 0),
      notes: body.notes ? String(body.notes).trim() : null,
    })
    .select()
    .single();
  if (error) throw new Error(error.message);

  const { error: credentialError } = await supabase.from("smtp_credentials").insert({
    profile_id: profile.id,
    app_password: appPassword,
  });
  if (credentialError) {
    // Jangan tinggalkan profil tanpa kredensial.
    await supabase.from("smtp_profiles").delete().eq("id", profile.id);
    throw new Error(credentialError.message);
  }

  return { profile };
}

// ─────────────────────────────────────────────────────────────
// update — ubah profil, app password opsional
// ─────────────────────────────────────────────────────────────
async function updateProfile(supabase: ReturnType<typeof createClient>, body: Record<string, unknown>) {
  const id = String(body.id ?? "");
  if (!id) throw new Error("id profil tidak boleh kosong");

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (body.label !== undefined) patch.label = String(body.label).trim();
  if (body.email !== undefined) patch.email = String(body.email).trim();
  if (body.host !== undefined) patch.host = String(body.host).trim();
  if (body.port !== undefined) patch.port = Number(body.port);
  if (body.use_tls !== undefined) patch.use_tls = Boolean(body.use_tls);
  if (body.daily_limit !== undefined) patch.daily_limit = Number(body.daily_limit);
  if (body.window_minutes !== undefined) patch.window_minutes = Number(body.window_minutes);
  if (body.priority !== undefined) patch.priority = Number(body.priority);
  if (body.is_active !== undefined) patch.is_active = Boolean(body.is_active);
  if (body.notes !== undefined) patch.notes = body.notes ? String(body.notes).trim() : null;

  const { data: profile, error } = await supabase
    .from("smtp_profiles")
    .update(patch)
    .eq("id", id)
    .select()
    .single();
  if (error) throw new Error(error.message);

  const appPassword = String(body.app_password ?? "").trim();
  if (appPassword) {
    const { error: credentialError } = await supabase
      .from("smtp_credentials")
      .upsert({ profile_id: id, app_password: appPassword, updated_at: new Date().toISOString() });
    if (credentialError) throw new Error(credentialError.message);
  }

  return { profile };
}

// ─────────────────────────────────────────────────────────────
// delete — profil + kredensial (kredensial ikut terhapus via cascade)
// ─────────────────────────────────────────────────────────────
async function deleteProfile(supabase: ReturnType<typeof createClient>, body: Record<string, unknown>) {
  const id = String(body.id ?? "");
  if (!id) throw new Error("id profil tidak boleh kosong");

  const { error } = await supabase.from("smtp_profiles").delete().eq("id", id);
  if (error) throw new Error(error.message);
  return { ok: true };
}

// ─────────────────────────────────────────────────────────────
// reset_usage — kosongkan counter pemakaian profil
// ─────────────────────────────────────────────────────────────
async function resetUsage(supabase: ReturnType<typeof createClient>, body: Record<string, unknown>) {
  const id = String(body.id ?? "");
  if (!id) throw new Error("id profil tidak boleh kosong");

  const { error } = await supabase.rpc("smtp_reset_usage", { p_profile_id: id });
  if (error) throw new Error(error.message);
  return { ok: true };
}

// ─────────────────────────────────────────────────────────────
// test_send — kirim email uji lewat satu profil tertentu
//
// Tidak memakai kuota profil, tapi tetap dicatat di riwayat.
// ─────────────────────────────────────────────────────────────
async function testSend(supabase: ReturnType<typeof createClient>, body: Record<string, unknown>) {
  const id = String(body.id ?? "");
  const recipient = String(body.recipient ?? "").trim();
  if (!id) throw new Error("id profil tidak boleh kosong");
  if (!recipient) throw new Error("Alamat email tujuan tidak boleh kosong");

  const { data: profile, error: profileError } = await supabase
    .from("smtp_profiles")
    .select("*")
    .eq("id", id)
    .single();
  if (profileError) throw new Error(profileError.message);

  const { data: credential } = await supabase
    .from("smtp_credentials")
    .select("app_password")
    .eq("profile_id", id)
    .maybeSingle();
  if (!credential?.app_password) throw new Error("App password profil ini belum diisi");

  const subject = "Tes Kirim - Ivalora Gadget";
  const html = `<!DOCTYPE html>
<html><body style="font-family: Arial, sans-serif; background: #f5f5f5; padding: 32px;">
  <div style="max-width: 480px; margin: 0 auto; background: #ffffff; border-radius: 12px; overflow: hidden;">
    <div style="background: #18181b; padding: 24px 32px;">
      <h1 style="color: #ffffff; margin: 0; font-size: 20px;">Ivalora Gadget RMS</h1>
    </div>
    <div style="padding: 32px;">
      <h2 style="margin: 0 0 8px; font-size: 18px; color: #18181b;">Tes kirim berhasil</h2>
      <p style="color: #71717a; font-size: 14px; margin: 0;">
        Profil <strong>${(profile as SmtpProfile).label}</strong> (${(profile as SmtpProfile).email})
        berhasil mengirim email.
      </p>
    </div>
  </div>
</body></html>`;

  try {
    await deliverViaProfile(profile as SmtpProfile, credential.app_password, {
      to: recipient,
      subject,
      html,
      fromName: "Ivalora Gadget",
    });
    await logSend(
      supabase,
      id,
      (profile as SmtpProfile).label,
      recipient,
      subject,
      "sent",
      null,
    );
    return { ok: true, message: `Email tes berhasil dikirim ke ${recipient}` };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const quota = isQuotaError(message);

    await supabase
      .from("smtp_profiles")
      .update({
        status: quota ? "limited" : "error",
        used_count: quota ? (profile as SmtpProfile).daily_limit : (profile as SmtpProfile).used_count,
        cooldown_until: quota
          ? new Date(Date.now() + (profile as SmtpProfile).window_minutes * 60_000).toISOString()
          : new Date(Date.now() + 15 * 60_000).toISOString(),
        last_error: message,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);

    await logSend(
      supabase,
      id,
      (profile as SmtpProfile).label,
      recipient,
      subject,
      "failed",
      message,
    );
    return { ok: false, error: message, limitHit: quota };
  }
}
