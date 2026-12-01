#!/bin/bash
# ============================================================
#  IVALORA GADGET — Supabase Cloud → Self-hosted Migration
#  Jalankan di VPS BARU (bukan VPS sekarang) dengan RAM >= 4GB
#
#  Usage:
#    chmod +x migrate-supabase.sh
#    ./migrate-supabase.sh
# ============================================================

set -euo pipefail

# ── WARNA OUTPUT ─────────────────────────────────────────────
RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'
BLUE='\033[0;34m'; BOLD='\033[1m'; NC='\033[0m'

ok()   { echo -e "${GREEN}[OK]${NC} $1"; }
info() { echo -e "${BLUE}[..] $1${NC}"; }
warn() { echo -e "${YELLOW}[!!] $1${NC}"; }
fail() { echo -e "${RED}[FAIL] $1${NC}"; exit 1; }
step() { echo -e "\n${BOLD}${BLUE}=== $1 ===${NC}"; }

# ── KONFIGURASI — dari environment variable ───────────────────
SUPABASE_CLOUD_PROJECT_REF="mreqldvlkkedcgyxcaon"
SUPABASE_CLOUD_URL="https://mreqldvlkkedcgyxcaon.supabase.co"

# Semua secret diambil dari env. Lihat docs/ops/server-deployment/supabase-cloud-to-selfhosted-migration.md
SUPABASE_ACCESS_TOKEN="${SUPABASE_ACCESS_TOKEN:-}"
SUPABASE_SERVICE_ROLE_KEY="${SUPABASE_SERVICE_ROLE_KEY:-}"
CLOUD_DB_PASSWORD="${CLOUD_DB_PASSWORD:-}"

require_env() {
  [ -n "${!1:-}" ] || fail "Env var $1 wajib diisi. Contoh: export $1=... (lihat docs/ops/server-deployment/supabase-cloud-to-selfhosted-migration.md)"
}

# Domain untuk self-hosted
DOMAIN="ivaloragadget.com"
API_DOMAIN="api.${DOMAIN}"

BACKUP_DIR="${HOME}/ivalora_migration_$(date +%Y%m%d_%H%M)"
# ─────────────────────────────────────────────────────────────

echo -e "${BOLD}"
cat << 'BANNER'
  _____   _____   ___   _     ___  ____      _
 |_   _| |  __ \ / _ \ | |   / _ \|  _ \    / \
   | |   | |__) | | | || |  | | | | |_) |  / _ \
   | |   |  ___/| |_| || |__| |_| |  _ <  / ___ \
   |_|   |_|     \___/ |_____\___/|_| \_\/_/   \_\

  Supabase Cloud → Self-hosted Migration Script
  Versi: 1.0 | IVALORA GADGET IT DEV
BANNER
echo -e "${NC}"

# ── PREFLIGHT CHECK ───────────────────────────────────────────
step "PREFLIGHT: Cek env & spesifikasi VPS"

require_env SUPABASE_ACCESS_TOKEN
require_env SUPABASE_SERVICE_ROLE_KEY
require_env CLOUD_DB_PASSWORD

RAM_MB=$(free -m | awk '/^Mem:/{print $2}')
DISK_GB=$(df -BG / | awk 'NR==2{print $4}' | tr -d 'G')
info "RAM tersedia: ${RAM_MB} MB"
info "Disk tersedia: ${DISK_GB} GB"

if [ "$RAM_MB" -lt 3500 ]; then
  fail "RAM kurang dari 4GB (ada ${RAM_MB}MB). Self-hosted Supabase butuh min 4GB."
fi
if [ "$DISK_GB" -lt 20 ]; then
  fail "Disk kurang dari 20GB. Tersedia: ${DISK_GB}GB."
fi
ok "Spesifikasi VPS memenuhi syarat"

# ── STEP 1: Install Dependencies ─────────────────────────────
step "STEP 1: Install Docker & Tools"

if ! command -v docker &>/dev/null; then
  info "Menginstall Docker..."
  curl -fsSL https://get.docker.com | sh
  sudo usermod -aG docker "$USER"
  sudo systemctl enable docker
  sudo systemctl start docker
  ok "Docker terinstall: $(docker --version)"
else
  ok "Docker sudah ada: $(docker --version)"
fi

if ! command -v docker-compose &>/dev/null && ! docker compose version &>/dev/null 2>&1; then
  info "Menginstall Docker Compose plugin..."
  sudo apt-get install -y docker-compose-plugin
fi
ok "Docker Compose: $(docker compose version --short 2>/dev/null || docker-compose --version)"

# Install tools lain
sudo apt-get install -y -qq postgresql-client jq curl wget unzip
ok "Tools: postgresql-client, jq, curl, wget"

# Install Supabase CLI
if ! command -v supabase &>/dev/null; then
  info "Menginstall Supabase CLI..."
  curl -fsSL https://supabase.com/install.sh | sh
  export PATH="$HOME/.local/bin:$PATH"
fi
ok "Supabase CLI: $(supabase --version 2>/dev/null || echo 'installed')"

# ── STEP 2: Buat Backup Directory ────────────────────────────
step "STEP 2: Persiapan Backup"
mkdir -p "$BACKUP_DIR"/{database,auth,storage,functions,config}
info "Backup dir: $BACKUP_DIR"

# ── STEP 3: Export Database dari Cloud ───────────────────────
step "STEP 3: Export Database dari Supabase Cloud"

CLOUD_DB_URL="postgresql://postgres.${SUPABASE_CLOUD_PROJECT_REF}:${CLOUD_DB_PASSWORD}@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres"
DUMP_FILE="${BACKUP_DIR}/database/ivalora_full_$(date +%Y%m%d_%H%M).dump"

info "Dump database (ini bisa makan waktu beberapa menit)..."
pg_dump \
  "$CLOUD_DB_URL" \
  --format=custom \
  --file="$DUMP_FILE" \
  --verbose \
  --no-owner \
  --no-privileges \
  2>&1 | tail -5

DUMP_SIZE=$(du -sh "$DUMP_FILE" | cut -f1)
ok "Database dump selesai: $DUMP_FILE ($DUMP_SIZE)"

# Dump schema only (untuk referensi)
pg_dump "$CLOUD_DB_URL" --schema-only \
  -f "${BACKUP_DIR}/database/schema_only.sql" 2>/dev/null || true
ok "Schema dump: ${BACKUP_DIR}/database/schema_only.sql"

# ── STEP 4: Export Auth Users ────────────────────────────────
step "STEP 4: Export Auth Users"

info "Mengambil data auth users..."
curl -s \
  "https://api.supabase.com/v1/projects/${SUPABASE_CLOUD_PROJECT_REF}/auth/users?page=1&per_page=1000" \
  -H "Authorization: Bearer ${SUPABASE_ACCESS_TOKEN}" \
  -o "${BACKUP_DIR}/auth/users.json"

USER_COUNT=$(jq '.users | length' "${BACKUP_DIR}/auth/users.json" 2>/dev/null || echo "?")
ok "Auth users exported: ${USER_COUNT} users → ${BACKUP_DIR}/auth/users.json"

# ── STEP 5: Export Storage Files ─────────────────────────────
step "STEP 5: Export Storage Files"

info "Mengambil daftar bucket..."
curl -s \
  "${SUPABASE_CLOUD_URL}/storage/v1/bucket" \
  -H "Authorization: Bearer ${SUPABASE_SERVICE_ROLE_KEY}" \
  -o "${BACKUP_DIR}/storage/buckets.json"

BUCKETS=$(jq -r '.[].name' "${BACKUP_DIR}/storage/buckets.json" 2>/dev/null)
if [ -z "$BUCKETS" ]; then
  warn "Tidak ada bucket storage atau gagal mengambil daftar bucket"
else
  for BUCKET in $BUCKETS; do
    info "Download bucket: $BUCKET"
    mkdir -p "${BACKUP_DIR}/storage/${BUCKET}"

    # List semua file di bucket
    curl -s \
      "${SUPABASE_CLOUD_URL}/storage/v1/object/list/${BUCKET}" \
      -H "Authorization: Bearer ${SUPABASE_SERVICE_ROLE_KEY}" \
      -H "Content-Type: application/json" \
      -d '{"prefix": "", "limit": 1000}' \
      -o "${BACKUP_DIR}/storage/${BUCKET}_files.json"

    # Download setiap file
    FILE_COUNT=0
    while IFS= read -r FILE_PATH; do
      if [ -n "$FILE_PATH" ] && [ "$FILE_PATH" != "null" ]; then
        LOCAL_FILE="${BACKUP_DIR}/storage/${BUCKET}/${FILE_PATH//\//_}"
        curl -s \
          "${SUPABASE_CLOUD_URL}/storage/v1/object/${BUCKET}/${FILE_PATH}" \
          -H "Authorization: Bearer ${SUPABASE_SERVICE_ROLE_KEY}" \
          -o "$LOCAL_FILE" 2>/dev/null
        FILE_COUNT=$((FILE_COUNT + 1))
      fi
    done < <(jq -r '.[].name // empty' "${BACKUP_DIR}/storage/${BUCKET}_files.json" 2>/dev/null)

    ok "Bucket '$BUCKET': $FILE_COUNT file didownload"
  done
fi

# ── STEP 6: Backup Edge Functions ────────────────────────────
step "STEP 6: Backup Edge Functions"
# Functions sudah ada di repo git — ini hanya untuk konfirmasi
info "Edge Functions ada di supabase/functions/ di repository git"
info "Pastikan repo sudah di-clone ke VPS baru sebelum deploy functions"
ok "9 Edge Functions: doku-callback, doku-check-order, doku-create-checkout,"
ok "  doku-snap-token, doku-void-checkout, get-recaptcha-sitekey,"
ok "  manage-customer, send-login-otp, verify-login-otp"

# ── STEP 7: Clone & Setup Supabase Self-hosted ───────────────
step "STEP 7: Setup Supabase Self-hosted"

SUPABASE_DOCKER_DIR="${HOME}/supabase-selfhosted"
if [ -d "$SUPABASE_DOCKER_DIR" ]; then
  warn "Directory $SUPABASE_DOCKER_DIR sudah ada, skip clone"
else
  info "Clone Supabase..."
  git clone --depth 1 https://github.com/supabase/supabase "$SUPABASE_DOCKER_DIR"
fi

cd "${SUPABASE_DOCKER_DIR}/docker"
cp .env.example .env 2>/dev/null || true

# Generate secrets
JWT_SECRET=$(openssl rand -base64 32)
POSTGRES_PASS=$(openssl rand -hex 16)
DASHBOARD_PASS=$(openssl rand -hex 12)

# Tulis secrets ke file aman
cat > "${BACKUP_DIR}/config/generated_secrets.txt" << SECRETS
# SIMPAN FILE INI DI TEMPAT AMAN - JANGAN COMMIT KE GIT
# Generated: $(date)

POSTGRES_PASSWORD=${POSTGRES_PASS}
JWT_SECRET=${JWT_SECRET}
DASHBOARD_USERNAME=admin
DASHBOARD_PASSWORD=${DASHBOARD_PASS}

# ANON_KEY dan SERVICE_ROLE_KEY perlu di-generate manual
# Ikuti panduan: https://supabase.com/docs/guides/self-hosting/docker#generate-api-keys
# JWT Payload untuk ANON_KEY:
# {"role": "anon", "iss": "supabase", "iat": $(date +%s), "exp": $(($(date +%s) + 315360000))}
SECRETS

chmod 600 "${BACKUP_DIR}/config/generated_secrets.txt"
ok "Secrets digenerate → ${BACKUP_DIR}/config/generated_secrets.txt"

# Update .env dasar
sed -i "s/POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=${POSTGRES_PASS}/" .env
sed -i "s|SITE_URL=.*|SITE_URL=https://${DOMAIN}|" .env
sed -i "s|API_EXTERNAL_URL=.*|API_EXTERNAL_URL=https://${API_DOMAIN}|" .env
sed -i "s/DASHBOARD_USERNAME=.*/DASHBOARD_USERNAME=admin/" .env
sed -i "s/DASHBOARD_PASSWORD=.*/DASHBOARD_PASSWORD=${DASHBOARD_PASS}/" .env

warn "PENTING: Edit ${SUPABASE_DOCKER_DIR}/docker/.env"
warn "  - Tambahkan ANON_KEY dan SERVICE_ROLE_KEY (generate manual)"
warn "  - Tambahkan SMTP settings"
warn "  - Tambahkan JWT_SECRET=${JWT_SECRET}"

# ── STEP 8: Jalankan Supabase ─────────────────────────────────
step "STEP 8: Jalankan Supabase Self-hosted"

info "Pulling Docker images (ini bisa 5-10 menit pertama kali)..."
docker compose pull 2>&1 | tail -3

info "Starting containers..."
docker compose up -d

info "Menunggu PostgreSQL siap (30 detik)..."
sleep 30

# Cek semua container jalan
RUNNING=$(docker compose ps --status running --format json 2>/dev/null | jq '. | length' 2>/dev/null || \
          docker compose ps | grep -c "Up" || echo "?")
ok "Containers running: $RUNNING"
docker compose ps

# ── STEP 9: Import Database ───────────────────────────────────
step "STEP 9: Import Database ke Self-hosted"

info "Import database dari dump file..."
docker exec -i supabase-db psql -U postgres -d postgres \
  -c "SELECT 1" > /dev/null 2>&1 || {
  warn "PostgreSQL belum siap, tunggu 30 detik lagi..."
  sleep 30
}

# Restore
pg_restore \
  --host=localhost \
  --port=5432 \
  --username=postgres \
  --dbname=postgres \
  --verbose \
  --no-owner \
  --no-privileges \
  --single-transaction \
  "$DUMP_FILE" \
  2>&1 | tail -10

ok "Database berhasil diimport"

# Verifikasi tabel
TABLE_COUNT=$(docker exec supabase-db psql -U postgres -d postgres -t \
  -c "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public';" 2>/dev/null | tr -d ' ')
ok "Tabel di database: $TABLE_COUNT tabel"

# ── STEP 10: Deploy Edge Functions ───────────────────────────
step "STEP 10: Deploy Edge Functions"

warn "Edge Functions perlu di-deploy manual setelah Supabase CLI di-link ke instance lokal"
info "Langkah:"
info "  1. cd /path/to/IVALORA-GADGET (repo git)"
info "  2. supabase link --project-ref local --local"
info "  3. supabase functions deploy --local (semua functions sekaligus)"

# ── STEP 11: Ringkasan & Langkah Selanjutnya ─────────────────
step "SELESAI — Ringkasan"

echo ""
echo -e "${GREEN}${BOLD}Backup tersimpan di: ${BACKUP_DIR}${NC}"
echo ""
echo -e "${BOLD}Isi backup:${NC}"
ls -lh "${BACKUP_DIR}/database/"
ls -lh "${BACKUP_DIR}/auth/"
ls -lh "${BACKUP_DIR}/storage/" 2>/dev/null || true
echo ""
echo -e "${BOLD}Secrets: ${BACKUP_DIR}/config/generated_secrets.txt${NC}"
echo ""
echo -e "${YELLOW}${BOLD}LANGKAH MANUAL YANG MASIH PERLU DILAKUKAN:${NC}"
cat << NEXT
  1. Edit ${SUPABASE_DOCKER_DIR}/docker/.env:
     - Set ANON_KEY (generate di jwt.io dengan JWT_SECRET)
     - Set SERVICE_ROLE_KEY (generate di jwt.io)
     - Set SMTP_HOST, SMTP_USER, SMTP_PASS (untuk OTP email)

  2. Restart setelah update .env:
     cd ${SUPABASE_DOCKER_DIR}/docker && docker compose restart

  3. Deploy Edge Functions:
     cd ~/IVALORA-GADGET
     supabase functions deploy --local

  4. Set secrets di self-hosted:
     supabase secrets set DOKU_CLIENT_ID="..." --local
     (set semua secrets lama)

  5. Update .env di project React:
     VITE_SUPABASE_URL="https://${API_DOMAIN}"
     VITE_SUPABASE_ANON_KEY="[ANON_KEY baru]"

  6. Rebuild & deploy frontend:
     pnpm build && python phase2_deploy.py

  7. Update DOKU webhook URL di dashboard DOKU:
     https://${API_DOMAIN}/functions/v1/doku-callback

  8. TEST MENYELURUH sebelum cutover
NEXT

echo ""
ok "Migration script selesai dijalankan!"
