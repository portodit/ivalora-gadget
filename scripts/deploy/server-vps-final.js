const express  = require('express');
const multer   = require('multer');
const { v4: uuidv4 } = require('uuid');
const path     = require('path');
const fs       = require('fs');
const sharp    = require('sharp');

const app  = express();
const PORT = 3001;
const UPLOAD_DIR  = '/var/www/ivalora/uploads';
const MAX_SIZE_MB  = 10;
const API_SECRET   = process.env.API_SECRET;
if (!API_SECRET) {
  console.error('API_SECRET belum di-set. Jalankan dengan: API_SECRET=... node server-vps-final.js');
  process.exit(1);
}

console.log('Upload Service starting (V4 - fix same-file sharp error)...');

// ── CORS
app.use((req, res, next) => {
  const allowed = [
    'https://ivaloragadget.com',
    'https://www.ivaloragadget.com',
    'http://ivaloragadget.com',
    'http://www.ivaloragadget.com',
    'http://210.79.190.214',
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
  let secret = req.headers['x-api-key'] || req.headers['x-api-secret'] || req.query.secret;
  if (!secret) {
    const auth = req.headers.authorization;
    if (typeof auth === 'string') {
      secret = auth.replace(/^Bearer\s+/i, '').trim();
    }
  }
  if (Array.isArray(secret)) secret = secret[0];
  if (typeof secret === 'string' && secret.includes(',')) secret = secret.split(',')[0].trim();
  if (secret !== API_SECRET) {
    console.log('401 Unauthorized.');
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
};

// ── Multer: simpan selalu sebagai .tmp agar tidak tabrakan dengan output .webp
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const folder = req.params.folder || 'temp';
    const dest = path.join(UPLOAD_DIR, folder);
    cb(null, dest);
  },
  filename: (req, file, cb) => {
    cb(null, `${uuidv4()}.tmp`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_SIZE_MB * 1024 * 1024 },
});

// ── POST /upload/:folder
app.post('/upload/:folder', authCheck, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Tidak ada file' });

    const folder  = req.params.folder || 'temp';
    const srcPath = req.file.path;
    const isImage = req.file.mimetype.startsWith('image/');
    let filename;

    if (isImage && req.file.mimetype !== 'image/gif') {
      const webpName = `${uuidv4()}.webp`;
      const webpPath = path.join(UPLOAD_DIR, folder, webpName);

      await sharp(srcPath)
        .resize({ width: 1200, height: 1500, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82 })
        .toFile(webpPath);

      fs.unlinkSync(srcPath);
      filename = webpName;
    } else {
      const origExt  = path.extname(req.file.originalname).toLowerCase() || '.bin';
      const finalName = `${uuidv4()}${origExt}`;
      const finalPath = path.join(UPLOAD_DIR, folder, finalName);
      fs.renameSync(srcPath, finalPath);
      filename = finalName;
    }

    res.json({ success: true, filename, url: `/uploads/${folder}/${filename}` });
  } catch (err) {
    console.error('Upload error:', err);
    res.status(500).json({ error: err.message });
  }
});

// ── DELETE /upload/:folder/:filename
app.delete('/upload/:folder/:filename', authCheck, (req, res) => {
  try {
    const filePath = path.join(UPLOAD_DIR, req.params.folder, req.params.filename);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/health', (req, res) => res.json({ status: 'ok' }));

app.listen(PORT, '127.0.0.1', () => {
  console.log(`IVALORA Upload Service running on port ${PORT}`);
  console.log(`Upload dir: ${UPLOAD_DIR}`);
});
