# PHASE 1 — VPS Initial Setup: IVALORA GADGET

**Dibuat:** 2026-04-12  
**Penulis:** Claude (Cloud Architect mode)  
**Target VPS:** 210.79.190.214 (user: ivalora)  
**OS:** Ubuntu 24.04 LTS  
**Status:** ✅ Selesai

---

## Hasil Akhir

| Komponen | Status | Detail |
|---|---|---|
| **nginx** | ✅ Running | v1.24.0, port 80, serving `/var/www/ivalora/dist/` |
| **fail2ban** | ✅ Running | v1.0.2, jail SSH aktif (maxretry=5, ban=1jam) |
| **UFW Firewall** | ✅ Active | Allow: 22 (SSH), 80 (HTTP), 443 (HTTPS) — deny all else |
| **certbot** | ✅ Installed | v2.9.0, siap untuk SSL saat domain tersedia |
| **unattended-upgrades** | ✅ Active | Auto security updates aktif |
| **SSH Deploy Key** | ✅ Generated | Ed25519 key untuk GitHub Actions CI/CD |
| **App directory** | ✅ Created | `/var/www/ivalora/dist/` |
| **HTTP test** | ✅ HTTP 200 | `curl http://localhost/` → 200 OK |

---

## 1. Spesifikasi VPS

```
IP         : 210.79.190.214
Hostname   : IVALORASERVER
User       : ivalora
OS         : Ubuntu 24.04 LTS
vCPU       : 2 core
RAM        : 1.9 GB
Disk       : 19 GB SSD (2.3 GB used, 17 GB free)
```

---

## 2. Packages Installed

Semua diinstall via:
```bash
sudo apt-get update -qq
sudo DEBIAN_FRONTEND=noninteractive apt-get upgrade -y -qq
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y nginx fail2ban ufw certbot python3-certbot-nginx unattended-upgrades
```

| Package | Versi |
|---|---|
| nginx | 1.24.0 (Ubuntu) |
| fail2ban | 1.0.2 |
| ufw | 0.36.2 |
| certbot | 2.9.0 |
| python3-certbot-nginx | 2.9.0 |
| unattended-upgrades | sudah ada (Ubuntu 24.04 default) |

**Catatan dpkg conflict:**  
Saat install pertama ada conflict `nginx ↔ python3-certbot-nginx` karena nginx belum fully configured saat certbot di-install. Resolved dengan: `dpkg --configure -a` → nginx berhasil dikonfigure → certbot setup selesai.

---

## 3. UFW Firewall Configuration

```bash
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp comment 'SSH'
ufw allow 80/tcp comment 'HTTP'
ufw allow 443/tcp comment 'HTTPS'
ufw --force enable
```

**Status akhir:**
```
Status: active
Default: deny (incoming), allow (outgoing)

To                         Action      From
--                         ------      ----
22/tcp                     ALLOW IN    Anywhere   # SSH
80/tcp                     ALLOW IN    Anywhere   # HTTP
443/tcp                    ALLOW IN    Anywhere   # HTTPS
```

---

## 4. nginx Configuration

**File:** `/etc/nginx/sites-available/ivalora`  
**Symlink:** `/etc/nginx/sites-enabled/ivalora` → sites-available  
**Default site:** Disabled (dihapus dari sites-enabled)

```nginx
server {
    listen 80;
    server_name _;

    root /var/www/ivalora/dist;
    index index.html;

    # SPA fallback - semua route ke index.html
    location / {
        try_files $uri $uri/ /index.html;
    }

    # Cache static assets (1 tahun)
    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    # Security headers
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;

    # Gzip compression
    gzip on;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml text/javascript;
    gzip_vary on;

    access_log /var/log/nginx/ivalora_access.log;
    error_log  /var/log/nginx/ivalora_error.log;
}
```

**Keputusan penting:**  
VPS ini tidak mendukung IPv6 → `listen [::]:80;` TIDAK dimasukkan ke config (akan error `socket() [::]:80 failed (97: Address family not supported)`). Hanya `listen 80;` (IPv4).

---

## 5. App Directory Structure

```
/var/www/ivalora/
└── dist/
    └── index.html   ← test page (akan diganti dist/ asli saat Phase 2)
```

**Permissions:**
```bash
chown -R ivalora:www-data /var/www/ivalora
chmod -R 755 /var/www/ivalora
usermod -aG www-data ivalora
```

**Test HTML** sementara tersedia di `/var/www/ivalora/dist/index.html` menampilkan "IVALORA GADGET — Server berjalan dengan baik."

---

## 6. fail2ban Configuration

**File:** `/etc/fail2ban/jail.d/sshd.local`

```ini
[sshd]
enabled  = true
port     = ssh
filter   = sshd
logpath  = /var/log/auth.log
maxretry = 5
bantime  = 3600
findtime = 600
```

**Artinya:**
- 5 kali gagal login SSH dalam 10 menit → IP di-ban selama 1 jam
- Status: `fail2ban-client status sshd` → jail aktif, 0 banned (normal)

---

## 7. Automatic Security Updates

```bash
apt-get install -y unattended-upgrades apt-listchanges
systemctl enable unattended-upgrades
```

**Status:** `active (running)` — security patches dari Ubuntu akan auto-apply tanpa intervensi manual.

---

## 8. SSH Deploy Key (untuk GitHub Actions)

Key type: Ed25519 (lebih kuat dan lebih kecil dari RSA)

**Lokasi di VPS:**
```
~/.ssh/github_deploy      ← private key
~/.ssh/github_deploy.pub  ← public key
~/.ssh/authorized_keys    ← public key sudah ditambahkan
```

**Public key:**
```
ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIBcz9E+FMkz76YwprKENxr3SrwX6ks1gvRMxuGq7PqWU github-actions-deploy@ivalora
```

**Private key** (untuk GitHub Secret `VPS_SSH_KEY`):
```
-----BEGIN OPENSSH PRIVATE KEY-----
b3BlbnNzaC1rZXktdjEAAAAABG5vbmUAAAAEbm9uZQAAAAAAAAABAAAAMwAAAAtzc2gtZW
QyNTUxOQAAACAXM/RPhTJM++mMKayhDca90q8F+pLNYL0TMbhquz6llAAAAKAsRgsPLEYL
DwAAAAtzc2gtZWQyNTUxOQAAACAXM/RPhTJM++mMKayhDca90q8F+pLNYL0TMbhquz6llA
AAAEDDx8fyYHtcBHy6NODtkyhyMM0kbytnTWy3w2Hm1yaaDRcz9E+FMkz76YwprKENxr3S
rwX6ks1gvRMxuGq7PqWUAAAAHWdpdGh1Yi1hY3Rpb25zLWRlcGxveUBpdmFsb3Jh
-----END OPENSSH PRIVATE KEY-----
```

> **PENTING:** Simpan private key ini di tempat aman. Jangan pernah commit ke Git.

---

## 9. Services on Boot

```bash
systemctl enable nginx
systemctl enable fail2ban
systemctl enable unattended-upgrades
```

Semua service akan otomatis start saat VPS reboot.

---

## 10. HTTP Test Result

```bash
curl -s -o /dev/null -w '%{http_code}' http://localhost/
# Output: 200

curl -s http://localhost/ | grep '<title>'
# Output: <title>IVALORA GADGET</title>
```

**Browser test:** http://210.79.190.214 → halaman "IVALORA GADGET — Server berjalan dengan baik."

---

## 11. Apa yang BELUM Dikerjakan di Phase 1

| Item | Alasan | Di-handle di Phase mana |
|---|---|---|
| SSL / HTTPS | Butuh domain dulu (DNS A record → 210.79.190.214) | Phase 4 (setelah domain ready) |
| SSH key-only login | Aman, tapi nanti setelah GitHub Actions verified dulu | Phase 4 |
| Disable root SSH | Sudah default disable di Ubuntu 24.04 (cek: `PermitRootLogin no`) | ✅ Sudah aman |
| Cloudflare CDN | Opsional, bisa kapanpun | Phase 5 / opsional |
| Domain setup | Di luar scope VPS — tergantung registrar | Adit setup sendiri |

---

## 12. GitHub Secrets yang Dibutuhkan

Untuk Phase 3 (CI/CD), tambahkan di `github.com/portodit/IVALORA-GADGET/settings/secrets`:

| Secret | Value |
|---|---|
| `VPS_HOST` | `210.79.190.214` |
| `VPS_USER` | `ivalora` |
| `VPS_SSH_KEY` | (private key dari section 8 atas) |
| `VITE_SUPABASE_URL` | `https://mreqldvlkkedcgyxcaon.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | (dari .env) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | (dari .env) |

---

## NEXT: Phase 2 — Manual First Deploy

Langkah selanjutnya:
1. Build React app secara lokal: `pnpm build` → menghasilkan `dist/`
2. Upload `dist/` ke VPS via `rsync` atau `scp`
3. Verifikasi di browser: http://210.79.190.214
4. Validasi routing SPA bekerja (buka URL langsung, refresh halaman)
