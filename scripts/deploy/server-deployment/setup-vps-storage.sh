#!/bin/bash
# ============================================================
#  IVALORA GADGET — VPS File Storage Setup
#  Alternatif Supabase Storage: simpan PDF/foto langsung di VPS
#
#  Jalankan di VPS sekarang (210.79.190.214)
#  Usage: chmod +x setup-vps-storage.sh && ./setup-vps-storage.sh
# ============================================================

set -euo pipefail
RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'
BLUE='\033[0;34m'; BOLD='\033[1m'; NC='\033[0m'

ok()   { echo -e "${GREEN}[OK]${NC} $1"; }
info() { echo -e "${BLUE}[..] $1${NC}"; }
warn() { echo -e "${YELLOW}[!!] $1${NC}"; }
step() { echo -e "\n${BOLD}${BLUE}=== $1 ===${NC}"; }

UPLOAD_DIR="/var/www/ivalora/uploads"
APP_USER="${APP_USER:-ivlr}"
MAX_UPLOAD_MB=10
UPLOAD_SERVICE_PORT=3001

step "Setup VPS File Storage"
info "Upload dir  : $UPLOAD_DIR"
info "Service port: $UPLOAD_SERVICE_PORT"
info "Max file    : ${MAX_UPLOAD_MB}MB"

# ── STEP 1: Buat direktori upload ────────────────────────────
step "STEP 1: Direktori Upload"

sudo mkdir -p "${UPLOAD_DIR}/products"    # foto produk
sudo mkdir -p "${UPLOAD_DIR}/proofs"      # bukti transfer
sudo mkdir -p "${UPLOAD_DIR}/documents"   # PDF faktur, dll
sudo mkdir -p "${UPLOAD_DIR}/temp"        # temp sebelum divalidasi

sudo chown -R ${APP_USER}:www-data "${UPLOAD_DIR}"
sudo chmod -R 755 "${UPLOAD_DIR}"
sudo chmod 777 "${UPLOAD_DIR}/temp"       # writable oleh upload service

ok "Direktori upload dibuat: ${UPLOAD_DIR}"

# ── STEP 2: Install Node.js (untuk upload service) ───────────
step "STEP 2: Install Node.js"

if ! command -v node &>/dev/null; then
  info "Menginstall Node.js 20 LTS..."
  curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi
ok "Node.js: $(node --version)"
ok "npm: $(npm --version)"

# Install PM2 untuk keep service tetap jalan
if ! command -v pm2 &>/dev/null; then
  info "Menginstall PM2..."
  sudo npm install -g pm2
fi
ok "PM2: $(pm2 --version)"

# ── STEP 3: Buat Upload Service ──────────────────────────────
step "STEP 3: Buat Upload Service (Express.js)"

SERVICE_DIR="/home/${APP_USER}/upload-service"
mkdir -p "$SERVICE_DIR"
cd "$SERVICE_DIR"

# package.json
cat > package.json << 'PKG'
{
  "name": "ivalora-upload-service",
  "version": "1.0.0",
  "description": "IVALORA GADGET File Upload Service",
  "main": "server.js",
  "scripts": { "start": "node server.js" },
  "dependencies": {
    "express": "^4.18.2",
    "multer": "^1.4.5-lts.1",
    "uuid": "^9.0.0",
    "sharp": "^0.33.2"
  }
}
PKG

# Upload server
cat > server.js << 'SERVER'
const express  = require('express');
const multer   = require('multer');
const { v4: uuidv4 } = require('uuid');
const path     = require('path');
const fs       = require('fs');
const sharp    = require('sharp');

const app  = express();
const PORT = process.env.PORT || 3001;
const UPLOAD_DIR  = process.env.UPLOAD_DIR || '/var/www/ivalora/uploads';
const MAX_SIZE_MB  = parseInt(process.env.MAX_SIZE_MB || '10');
const API_SECRET   = process.env.API_SECRET || 'GANTI_INI_DENGAN_SECRET_KUAT';

// ── CORS — izinkan dari domain sendiri
app.use((req, res, next) => {
  const allowed = [
    'https://ivaloragadget.com',
    'https://www.ivaloragadget.com',
    'http://localhost:8080',
    'http://localhost:5173',
  ];
  const origin = req.headers.origin;
  if (allowed.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Api-Secret, x-api-key, X-Api-Key');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

// ── Auth middleware
const authCheck = (req, res, next) => {
  const secret = req.headers['x-api-key'] || req.headers['x-api-secret']
              || req.headers['authorization'] || req.query.secret;
  if (secret !== API_SECRET) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
};

// ── Multer storage
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const folder = req.params.folder || 'temp';
    const allowed = ['products', 'proofs', 'documents', 'temp'];
    const dest = allowed.includes(folder) ? folder : 'temp';
    cb(null, path.join(UPLOAD_DIR, dest));
  },
  filename: (req, file, cb) => {
    const ext  = path.extname(file.originalname).toLowerCase();
    const name = `${uuidv4()}${ext}`;
    cb(null, name);
  },
});

const fileFilter = (req, file, cb) => {
  const allowed = [
    'image/jpeg', 'image/jpg', 'image/png', 'image/webp',
    'application/pdf',
  ];
  if (allowed.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error(`Tipe file tidak diizinkan: ${file.mimetype}`), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: MAX_SIZE_MB * 1024 * 1024 },
});

// ── POST /upload/:folder — Upload file
app.post('/upload/:folder', authCheck, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Tidak ada file' });

    const folder   = req.params.folder || 'temp';
    let   filename = req.file.filename;
    const isImage  = req.file.mimetype.startsWith('image/');

    // Kompres gambar otomatis (kecuali PDF)
    if (isImage && req.file.mimetype !== 'image/gif') {
      const srcPath  = req.file.path;
      const webpName = filename.replace(/\.[^.]+$/, '.webp');
      const webpPath = path.join(UPLOAD_DIR, folder, webpName);

      await sharp(srcPath)
        .resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82 })
        .toFile(webpPath);

      fs.unlinkSync(srcPath); // hapus original
      filename = webpName;
    }

    const fileUrl = `/uploads/${folder}/${filename}`;

    res.json({
      success : true,
      filename,
      folder,
      url      : fileUrl,
      size     : req.file.size,
      mimetype : req.file.mimetype,
    });

  } catch (err) {
    console.error('Upload error:', err);
    res.status(500).json({ error: err.message });
  }
});

// ── DELETE /upload/:folder/:filename — Hapus file
app.delete('/upload/:folder/:filename', authCheck, (req, res) => {
  const { folder, filename } = req.params;
  const allowed = ['products', 'proofs', 'documents', 'temp'];
  if (!allowed.includes(folder)) {
    return res.status(400).json({ error: 'Folder tidak valid' });
  }
  // Sanitize filename - no path traversal
  const safe = path.basename(filename);
  const filepath = path.join(UPLOAD_DIR, folder, safe);

  if (!fs.existsSync(filepath)) {
    return res.status(404).json({ error: 'File tidak ditemukan' });
  }
  fs.unlinkSync(filepath);
  res.json({ success: true, deleted: safe });
});

// ── GET /health
app.get('/health', (req, res) => {
  const stats = {};
  ['products', 'proofs', 'documents'].forEach(f => {
    const dir = path.join(UPLOAD_DIR, f);
    try {
      stats[f] = fs.readdirSync(dir).length + ' files';
    } catch {
      stats[f] = 'error';
    }
  });
  res.json({ status: 'ok', uptime: process.uptime(), storage: stats });
});

// ── Error handler
app.use((err, req, res, _next) => {
  console.error(err);
  res.status(400).json({ error: err.message });
});

app.listen(PORT, '127.0.0.1', () => {
  console.log(`IVALORA Upload Service running on port ${PORT}`);
  console.log(`Upload dir: ${UPLOAD_DIR}`);
});
SERVER

ok "server.js dibuat"

# Install dependencies
info "Install npm dependencies..."
npm install --save 2>&1 | tail -3
ok "Dependencies terinstall"

# ── STEP 4: Buat .env untuk service ──────────────────────────
step "STEP 4: Konfigurasi Upload Service"

# Generate API secret
API_SECRET=$(openssl rand -hex 24)

cat > .env << ENV
PORT=${UPLOAD_SERVICE_PORT}
UPLOAD_DIR=${UPLOAD_DIR}
MAX_SIZE_MB=${MAX_UPLOAD_MB}
API_SECRET=${API_SECRET}
ENV

chmod 600 .env
ok "API Secret digenerate: ${API_SECRET}"
warn "Simpan API Secret ini! Tambahkan ke Supabase Secrets sebagai UPLOAD_API_SECRET"
warn "Dan tambahkan ke GitHub Secrets: VITE_UPLOAD_API_SECRET"

# ── STEP 5: Jalankan dengan PM2 ──────────────────────────────
step "STEP 5: Jalankan Upload Service via PM2"

pm2 delete ivalora-upload 2>/dev/null || true
pm2 start server.js \
  --name ivalora-upload \
  --env production \
  --log /var/log/ivalora-upload.log \
  --error /var/log/ivalora-upload-error.log
pm2 save
pm2 startup 2>&1 | grep -E "sudo|systemctl" | head -3 || true

ok "PM2: upload service jalan"
pm2 show ivalora-upload | head -15

# ── STEP 6: Update nginx ──────────────────────────────────────
step "STEP 6: Update nginx config"

NGINX_CONF="/etc/nginx/sites-available/ivalora"
sudo tee "$NGINX_CONF" > /dev/null << NGINX
server {
    listen 80;
    server_name ivaloragadget.com www.ivaloragadget.com 210.79.190.214;

    root /var/www/ivalora/current/dist;
    index index.html;

    # ── Upload API — proxy ke Node.js service
    location /upload-api/ {
        proxy_pass http://127.0.0.1:${UPLOAD_SERVICE_PORT}/;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;

        # Max upload size
        client_max_body_size ${MAX_UPLOAD_MB}m;
        proxy_read_timeout 60s;
    }

    # ── Serve uploaded files langsung dari disk (read-only, no auth needed untuk GET)
    location /uploads/ {
        alias ${UPLOAD_DIR}/;
        expires 1y;
        add_header Cache-Control "public";
        add_header X-Content-Type-Options "nosniff";

        # Hanya allow GET (tidak bisa didelete via URL langsung)
        limit_except GET {
            deny all;
        }
    }

    # ── SPA fallback
    location / {
        try_files \$uri \$uri/ /index.html;
    }

    location ~* \\.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot|webp)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;

    gzip on;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml text/javascript;
    gzip_vary on;
    gzip_min_length 1024;

    client_max_body_size ${MAX_UPLOAD_MB}m;

    access_log /var/log/nginx/ivalora_access.log;
    error_log  /var/log/nginx/ivalora_error.log;
}
NGINX

sudo nginx -t && sudo systemctl reload nginx
ok "nginx di-update dan di-reload"

# ── STEP 7: Test ─────────────────────────────────────────────
step "STEP 7: Test"

sleep 2

# Test health endpoint
HEALTH=$(curl -s http://localhost:${UPLOAD_SERVICE_PORT}/health 2>/dev/null)
if echo "$HEALTH" | grep -q '"ok"'; then
  ok "Upload service health: OK"
  echo "  $HEALTH" | python3 -m json.tool 2>/dev/null || echo "  $HEALTH"
else
  warn "Health check gagal. Cek: pm2 logs ivalora-upload"
fi

# Test nginx proxy
HTTP=$(curl -s -o /dev/null -w "%{http_code}" http://localhost/upload-api/health)
if [ "$HTTP" = "200" ]; then
  ok "nginx proxy ke upload service: OK (HTTP $HTTP)"
else
  warn "nginx proxy: HTTP $HTTP"
fi

# ── RINGKASAN ─────────────────────────────────────────────────
step "SELESAI"

cat << SUMMARY

${BOLD}Upload Service siap!${NC}

Endpoint upload:
  POST   http://ivaloragadget.com/upload-api/upload/products
  POST   http://ivaloragadget.com/upload-api/upload/proofs
  POST   http://ivaloragadget.com/upload-api/upload/documents
  DELETE http://ivaloragadget.com/upload-api/upload/:folder/:filename
  GET    http://ivaloragadget.com/upload-api/health

Akses file yang sudah diupload:
  https://ivaloragadget.com/uploads/products/[uuid].webp
  https://ivaloragadget.com/uploads/proofs/[uuid].webp
  https://ivaloragadget.com/uploads/documents/[uuid].pdf

Header wajib saat upload:
  X-Api-Secret: ${API_SECRET}

Direktori di VPS:
  ${UPLOAD_DIR}/products/    ← foto produk (auto-compress ke WebP)
  ${UPLOAD_DIR}/proofs/      ← bukti transfer
  ${UPLOAD_DIR}/documents/   ← PDF faktur dll
  ${UPLOAD_DIR}/temp/        ← upload sementara

Monitoring:
  pm2 status
  pm2 logs ivalora-upload
  pm2 monit

${YELLOW}LANGKAH SELANJUTNYA DI FRONTEND:${NC}
  1. Tambahkan VITE_UPLOAD_URL=https://ivaloragadget.com/upload-api ke .env
  2. Tambahkan VITE_UPLOAD_SECRET=[secret di atas] ke .env
  3. Ganti Supabase Storage upload call ke endpoint VPS ini
SUMMARY
