// Cek apakah app password sebuah profil SMTP valid, TANPA mengirim email.
//
// Berguna untuk memeriksa kredensial tanpa memakai kuota akun. App password
// dibaca dari DB memakai service-role key, jadi tidak pernah muncul di argumen
// baris perintah atau di output.
//
// Pakai: node scripts/local-stack/tools/check-smtp-credentials.mjs [email]
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import tls from "node:tls";

const env = {};
for (const line of readFileSync(new URL("../../../.env.local", import.meta.url), "utf8").split(/\r?\n/)) {
  const m = line.match(/^([A-Za-z0-9_]+)=(.*)$/);
  if (m) env[m[1]] = m[2];
}
const URL_BASE = env.VITE_SUPABASE_URL;

function serviceRoleKey() {
  const workdir = resolve(fileURLToPath(new URL("../../local-supabase", import.meta.url)));
  const out = execFileSync("supabase", ["status", "--workdir", workdir], { encoding: "utf8", shell: true });
  const line = out.split(/\r?\n/).reverse().find((l) => l.trim().startsWith("{"));
  return line ? JSON.parse(line).SERVICE_ROLE_KEY : null;
}

const serviceKey = serviceRoleKey();
if (!serviceKey) {
  console.error("Service-role key tidak ditemukan (jalankan `supabase status`).");
  process.exit(1);
}

const headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` };
const profiles = await fetch(`${URL_BASE}/rest/v1/smtp_profiles?select=id,email,host,port,use_tls`, { headers }).then((r) => r.json());
const wanted = process.argv[2];
const targets = wanted ? profiles.filter((p) => p.email === wanted) : profiles;

if (targets.length === 0) {
  console.error(wanted ? `Profil "${wanted}" tidak ada.` : "Belum ada profil SMTP.");
  process.exit(1);
}

/** Pembaca respons SMTP: lewati baris lanjutan ("250-..."), tunggu baris final. */
function readResponses(socket) {
  let buffer = "";
  const waiting = [];
  socket.setEncoding("utf8");
  socket.on("data", (chunk) => {
    buffer += chunk;
    for (;;) {
      const end = buffer.indexOf("\r\n");
      if (end === -1) break;
      const line = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      if (/^\d{3}-/.test(line)) continue;
      waiting.shift()?.(line);
    }
  });
  return () => new Promise((resolveLine) => waiting.push(resolveLine));
}

async function checkPassword(profile) {
  const rows = await fetch(`${URL_BASE}/rest/v1/smtp_credentials?profile_id=eq.${profile.id}&select=app_password`, { headers })
    .then((r) => r.json());
  const password = rows?.[0]?.app_password;
  if (!password) return { ok: false, reason: "App password belum diisi" };

  return new Promise((resolveCheck) => {
    const socket = tls.connect(
      { host: profile.host, port: profile.port, servername: profile.host },
      () => {
        console.log(`  TLS: ${socket.authorized ? "sertifikat valid" : "peringatan: " + socket.authorizationError}`);
      },
    );
    const read = readResponses(socket);
    socket.setTimeout(25_000, () => {
      socket.destroy();
      resolveCheck({ ok: false, reason: "Timeout menunggu respons SMTP" });
    });
    socket.on("error", (error) => resolveCheck({ ok: false, reason: error.message }));

    (async () => {
      const greeting = await read();
      if (!greeting.startsWith("220")) {
        socket.end();
        return resolveCheck({ ok: false, reason: greeting });
      }

      socket.write("EHLO ivalora.local\r\n");
      const ehlo = await read();
      if (!ehlo.startsWith("250")) {
        socket.end();
        return resolveCheck({ ok: false, reason: ehlo });
      }

      socket.write("AUTH LOGIN\r\n");
      const challengeUser = await read();
      if (!challengeUser.startsWith("334")) {
        socket.end();
        return resolveCheck({ ok: false, reason: challengeUser });
      }

      socket.write(Buffer.from(profile.email).toString("base64") + "\r\n");
      const challengePass = await read();
      if (!challengePass.startsWith("334")) {
        socket.end();
        return resolveCheck({ ok: false, reason: challengePass });
      }

      socket.write(Buffer.from(password).toString("base64") + "\r\n");
      const result = await read();
      socket.write("QUIT\r\n");
      socket.end();

      if (result.startsWith("235")) return resolveCheck({ ok: true });
      resolveCheck({ ok: false, reason: result.replace(/^\d{3}\s*/, "") });
    })().catch((error) => resolveCheck({ ok: false, reason: error.message }));
  });
}

for (const profile of targets) {
  console.log(`\n${profile.email} (${profile.host}:${profile.port})`);
  const result = await checkPassword(profile);
  console.log(result.ok ? "  AUTH: berhasil — app password valid" : `  AUTH: gagal — ${result.reason}`);
}
