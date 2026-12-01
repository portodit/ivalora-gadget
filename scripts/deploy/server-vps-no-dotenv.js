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
// Dibaca dari environment saat service dijalankan
const API_SECRET   = process.env.API_SECRET;
if (!API_SECRET) {
  console.error('API_SECRET belum di-set. Jalankan dengan: API_SECRET=... node server-vps-no-dotenv.js');
  process.exit(1);
}

console.log('Upload Service starting (V3 Final)...');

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
  // Nginx might double headers if not careful, e.g. "secret, secret"
  let secret = req.headers['x-api-key'] || req.headers['x-api-secret'] || req.query.secret;
  
  if (Array.isArray(secret)) secret = secret[0];
  if (typeof secret === 'string' && secret.includes(',')) {
    secret = secret.split(',')[0].trim();
  }

  if (secret !== API_SECRET) {
    console.log('401 Unauthorized. Received:', secret);
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
};

// ── Multer storage
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const folder = req.params.folder || 'temp';
    const dest = path.join(UPLOAD_DIR, folder);
    cb(null, dest);
  },
  filename: (req, file, cb) => {
    const ext  = path.extname(file.originalname).toLowerCase();
    const name = `${uuidv4()}${ext}`;
    cb(null, name);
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

    res.json({
      success : true,
      filename,
      url: `/uploads/${folder}/${filename}`,
    });
  } catch (err) {
    console.error('Upload error:', err);
    res.status(500).json({ error: err.message });
  }
});

app.get('/health', (req, res) => res.json({ status: 'ok' }));

app.listen(PORT, '127.0.0.1', () => {
  console.log(`IVALORA Upload Service running on port ${PORT}`);
});
