"""
IVALORA GADGET - Deploy beautiful maintenance/server page
Embeds ruko.jpg + logo SVG + Poppins font → uploads to VPS
"""
import os
import sys, io, base64, os

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')

import paramiko

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
# ── Paths (relative to this script's location, 2 levels up = project root)
SCRIPT_DIR   = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
RUKO_PATH    = os.path.join(PROJECT_ROOT, "src", "assets", "ruko.jpg")
LOGO_PATH    = os.path.join(PROJECT_ROOT, "src", "assets", "logo-full.svg")

def load_b64(path):
    with open(path, "rb") as f:
        return base64.b64encode(f.read()).decode("ascii")

def load_text(path):
    with open(path, "r", encoding="utf-8") as f:
        return f.read()

def build_html(ruko_b64, logo_svg):
    # Modify logo SVG: make all fills white
    logo_white = logo_svg.replace('fill="black"', 'fill="white"')

    return f"""<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>IVALORA GADGET</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600;700;800&display=swap" rel="stylesheet" />
  <style>
    *, *::before, *::after {{ box-sizing: border-box; margin: 0; padding: 0; }}

    :root {{
      --bg:          #09090b;
      --bg-card:     #18181b;
      --border:      rgba(255,255,255,.08);
      --text:        #fafafa;
      --muted:       rgba(255,255,255,.45);
      --primary:     #fafafa;
      --primary-fg:  #09090b;
      --accent:      #22c55e;
    }}

    html, body {{
      height: 100%;
      font-family: 'Poppins', sans-serif;
      background: var(--bg);
      color: var(--text);
    }}

    /* ── Layout ── */
    .layout {{
      display: flex;
      min-height: 100vh;
    }}

    /* ── Left Hero Panel ── */
    .hero {{
      display: none;
      position: relative;
      overflow: hidden;
      width: 45%;
      flex-shrink: 0;
    }}
    @media (min-width: 1024px) {{ .hero {{ display: flex; }} }}

    .hero-img {{
      position: absolute; inset: 0;
      width: 100%; height: 100%;
      object-fit: cover; object-position: top;
    }}
    .hero-overlay {{
      position: absolute; inset: 0;
      background: rgba(0,0,0,.40);
    }}
    .hero-gradient {{
      position: absolute; inset: 0;
      background: linear-gradient(to top, rgba(0,0,0,.90) 0%, rgba(0,0,0,.25) 45%, transparent 100%);
    }}

    .hero-logo {{
      position: absolute;
      top: 32px; left: 32px;
    }}
    .hero-logo svg {{
      height: 22px; width: auto;
    }}

    .hero-content {{
      position: absolute;
      bottom: 40px; left: 32px; right: 32px;
    }}
    .hero-tag {{
      font-size: 10px;
      font-weight: 500;
      letter-spacing: .18em;
      text-transform: uppercase;
      color: rgba(255,255,255,.55);
      margin-bottom: 8px;
    }}
    .hero-title {{
      font-size: clamp(1.75rem, 3vw, 2.5rem);
      font-weight: 700;
      line-height: 1.2;
      color: #fff;
      margin-bottom: 8px;
    }}
    .hero-sub {{
      font-size: 13px;
      color: rgba(255,255,255,.45);
      line-height: 1.6;
    }}

    /* ── Right Panel ── */
    .panel {{
      flex: 1;
      display: flex;
      flex-direction: column;
      justify-content: center;
      align-items: center;
      padding: 40px 24px;
      background: var(--bg);
    }}

    .panel-inner {{
      width: 100%;
      max-width: 360px;
    }}

    /* Mobile logo */
    .mobile-logo {{
      display: flex;
      justify-content: center;
      margin-bottom: 40px;
    }}
    .mobile-logo svg {{ height: 20px; width: auto; }}
    @media (min-width: 1024px) {{ .mobile-logo {{ display: none; }} }}

    /* Status card */
    .status-card {{
      background: var(--bg-card);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 28px 24px;
      margin-bottom: 24px;
    }}

    .status-icon {{
      width: 52px; height: 52px;
      border-radius: 14px;
      background: rgba(34,197,94,.12);
      border: 1px solid rgba(34,197,94,.25);
      display: flex; align-items: center; justify-content: center;
      margin-bottom: 20px;
    }}
    .status-icon svg {{ width: 26px; height: 26px; }}

    .tag {{
      font-size: 10px;
      font-weight: 600;
      letter-spacing: .16em;
      text-transform: uppercase;
      color: var(--muted);
      margin-bottom: 6px;
    }}

    h1 {{
      font-size: 22px;
      font-weight: 700;
      letter-spacing: -.02em;
      margin-bottom: 6px;
    }}

    .desc {{
      font-size: 13px;
      color: var(--muted);
      line-height: 1.6;
      margin-bottom: 24px;
    }}

    /* Stat rows */
    .stats {{
      display: flex;
      flex-direction: column;
      gap: 8px;
    }}
    .stat-row {{
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 10px 12px;
      background: rgba(255,255,255,.04);
      border: 1px solid var(--border);
      border-radius: 10px;
      font-size: 12.5px;
    }}
    .stat-label {{
      display: flex;
      align-items: center;
      gap: 8px;
      color: var(--muted);
      font-weight: 400;
    }}
    .stat-label svg {{ width: 14px; height: 14px; opacity: .6; }}
    .stat-value {{
      font-weight: 600;
      color: var(--text);
      font-size: 12px;
    }}
    .badge-ok {{
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 10px;
      border-radius: 999px;
      background: rgba(34,197,94,.12);
      border: 1px solid rgba(34,197,94,.25);
      color: #4ade80;
      font-size: 11px;
      font-weight: 600;
    }}
    .badge-ok::before {{
      content: '';
      width: 6px; height: 6px;
      border-radius: 50%;
      background: #4ade80;
      animation: pulse 2s infinite;
    }}
    @keyframes pulse {{
      0%, 100% {{ opacity: 1; }}
      50% {{ opacity: .3; }}
    }}

    /* Footer */
    .footer {{
      text-align: center;
      font-size: 11.5px;
      color: rgba(255,255,255,.25);
      margin-top: 28px;
      line-height: 1.8;
    }}
    .footer strong {{ color: rgba(255,255,255,.45); font-weight: 600; }}
  </style>
</head>
<body>
  <div class="layout">

    <!-- Left: Hero Panel -->
    <div class="hero">
      <img class="hero-img" src="data:image/jpeg;base64,{ruko_b64}" alt="IVALORA Store" />
      <div class="hero-overlay"></div>
      <div class="hero-gradient"></div>

      <div class="hero-logo">
        {logo_white}
      </div>

      <div class="hero-content">
        <p class="hero-tag">Dashboard Admin</p>
        <h2 class="hero-title">Pusat Jual Beli<br>iPhone Surabaya</h2>
        <p class="hero-sub">Kelola penjualan, stok IMEI, dan laporan<br>dalam satu platform terpusat.</p>
      </div>
    </div>

    <!-- Right: Status Panel -->
    <div class="panel">
      <div class="panel-inner">

        <!-- Mobile Logo -->
        <div class="mobile-logo">
          {logo_white}
        </div>

        <!-- Status Card -->
        <div class="status-card">
          <div class="status-icon">
            <!-- Server/checkmark icon -->
            <svg viewBox="0 0 24 24" fill="none" stroke="#4ade80" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="2" y="2" width="20" height="8" rx="2" ry="2"/>
              <rect x="2" y="14" width="20" height="8" rx="2" ry="2"/>
              <line x1="6" y1="6" x2="6.01" y2="6"/>
              <line x1="6" y1="18" x2="6.01" y2="18"/>
            </svg>
          </div>

          <div class="tag">Status Server</div>
          <h1>Server Berjalan Normal</h1>
          <p class="desc">
            Aplikasi IVALORA GADGET sedang dalam proses deployment.<br>
            Semua sistem berjalan dengan baik.
          </p>

          <div class="stats">
            <div class="stat-row">
              <span class="stat-label">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>
                Web Server (nginx)
              </span>
              <span class="badge-ok">Online</span>
            </div>
            <div class="stat-row">
              <span class="stat-label">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                Firewall (UFW)
              </span>
              <span class="badge-ok">Aktif</span>
            </div>
            <div class="stat-row">
              <span class="stat-label">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                Uptime
              </span>
              <span class="stat-value" id="uptime">Menghitung...</span>
            </div>
            <div class="stat-row">
              <span class="stat-label">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/></svg>
                Database (Supabase)
              </span>
              <span class="badge-ok">Cloud</span>
            </div>
          </div>
        </div>

        <!-- Footer -->
        <div class="footer">
          <strong>IVALORA GADGET</strong> &mdash; Pusat Jual Beli iPhone Surabaya<br>
          &copy; 2026 IVALORA GADGET IT DEV
        </div>

      </div>
    </div>
  </div>

  <script>
    // Simple uptime counter from page load
    const start = Date.now();
    function fmt(ms) {{
      const s = Math.floor(ms / 1000);
      const m = Math.floor(s / 60);
      const h = Math.floor(m / 60);
      if (h > 0) return h + 'j ' + (m % 60) + 'm';
      if (m > 0) return m + 'm ' + (s % 60) + 'd';
      return s + ' detik';
    }}
    setInterval(() => {{
      document.getElementById('uptime').textContent = fmt(Date.now() - start);
    }}, 1000);
  </script>
</body>
</html>
"""

def run(client, cmd, sudo_pass=None, timeout=30):
    full = f"echo '{sudo_pass}' | sudo -S bash -c \"{cmd}\" 2>&1" if sudo_pass else cmd
    _, stdout, _ = client.exec_command(full, timeout=timeout)
    out = stdout.read().decode("utf-8", errors="replace").strip()
    rc = stdout.channel.recv_exit_status()
    return out, rc

def main():
    print("Building page...")
    ruko_b64 = load_b64(RUKO_PATH)
    logo_svg = load_text(LOGO_PATH)
    html = build_html(ruko_b64, logo_svg)
    print(f"HTML size: {len(html):,} chars ({len(html.encode())//1024} KB)")

    # Save local copy for inspection
    local_out = os.path.join(SCRIPT_DIR, "server_page_preview.html")
    with open(local_out, "w", encoding="utf-8") as f:
        f.write(html)
    print(f"Local preview saved: {local_out}")

    print(f"\nConnecting to {VPS_HOST}...")
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)

    sftp = client.open_sftp()

    # Upload to temp then move
    tmp = "/tmp/ivalora_index.html"
    with sftp.open(tmp, "w") as f:
        f.write(html)
    print("Uploaded to /tmp")

    out, rc = run(client, f"cp {tmp} /var/www/ivalora/dist/index.html && chown ivalora:www-data /var/www/ivalora/dist/index.html", sudo_pass=VPS_PASS)
    print(f"Moved to dist/ [rc={rc}]")

    # Verify
    out, rc = run(client, "curl -s -o /dev/null -w '%{http_code}' http://localhost/")
    print(f"HTTP status: {out}")

    out, rc = run(client, "curl -s http://localhost/ | grep -o '<title>[^<]*</title>'")
    print(f"Page title: {out}")

    sftp.close()
    client.close()

    print(f"\nDone! Open in browser: http://{VPS_HOST}")
    print(f"Also check local preview: {local_out}")

if __name__ == "__main__":
    main()
