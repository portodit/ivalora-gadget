import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { sendWithFailover } from "../_shared/smtp.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const OTP_SUBJECT = "Kode Verifikasi Login - Ivalora Gadget";

function generateOtp(): string {
  const digits = "0123456789";
  let otp = "";
  const arr = new Uint8Array(6);
  crypto.getRandomValues(arr);
  for (let i = 0; i < 6; i++) {
    otp += digits[arr[i] % 10];
  }
  return otp;
}

function otpHtml(otp: string): string {
  return `<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"></head>
<body style="font-family: Arial, sans-serif; background: #f5f5f5; padding: 32px;">
  <div style="max-width: 480px; margin: 0 auto; background: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.08);">
    <div style="background: #18181b; padding: 24px 32px;">
      <h1 style="color: #ffffff; margin: 0; font-size: 20px; font-weight: 700; letter-spacing: -0.5px;">Ivalora Gadget RMS</h1>
    </div>
    <div style="padding: 32px;">
      <h2 style="margin: 0 0 8px; font-size: 18px; color: #18181b;">Kode Verifikasi Login</h2>
      <p style="color: #71717a; font-size: 14px; margin: 0 0 24px;">Gunakan kode berikut untuk masuk ke panel admin.</p>
      <div style="background: #f4f4f5; border-radius: 8px; padding: 20px; text-align: center; margin-bottom: 24px;">
        <span style="font-size: 40px; font-weight: 800; letter-spacing: 12px; color: #18181b; font-family: monospace;">${otp}</span>
      </div>
      <p style="color: #71717a; font-size: 13px; margin: 0;">Kode ini berlaku selama <strong>5 menit</strong>. Jangan bagikan kode ini kepada siapapun.</p>
    </div>
  </div>
</body>
</html>`;
}

/** Fallback lama: satu akun SMTP dari env var (SMTP_USER/SMTP_PASS). */
async function sendViaEnv(to: string, otp: string, smtpUser: string, smtpPass: string): Promise<void> {
  const { SMTPClient } = await import("https://deno.land/x/denomailer@1.6.0/mod.ts");
  const client = new SMTPClient({
    connection: {
      hostname: "smtp.gmail.com",
      port: 465,
      tls: true,
      auth: { username: smtpUser, password: smtpPass },
    },
  });

  try {
    await client.send({
      from: `Ivalora Gadget <${smtpUser}>`,
      to,
      subject: OTP_SUBJECT,
      html: otpHtml(otp),
    });
  } finally {
    await client.close();
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: "Unauthorized" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceKey);

    // Validate caller
    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: authErr } = await supabase.auth.getUser(token);
    if (authErr || !user) {
      return new Response(
        JSON.stringify({ error: "Unauthorized" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const { user_id, email } = await req.json();
    if (!user_id || !email) {
      return new Response(
        JSON.stringify({ error: "Missing user_id or email" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (user.id !== user_id) {
      return new Response(
        JSON.stringify({ error: "Forbidden" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const otp = generateOtp();
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();

    // Store OTP in user metadata (merge, jangan replace — metadata lama seperti
    // full_name harus tetap ada)
    const { data: current, error: currentErr } = await supabase.auth.admin.getUserById(user_id);
    if (currentErr) {
      console.error("Failed to read user metadata:", currentErr);
      throw new Error("Failed to generate OTP");
    }
    const { error: updateErr } = await supabase.auth.admin.updateUserById(user_id, {
      user_metadata: {
        ...(current.user?.user_metadata ?? {}),
        login_otp: otp,
        login_otp_expires: expiresAt,
      },
    });

    if (updateErr) {
      console.error("Failed to store OTP:", updateErr);
      throw new Error("Failed to generate OTP");
    }

    // Rate limiting update
    await supabase
      .from("user_profiles")
      .update({ last_resend_at: new Date().toISOString() })
      .eq("id", user_id);

    // Kirim email lewat profil SMTP (multi-akun + failover otomatis).
    let emailSent = false;
    let deliveredVia: string | undefined;
    let warning: string | undefined;

    const outcome = await sendWithFailover({
      supabase,
      to: email,
      subject: OTP_SUBJECT,
      html: otpHtml(otp),
      fromName: "Ivalora Gadget",
    });

    if (outcome.ok) {
      emailSent = true;
      deliveredVia = outcome.profileLabel ?? undefined;
    } else if (outcome.attempts === 0) {
      // Tidak ada profil SMTP yang bisa dipakai → coba env var (konfigurasi lama).
      const smtpUser = Deno.env.get("SMTP_USER");
      const smtpPass = Deno.env.get("SMTP_PASS");
      if (smtpUser && smtpPass) {
        try {
          await sendViaEnv(email, otp, smtpUser, smtpPass);
          emailSent = true;
          deliveredVia = smtpUser;
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          console.error("send-login-otp env fallback gagal:", msg);
          warning = `Gagal mengirim email OTP: ${msg}`;
        }
      } else {
        // Stack lokal tidak punya server SMTP. Kode OTP tetap disimpan di user
        // metadata, lalu ditampilkan di halaman login (hanya mode dev).
        console.log(`[local] SMTP tidak dikonfigurasi, email OTP dilewati untuk ${email}`);
      }
    } else {
      // Semua profil gagal. Kode OTP tetap berlaku, tapi admin perlu tahu
      // emailnya tidak sampai.
      warning = `Gagal mengirim email OTP: ${outcome.error}`;
      console.error("send-login-otp gagal di semua profil SMTP:", outcome.error);
    }

    console.log(`OTP sent to ${email} (expires ${expiresAt}) emailSent=${emailSent}`);

    return new Response(
      JSON.stringify({ success: true, message: "OTP sent", emailSent, deliveredVia, warning }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    console.error("send-login-otp error:", msg);
    return new Response(
      JSON.stringify({ error: msg }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
