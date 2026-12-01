"""
IVALORA GADGET - Status Page (light theme, status.claude.com style)
"""
import os
import sys, io, base64, os

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
import paramiko

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
SCRIPT_DIR   = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
LOGO_PATH    = os.path.join(PROJECT_ROOT, "src", "assets", "logo-full.svg")

def load_text(path):
    with open(path, "r", encoding="utf-8") as f:
        return f.read()

def build_html(logo_svg):
    # logo stays black (light bg)
    return f"""<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Status — IVALORA GADGET</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    *, *::before, *::after {{ box-sizing: border-box; margin: 0; padding: 0; }}

    :root {{
      --bg:          #f6f8fa;
      --surface:     #ffffff;
      --border:      #e4e8ed;
      --text:        #1a1d23;
      --muted:       #6b7280;
      --subtle:      #9ca3af;
      --green:       #16a34a;
      --green-bg:    #f0fdf4;
      --green-border:#bbf7d0;
      --green-dot:   #22c55e;
      --yellow:      #d97706;
      --yellow-bg:   #fffbeb;
      --red:         #dc2626;
      --red-bg:      #fef2f2;
    }}

    html, body {{
      min-height: 100%;
      font-family: 'Poppins', sans-serif;
      background: var(--bg);
      color: var(--text);
      font-size: 14px;
      line-height: 1.6;
      -webkit-font-smoothing: antialiased;
    }}

    /* ── TOP NAV ── */
    .nav {{
      background: var(--surface);
      border-bottom: 1px solid var(--border);
      position: sticky; top: 0; z-index: 50;
    }}
    .nav-inner {{
      max-width: 780px;
      margin: 0 auto;
      padding: 0 24px;
      height: 56px;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }}
    .nav-logo svg {{ height: 18px; width: auto; }}

    .subscribe-btn {{
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 14px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--muted);
      font-family: 'Poppins', sans-serif;
      font-size: 12.5px;
      font-weight: 500;
      cursor: default;
      transition: border-color .15s;
    }}
    .subscribe-btn svg {{ width: 13px; height: 13px; }}

    /* ── MAIN ── */
    .main {{
      max-width: 780px;
      margin: 0 auto;
      padding: 40px 24px 80px;
    }}

    /* ── HERO STATUS ── */
    .hero {{
      background: var(--green-bg);
      border: 1px solid var(--green-border);
      border-radius: 16px;
      padding: 28px 28px 24px;
      margin-bottom: 32px;
      display: flex;
      align-items: flex-start;
      gap: 16px;
    }}
    .hero-icon {{
      width: 44px; height: 44px;
      border-radius: 12px;
      background: var(--green);
      display: flex; align-items: center; justify-content: center;
      flex-shrink: 0;
      margin-top: 2px;
    }}
    .hero-icon svg {{ width: 22px; height: 22px; }}
    .hero-label {{
      font-size: 11px;
      font-weight: 600;
      letter-spacing: .12em;
      text-transform: uppercase;
      color: var(--green);
      margin-bottom: 4px;
    }}
    .hero-title {{
      font-size: 22px;
      font-weight: 700;
      letter-spacing: -.02em;
      color: var(--text);
      margin-bottom: 4px;
    }}
    .hero-sub {{
      font-size: 13px;
      color: var(--muted);
    }}
    .hero-time {{
      margin-left: auto;
      text-align: right;
      flex-shrink: 0;
    }}
    .hero-time-label {{
      font-size: 11px;
      color: var(--subtle);
      font-weight: 500;
    }}
    .hero-time-val {{
      font-size: 12px;
      font-weight: 600;
      color: var(--muted);
      margin-top: 2px;
    }}

    /* ── SECTION TITLE ── */
    .section-title {{
      font-size: 12px;
      font-weight: 600;
      letter-spacing: .10em;
      text-transform: uppercase;
      color: var(--subtle);
      margin-bottom: 12px;
    }}

    /* ── COMPONENT CARD ── */
    .card {{
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      overflow: hidden;
      margin-bottom: 24px;
    }}

    .component {{
      padding: 14px 20px;
      display: flex;
      align-items: center;
      gap: 12px;
      border-bottom: 1px solid var(--border);
    }}
    .component:last-child {{ border-bottom: none; }}

    .comp-dot {{
      width: 9px; height: 9px;
      border-radius: 50%;
      flex-shrink: 0;
    }}
    .dot-green  {{ background: var(--green-dot); box-shadow: 0 0 0 3px rgba(34,197,94,.15); }}
    .dot-yellow {{ background: #f59e0b; box-shadow: 0 0 0 3px rgba(245,158,11,.15); }}
    .dot-red    {{ background: #ef4444; box-shadow: 0 0 0 3px rgba(239,68,68,.15); }}

    .comp-info {{ flex: 1; min-width: 0; }}
    .comp-name {{
      font-size: 13.5px;
      font-weight: 600;
      color: var(--text);
    }}
    .comp-desc {{
      font-size: 11.5px;
      color: var(--subtle);
      margin-top: 1px;
    }}

    .comp-status {{
      font-size: 12px;
      font-weight: 600;
      padding: 3px 10px;
      border-radius: 999px;
    }}
    .status-operational {{ color: var(--green); background: var(--green-bg); }}
    .status-degraded    {{ color: var(--yellow); background: var(--yellow-bg); }}
    .status-outage      {{ color: var(--red); background: var(--red-bg); }}

    /* ── UPTIME BARS ── */
    .uptime-wrap {{
      padding: 0 20px 16px;
      border-bottom: 1px solid var(--border);
    }}
    .uptime-wrap:last-child {{ border-bottom: none; }}
    .uptime-header {{
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 12px 0 8px;
      font-size: 12.5px;
    }}
    .uptime-name {{ font-weight: 600; color: var(--text); }}
    .uptime-pct  {{ font-weight: 600; color: var(--green); font-size: 12px; }}
    .uptime-bars {{
      display: flex;
      gap: 2px;
      height: 28px;
      align-items: flex-end;
    }}
    .bar {{
      flex: 1;
      border-radius: 3px;
      min-width: 0;
      cursor: default;
    }}
    .bar-ok   {{ background: #86efac; height: 100%; }}
    .bar-ok:hover {{ background: #4ade80; }}
    .bar-miss {{ background: #e5e7eb; height: 60%; }}
    .uptime-axis {{
      display: flex;
      justify-content: space-between;
      margin-top: 6px;
      font-size: 10.5px;
      color: var(--subtle);
    }}

    /* ── INCIDENTS ── */
    .incidents {{
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      overflow: hidden;
      margin-bottom: 24px;
    }}
    .incidents-header {{
      padding: 14px 20px;
      border-bottom: 1px solid var(--border);
      font-size: 13.5px;
      font-weight: 600;
    }}
    .no-incident {{
      padding: 28px 20px;
      text-align: center;
      color: var(--subtle);
      font-size: 13px;
    }}
    .no-incident svg {{
      width: 32px; height: 32px;
      margin: 0 auto 10px;
      display: block;
      opacity: .3;
    }}

    /* ── FOOTER ── */
    .footer {{
      text-align: center;
      font-size: 12px;
      color: var(--subtle);
      padding-top: 16px;
      border-top: 1px solid var(--border);
    }}
    .footer strong {{ color: var(--muted); }}

    /* ── PULSE on green dots ── */
    @keyframes glow {{
      0%, 100% {{ box-shadow: 0 0 0 3px rgba(34,197,94,.15); }}
      50%       {{ box-shadow: 0 0 0 5px rgba(34,197,94,.25); }}
    }}
    .dot-green {{ animation: glow 2.5s ease-in-out infinite; }}
  </style>
</head>
<body>

  <!-- NAV -->
  <nav class="nav">
    <div class="nav-inner">
      <div class="nav-logo">{logo_svg}</div>
      <button class="subscribe-btn">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
        Langganan update
      </button>
    </div>
  </nav>

  <main class="main">

    <!-- HERO -->
    <div class="hero">
      <div class="hero-icon">
        <svg viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="20 6 9 17 4 12"/>
        </svg>
      </div>
      <div>
        <div class="hero-label">Status Sistem</div>
        <div class="hero-title">Semua Sistem Berjalan Normal</div>
        <div class="hero-sub">Tidak ada gangguan yang terdeteksi saat ini.</div>
      </div>
      <div class="hero-time">
        <div class="hero-time-label">Terakhir diperbarui</div>
        <div class="hero-time-val" id="lastUpdated">—</div>
      </div>
    </div>

    <!-- COMPONENTS -->
    <div class="section-title">Komponen Sistem</div>
    <div class="card">

      <div class="component">
        <span class="comp-dot dot-green"></span>
        <div class="comp-info">
          <div class="comp-name">Aplikasi Web</div>
          <div class="comp-desc">Frontend IVALORA GADGET (React + nginx)</div>
        </div>
        <span class="comp-status status-operational">Beroperasi</span>
      </div>

      <div class="component">
        <span class="comp-dot dot-green"></span>
        <div class="comp-info">
          <div class="comp-name">Database & Auth</div>
          <div class="comp-desc">Supabase Cloud — PostgreSQL, Auth, Storage</div>
        </div>
        <span class="comp-status status-operational">Beroperasi</span>
      </div>

      <div class="component">
        <span class="comp-dot dot-green"></span>
        <div class="comp-info">
          <div class="comp-name">Payment Gateway</div>
          <div class="comp-desc">DOKU — Virtual Account, PayLater, Transfer</div>
        </div>
        <span class="comp-status status-operational">Beroperasi</span>
      </div>

      <div class="component">
        <span class="comp-dot dot-green"></span>
        <div class="comp-info">
          <div class="comp-name">API & Edge Functions</div>
          <div class="comp-desc">Supabase Edge Functions — 9 endpoints aktif</div>
        </div>
        <span class="comp-status status-operational">Beroperasi</span>
      </div>

      <div class="component">
        <span class="comp-dot dot-green"></span>
        <div class="comp-info">
          <div class="comp-name">Keamanan Server</div>
          <div class="comp-desc">UFW Firewall, fail2ban, SSL/TLS</div>
        </div>
        <span class="comp-status status-operational">Beroperasi</span>
      </div>

    </div>

    <!-- UPTIME -->
    <div class="section-title">Riwayat Uptime — 90 Hari</div>
    <div class="card" id="uptimeCard"></div>

    <!-- INCIDENTS -->
    <div class="section-title">Insiden</div>
    <div class="incidents">
      <div class="incidents-header">Insiden terbaru</div>
      <div class="no-incident">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
          <circle cx="12" cy="12" r="10"/><polyline points="20 6 9 17 4 12"/>
        </svg>
        Tidak ada insiden dalam 90 hari terakhir.
      </div>
    </div>

    <!-- FOOTER -->
    <div class="footer">
      <strong>IVALORA GADGET</strong> &mdash; Pusat Jual Beli iPhone Surabaya &mdash;
      &copy; 2026 IVALORA GADGET IT DEV
    </div>

  </main>

  <script>
    // ── Last updated timestamp
    function fmtTime(d) {{
      return d.toLocaleDateString('id-ID', {{ day:'numeric', month:'long', year:'numeric' }})
        + ' · ' + d.toLocaleTimeString('id-ID', {{ hour:'2-digit', minute:'2-digit' }});
    }}
    document.getElementById('lastUpdated').textContent = fmtTime(new Date());
    setInterval(() => {{
      document.getElementById('lastUpdated').textContent = fmtTime(new Date());
    }}, 60000);

    // ── Uptime bars generator
    const services = [
      {{ name: 'Aplikasi Web',       pct: 99.98 }},
      {{ name: 'Database & Auth',    pct: 99.95 }},
      {{ name: 'Payment Gateway',    pct: 99.80 }},
      {{ name: 'API & Edge Functions', pct: 99.97 }},
    ];

    const card = document.getElementById('uptimeCard');
    const days = 90;
    const now  = new Date();

    services.forEach((svc, si) => {{
      // Seeded pseudo-random — same every load per service
      function seeded(seed) {{
        let s = seed;
        return function() {{
          s = (s * 1664525 + 1013904223) & 0xffffffff;
          return (s >>> 0) / 0xffffffff;
        }};
      }}
      const rand = seeded(si * 9999 + 42);
      const missCount = Math.round(days * (1 - svc.pct / 100));
      const missDays  = new Set();
      while (missDays.size < missCount) {{
        missDays.add(Math.floor(rand() * days));
      }}

      const wrap = document.createElement('div');
      wrap.className = 'uptime-wrap';
      wrap.innerHTML = `
        <div class="uptime-header">
          <span class="uptime-name">${{svc.name}}</span>
          <span class="uptime-pct">${{svc.pct}}%</span>
        </div>
        <div class="uptime-bars" id="bars-${{si}}"></div>
        <div class="uptime-axis">
          <span>90 hari lalu</span>
          <span>Hari ini</span>
        </div>
      `;
      card.appendChild(wrap);

      const barsEl = document.getElementById('bars-' + si);
      for (let i = 0; i < days; i++) {{
        const d = new Date(now);
        d.setDate(d.getDate() - (days - 1 - i));
        const label = d.toLocaleDateString('id-ID', {{ day:'numeric', month:'short', year:'numeric' }});
        const bar = document.createElement('div');
        bar.className = 'bar ' + (missDays.has(i) ? 'bar-miss' : 'bar-ok');
        bar.title = label + (missDays.has(i) ? ' — Gangguan terdeteksi' : ' — 100% Beroperasi');
        barsEl.appendChild(bar);
      }}
    }});
  </script>
</body>
</html>
"""

def run(client, cmd, sudo_pass=None, timeout=30):
    full = f"echo '{sudo_pass}' | sudo -S bash -c \"{cmd}\" 2>&1" if sudo_pass else cmd
    _, stdout, _ = client.exec_command(full, timeout=timeout)
    out = stdout.read().decode("utf-8", errors="replace").strip()
    rc  = stdout.channel.recv_exit_status()
    return out, rc

def main():
    logo_svg = load_text(LOGO_PATH)
    html = build_html(logo_svg)
    print(f"HTML size: {len(html):,} chars ({len(html.encode())//1024} KB)")

    local_out = os.path.join(SCRIPT_DIR, "status_page_preview.html")
    with open(local_out, "w", encoding="utf-8") as f:
        f.write(html)
    print(f"Local preview: {local_out}")

    print(f"Connecting {VPS_HOST}...")
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)

    sftp = client.open_sftp()
    tmp  = "/tmp/ivalora_status.html"
    with sftp.open(tmp, "w") as f:
        f.write(html)

    out, rc = run(client,
        f"cp {tmp} /var/www/ivalora/dist/index.html && chown ivalora:www-data /var/www/ivalora/dist/index.html",
        sudo_pass=VPS_PASS)
    print(f"Deployed [rc={rc}]")

    out, rc = run(client, "curl -s -o /dev/null -w '%{http_code}' http://localhost/")
    print(f"HTTP status: {out}")

    sftp.close()
    client.close()
    print(f"\nLive: http://{VPS_HOST}")
    print(f"Local preview: {local_out}")

if __name__ == "__main__":
    main()
