# PHASE 3 — SSL / HTTPS Domain Setup: IVALORA GADGET

**Dibuat:** 2026-04-12
**Penulis:** Claude (Cloud Architect mode)
**Target:** `ivaloragadget.com` + `www.ivaloragadget.com`
**Status:** Belum dijalankan

---

## Pre-requisites (wajib terpenuhi sebelum jalankan script)

| Syarat | Cara cek | Status |
|---|---|---|
| Port 80 terbuka dari luar | `curl http://ivaloragadget.com` → 200 OK | Perlu konfirmasi IDCloudHost |
| Port 443 terbuka dari luar | Dibuka otomatis saat certbot jalan | - |
| DNS A record terpasang | `ping ivaloragadget.com` → 210.79.190.214 | Sudah dikonfigurasi, TTL 300 |
| DNS sudah propagate | https://dnschecker.org/#A/ivaloragadget.com | Tunggu max 1 jam setelah set DNS |
| certbot terinstall di VPS | `certbot --version` → 2.9.0 | Sudah terinstall (Phase 1) |
| nginx running | `sudo systemctl status nginx` | Running (Phase 1) |

> **Jika port 80 masih tertutup:** Hubungi IDCloudHost live chat, minta buka port 80 dan 443 untuk VPS 210.79.190.214.

---

## Apa yang Dilakukan Script

1. Cek DNS propagation (domain sudah pointing ke VPS)
2. Verifikasi nginx running
3. Pastikan UFW allow port 443
4. Jalankan `certbot --nginx` untuk domain + www
5. Verifikasi HTTPS berjalan
6. Update nginx config untuk redirect HTTP → HTTPS otomatis
7. Test renewal certbot (dry-run)

---

## Cara Jalankan

```bash
python "scripts/deploy/server-deployment/phase3_ssl.py"
```

---

## Konfigurasi nginx Setelah SSL (otomatis dibuat certbot)

```nginx
server {
    listen 80;
    server_name ivaloragadget.com www.ivaloragadget.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    server_name ivaloragadget.com www.ivaloragadget.com;

    ssl_certificate     /etc/letsencrypt/live/ivaloragadget.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/ivaloragadget.com/privkey.pem;
    include             /etc/letsencrypt/options-ssl-nginx.conf;
    ssl_dhparam         /etc/letsencrypt/ssl-dhparams.pem;

    root /var/www/ivalora/dist;
    index index.html;

    # SPA routing
    location / {
        try_files $uri $uri/ /index.html;
    }

    # Upload API proxy
    location /upload-api/ {
        proxy_pass http://127.0.0.1:3001/;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        client_max_body_size 20M;
    }

    # Static uploads served directly
    location /uploads/ {
        alias /var/www/ivalora/uploads/;
        expires 30d;
        add_header Cache-Control "public, immutable";
    }
}
```

---

## SSL Certificate Info

| Item | Detail |
|---|---|
| Provider | Let's Encrypt (gratis) |
| Validity | 90 hari |
| Auto-renew | Otomatis via systemd timer / cron |
| Lokasi cert | `/etc/letsencrypt/live/ivaloragadget.com/` |
| Renewal command | `sudo certbot renew` |
| Cek expiry | `sudo certbot certificates` |

---

## Troubleshooting

### ERR_CONNECTION_REFUSED di port 80
- Port 80 kemungkinan diblokir firewall IDCloudHost (bukan UFW)
- Hubungi live chat IDCloudHost: minta buka port 80 dan 443

### certbot: "No valid IP addresses found"
- DNS belum propagate — tunggu, cek di https://dnschecker.org

### certbot: "Connection refused"
- nginx mungkin tidak running: `sudo systemctl start nginx`

### HTTPS berjalan tapi redirect loop
- Pastikan di nginx tidak ada force HTTPS ganda
- Hapus `return 301` di block `listen 443`

---

## Langkah Selanjutnya Setelah SSL

1. **Update env variabel** — pastikan semua URL di `.env.production` sudah `https://`
2. **Rebuild + redeploy frontend** — `python phase2_deploy.py`
3. **Update DOKU callback URL** di dashboard DOKU production:
   - Sebelum: `http://ivaloragadget.com/...`
   - Sesudah: `https://ivaloragadget.com/...`
4. **Update Supabase redirect URL** di dashboard production:
   - Dashboard → Authentication → URL Configuration
   - Site URL: `https://ivaloragadget.com`
   - Redirect URLs: `https://ivaloragadget.com/**`
5. **Test pembayaran DOKU** end-to-end di production
6. Lanjut ke **PHASE 4** — CI/CD GitHub Actions

---

## Referensi

- Script otomasi: `phase3_ssl.py`
- Certbot docs: https://certbot.eff.org/instructions?os=ubuntufocal&web=nginx
- Let's Encrypt status: https://letsencrypt.status.io/
