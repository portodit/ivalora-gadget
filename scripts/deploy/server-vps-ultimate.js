require('dotenv').config();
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
// Fallback to the known secret if env is missing for any reason
const API_SECRET   = process.env.API_SECRET;
if (!API_SECRET) {
  console.error('API_SECRET belum di-set. Jalankan dengan: API_SECRET=... node server-vps-ultimate.js');
  process.exit(1);
}

console.log('Upload Service starting...');
console.log('Port:', PORT);
console.log('Upload Dir:', UPLOAD_DIR);
console.log('API Secret (last 4):', API_SECRET.slice(-4));

// ── CORS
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
  const secret = req.headers['x-api-key'] || req.headers['x-api-secret'] || req.query.secret;
  
  if (secret !== API_SECRET) {
    console.log('Unauthorized access attempt from:', req.ip, 'Received Secret:', secret ? 'EXISTS' : 'MISSING');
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

// ── POST /upload/:folder
app.post('/upload/:folder', authCheck, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Tidak ada file' });

    const folder   = req.params.folder || 'temp';
    let   filename = req.file.filename;
    const isImage  = req.file.mimetype.startsWith('image/');

    if (isImage && req.file.mimetype !== 'image/gif') {
      const srcPath  = req.file.path;
      const webpName = filename.replace(/\.[^.]+$/, '.webp');
      const webpPath = path.join(UPLOAD_DIR, folder, webpName);

      await sharp(srcPath)
        .resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82 })
        .toFile(webpPath);

      fs.unlinkSync(srcPath);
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

// ── DELETE /upload/:folder/:filename
app.delete('/upload/:folder/:filename', authCheck, (req, res) => {
  const { folder, filename } = req.params;
  const allowed = ['products', 'proofs', 'documents', 'temp'];
  if (!allowed.includes(folder)) {
    return res.status(400).json({ error: 'Folder tidak valid' });
  }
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

app.use((err, req, res, _next) => {
  console.error(err);
  res.status(400).json({ error: err.message });
});

app.listen(PORT, '127.0.0.1', () => {
  console.log(`IVALORA Upload Service running on port ${PORT}`);
});
