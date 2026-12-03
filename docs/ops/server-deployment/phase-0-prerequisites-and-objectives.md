# PHASE 0 — Pre-requisites & Objectives: IVALORA GADGET VPS Deployment

**Dibuat:** 2026-04-12
**Penulis:** Claude (Cloud Architect mode)
**Target VPS:** 210.79.190.214 (user: ivalora)
**Status:** 📋 Planning

---

## 1. OBJECTIVES

### Tujuan Utama
Deploy IVALORA GADGET ke VPS production sehingga bisa diakses dari domain publik, stabil, aman, dan siap dikelola oleh banyak developer.

### Goals per Stakeholder

| Siapa | Goal |
|---|---|
| **Owner / Adit** | Aplikasi live di domain, bisa diakses kasir di semua cabang |
| **Developer lain** | Push ke GitHub → perubahan langsung naik ke server otomatis |
| **Sistem** | Uptime tinggi, data tidak hilang, bisa rollback kalau ada masalah |

---

## 2. ARSITEKTUR YANG DIPILIH

```
┌─────────────────────────────────────────────────────────────┐
│  DEVELOPER MACHINE                                          │
│  git push → GitHub (main branch)                           │
└──────────────────────────┬──────────────────────────────────┘
                           │ GitHub Actions (CI/CD)
                           ▼
┌─────────────────────────────────────────────────────────────┐
│  VPS 210.79.190.214                                         │
│                                                             │
│  ┌─────────────────────────────────────────────────────┐   │
│  │  nginx (port 80/443)                                │   │
│  │  ├── /           → /var/www/ivalora/dist/ (SPA)     │   │
│  │  └── SSL via Let's Encrypt (Certbot)                │   │
│  └─────────────────────────────────────────────────────┘   │
│                                                             │
│  ┌─────────────────────────────────────────────────────┐   │
│  │  Static files: React build output (dist/)           │   │
│  │  Built by CI/CD pipeline, NO Node.js needed         │   │
│  └─────────────────────────────────────────────────────┘   │
└──────────────────────────┬──────────────────────────────────┘
                           │ HTTPS API calls (dari browser)
                           ▼
┌─────────────────────────────────────────────────────────────┐
│  SUPABASE CLOUD (mreqldvlkkedcgyxcaon.supabase.co)         │
│  ├── PostgreSQL Database                                    │
│  ├── Auth (JWT)                                             │
│  ├── Edge Functions (9 Deno functions)                      │
│  └── Storage                                                │
└─────────────────────────────────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────┐
│  DOKU Payment Gateway (api.doku.com)                        │
└─────────────────────────────────────────────────────────────┘
```

### Kenapa Arsitektur Ini?

**VPS hanya untuk serve static files.** React + Vite menghasilkan `dist/` — HTML, CSS, JS murni. Tidak butuh Node.js runtime di server. nginx cukup.

**Supabase tetap di cloud.** Alasan kuat:
- Self-host Supabase butuh **min 4GB RAM** (PostgreSQL + Kong + GoTrue + Realtime + Storage + PostgREST)
- Supabase cloud sudah include: backup harian, WAL archiving, point-in-time recovery, auto-scaling
- Zero ops burden — tidak perlu update, patch, monitor stack sendiri
- Free tier mencukupi untuk skala toko (50K baris, 500MB storage, 2GB bandwidth)

---

## 3. KEPUTUSAN ARSITEKTUR KRITIS

### ❌ TIDAK Pakai Supabase Self-Hosted di VPS yang Sama
**Risiko jika ditaruh satu VPS:**
- Single point of failure — VPS down → semua down (frontend + backend + DB sekaligus)
- RAM VPS standar (1-2GB) tidak cukup untuk stack Supabase
- Backup jauh lebih kompleks (harus setup pg_dump cron sendiri)
- Update Supabase self-hosted = risiko breaking changes

**Kesimpulan: Supabase cloud AMAN dan LEBIH BAIK dari self-host untuk skala ini.**

### ✅ PAKAI Docker untuk Konsistensi Build
Bukan untuk run aplikasi di production, tapi untuk **build environment yang reproducible**:
```
Developer A (Windows) + Developer B (Mac) + CI/CD (Ubuntu)
→ semua build dengan Docker → output dist/ identik
```

Nginx di VPS langsung serve `dist/` — tidak butuh container runtime di production.

### ✅ PAKAI GitHub Actions untuk CI/CD
Setiap `git push` ke `main`:
1. Build React app di runner GitHub (gratis)
2. Deploy `dist/` ke VPS via SSH
3. Reload nginx

Developer cukup `git push` — tidak perlu SSH ke server manual.

---

## 4. STACK YANG PERLU DIINSTALL DI VPS

### Wajib
| Tool | Versi | Fungsi |
|---|---|---|
| **nginx** | Latest stable | Web server / reverse proxy |
| **certbot** | Latest | SSL gratis via Let's Encrypt |
| **git** | 2.x | Pull dari GitHub (opsional jika pakai rsync) |
| **ufw** | Built-in Ubuntu | Firewall |
| **fail2ban** | Latest | Proteksi brute force SSH |

### Opsional tapi Direkomendasikan
| Tool | Fungsi |
|---|---|
| **Docker** | Build environment lokal yang konsisten |
| **pnpm** | Package manager (hanya jika build di VPS, bukan via CI/CD) |
| **Node.js 20 LTS** | Hanya jika build di VPS langsung |

### TIDAK Perlu di VPS
- PostgreSQL (ada di Supabase cloud)
- Redis (tidak dipakai)
- Node.js runtime (SPA = static files)
- PM2 / Forever (tidak ada server process)

---

## 5. KEBUTUHAN DOMAIN

Sebelum deploy, perlu:
- [ ] Domain (contoh: `ivalora.id` atau subdomain `app.ivalora.id`)
- [ ] DNS A record → `210.79.190.214`
- [ ] SSL certificate (via Certbot/Let's Encrypt — gratis, auto-renew)

Kalau belum ada domain, bisa akses via IP dulu (HTTP only, tanpa SSL).

---

## 6. MULTI-DEVELOPER WORKFLOW

```
Developer 1 ──┐
Developer 2 ──┤──→ GitHub (main) ──→ GitHub Actions ──→ VPS
Developer 3 ──┘
```

### Branch Strategy
```
main        → production (auto-deploy ke VPS)
develop     → staging (opsional, deploy ke subdomain staging.ivalora.id)
feat/xxx    → per-feature (PR ke develop)
```

### Akses VPS untuk Developer
- Developer TIDAK perlu akses SSH langsung ke VPS
- Semua perubahan lewat GitHub → otomatis naik
- Hanya sysadmin (Adit) yang perlu SSH akses

---

## 7. RENCANA BACKUP & DISASTER RECOVERY

### Frontend (Static Files)
- Source of truth = **GitHub repository**
- Kalau VPS rusak: `git clone` + build + deploy ulang → selesai dalam 10 menit
- Tidak ada state di VPS frontend yang perlu dibackup

### Database (Supabase Cloud)
| Jenis Backup | Frekuensi | Retensi | Cara |
|---|---|---|---|
| **Supabase built-in** | Harian (otomatis) | 7 hari (free) / 30 hari (Pro) | Dashboard → Backups |
| **Manual snapshot** | Sebelum schema changes | Selamanya | `supabase db dump` atau Management API |
| **Point-in-time recovery** | Continuous (Pro tier) | 7 hari | Supabase dashboard |

**Rekomendasi:**
- Upgrade ke **Supabase Pro ($25/bulan)** saat sudah production untuk:
  - PITR (point-in-time recovery)
  - 8GB database
  - No pause (free tier pause setelah 1 minggu inactive)
  - Daily backups dengan 30 hari retensi

### Manual Backup via Management API
```bash
# Export semua data penting
curl -X POST "https://api.supabase.com/v1/projects/mreqldvlkkedcgyxcaon/database/query" \
  -H "Authorization: Bearer <SUPABASE_ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"query": "SELECT * FROM transactions ORDER BY created_at DESC"}'
```

---

## 8. SECURITY CHECKLIST

### VPS Hardening (Phase 4)
- [ ] Disable root SSH login
- [ ] SSH key-only login (disable password auth)
- [ ] UFW firewall: hanya port 22 (SSH), 80 (HTTP), 443 (HTTPS)
- [ ] fail2ban untuk proteksi brute force
- [ ] Automatic security updates (`unattended-upgrades`)
- [ ] HTTPS hanya (redirect HTTP → HTTPS via nginx)

### Application Security
- [ ] Semua Supabase API calls via HTTPS
- [ ] RLS (Row Level Security) aktif di semua tabel
- [ ] Service role key TIDAK di-expose ke frontend (hanya di Edge Functions)
- [ ] CORS dikonfigurasi di Supabase (whitelist domain production)
- [ ] Merchant private keys (DOKU RSA) disimpan di Supabase Secrets, BUKAN di env file
- [ ] `.env` file di `.gitignore` — tidak pernah masuk ke GitHub

### Secrets Management
```
Yang ada di Supabase Secrets (aman, tidak di git):
├── DOKU_CLIENT_ID
├── DOKU_SECRET_KEY  
├── DOKU_ENV
├── SMTP_USER
├── SMTP_PASS
├── DOKU_MERCHANT_PRIVATE_KEY (isi merchant_private_pkcs8.pem)
└── DOKU_MERCHANT_PUBLIC_KEY

Yang ada di GitHub Secrets (untuk CI/CD):
├── VPS_HOST = 210.79.190.214
├── VPS_USER = ivalora
├── VPS_SSH_KEY = (SSH private key untuk deploy)
├── VITE_SUPABASE_URL
├── VITE_SUPABASE_ANON_KEY
└── VITE_SUPABASE_PUBLISHABLE_KEY
```

**PENTING:** Password VPS (`Sura123Baya45`) harus SEGERA diganti ke SSH key authentication setelah setup awal.

---

## 9. MITIGATION PLAN

| Skenario | Dampak | Mitigasi |
|---|---|---|
| **VPS down** | Frontend tidak bisa diakses | Reboot VPS via panel hosting. Data aman di Supabase. |
| **VPS hardware rusak** | Total down | Rebuild dari GitHub dalam 10 menit. DB tidak terpengaruh. |
| **Supabase free tier pause** | Backend down | Upgrade ke Pro, atau manual unpause. **Solusi terbaik: upgrade Pro saat live.** |
| **Deploy gagal** | Versi lama masih jalan | CI/CD tetap serve versi sebelumnya. Rollback via `git revert`. |
| **Breaking DB migration** | Data corrupt | Selalu backup sebelum jalankan migration. Gunakan `ADD COLUMN IF NOT EXISTS`. |
| **DOKU credential expired** | Payment gagal | Monitoring alert + update di Supabase Secrets. |
| **SSL expired** | HTTPS error | Certbot auto-renew. Setup cron check. |
| **DDoS / spam** | Server slow | Cloudflare (free tier) di depan VPS sebagai WAF + CDN. |

---

## 10. FASE DEPLOYMENT

| Phase | Nama | Isi |
|---|---|---|
| **0** | Pre-requisites & Objectives | **File ini** |
| **1** | VPS Initial Setup | Install nginx, SSL, firewall, user setup |
| **2** | Manual First Deploy | Build React, upload ke VPS, test |
| **3** | CI/CD Pipeline | GitHub Actions auto-deploy |
| **4** | Security Hardening | SSH keys, fail2ban, HTTPS enforce |
| **5** | Monitoring & Alerting | Uptime check, error tracking, log management |

---

## 11. ESTIMASI RESOURCES VPS

Untuk serve static files React app (toko single city):
| Resource | Kebutuhan | Rekomendasi VPS |
|---|---|---|
| **CPU** | Minimal (nginx = very low CPU) | 1 vCPU cukup |
| **RAM** | ~100MB untuk nginx + OS | 512MB min, 1GB nyaman |
| **Storage** | `dist/` ~10MB, logs ~100MB/bulan | 20GB SSD cukup untuk 5 tahun |
| **Bandwidth** | ~1-5GB/bulan (SPA load per session kecil) | 100GB/bulan lebih dari cukup |

VPS saat ini sudah memadai untuk production IVALORA Gadget skala single-store hingga multi-branch (5+ cabang).

---

## SUMMARY KEPUTUSAN

| Keputusan | Pilihan | Alasan |
|---|---|---|
| Supabase | ☁️ Cloud (tetap di supabase.com) | Lebih aman, backup otomatis, zero ops |
| Frontend hosting | 🖥️ VPS via nginx | Full kontrol, murah, cepat |
| Build pipeline | ⚙️ GitHub Actions | Gratis, multi-developer, reproducible |
| Container di production | ❌ Tidak pakai Docker di VPS | Static files = tidak perlu runtime |
| Docker untuk build | ✅ Opsional untuk consistency | Penting saat team > 3 developer |
| SSL | 🔒 Let's Encrypt via Certbot | Gratis, auto-renew |
| WAF / CDN | ☁️ Cloudflare free tier | DDoS protection + faster global load |
| Supabase tier | 📈 Upgrade ke Pro saat live | PITR backup + no-pause guarantee |
