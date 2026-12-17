// Penyimpanan unggahan: gambar di-crop (opsional), diperkecil, dan dikompres otomatis dengan sharp.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const sharp = require('sharp');

const uploadDir = path.resolve(process.env.UPLOAD_DIR || path.join(__dirname, '..', 'uploads'));
fs.mkdirSync(path.join(uploadDir, 'images'), { recursive: true });
fs.mkdirSync(path.join(uploadDir, 'docs'), { recursive: true });
fs.mkdirSync(path.join(uploadDir, 'letters'), { recursive: true }); // surat dari pengunjung, tidak disajikan ke publik
fs.mkdirSync(path.join(uploadDir, 'originals'), { recursive: true }); // file asli, tidak disajikan ke publik

const DOC_EXT = ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.zip'];
const RATIOS = { '16:9': 16 / 9, '4:3': 4 / 3, '1:1': 1, '3:4': 3 / 4 };

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024, files: 2 } });

const LETTER_EXT = ['.pdf', '.jpg', '.jpeg', '.png', '.doc', '.docx'];
const letterUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } });
function saveLetter(file) {
  const ext = path.extname(file.originalname).toLowerCase();
  if (!LETTER_EXT.includes(ext)) throw Object.assign(new Error('Format surat harus PDF, JPG, PNG, DOC, atau DOCX.'), { status: 400, expose: true });
  const name = crypto.randomBytes(12).toString('hex') + ext;
  fs.writeFileSync(path.join(uploadDir, 'letters', name), file.buffer);
  return { name, original: path.basename(file.originalname).slice(0, 200) };
}

async function saveImage(file, crop) {
  const id = crypto.randomBytes(12).toString('hex');
  const name = id + '.jpg';
  // Simpan file asli apa adanya (nama sama dengan versi web, ekstensi asli)
  const ext = (path.extname(file.originalname).toLowerCase().replace(/[^.a-z0-9]/g, '') || '.img').slice(0, 8);
  fs.writeFileSync(path.join(uploadDir, 'originals', id + ext), file.buffer);
  let img = sharp(file.buffer, { limitInputPixels: 80e6 }).rotate();
  const r = RATIOS[crop];
  if (r) img = img.resize({ width: 1600, height: Math.round(1600 / r), fit: 'cover', position: 'attention' });
  else img = img.resize({ width: 1600, withoutEnlargement: true });
  await img.jpeg({ quality: 78, mozjpeg: true }).toFile(path.join(uploadDir, 'images', name));
  return name;
}

function saveDoc(file) {
  const ext = path.extname(file.originalname).toLowerCase();
  if (!DOC_EXT.includes(ext)) throw Object.assign(new Error('Jenis berkas tidak diizinkan.'), { status: 400, expose: true });
  const name = crypto.randomBytes(12).toString('hex') + ext;
  fs.writeFileSync(path.join(uploadDir, 'docs', name), file.buffer);
  return { name, original: path.basename(file.originalname).slice(0, 200) };
}

function removeFile(kind, name) {
  if (!name || name !== path.basename(name)) return;
  fs.unlink(path.join(uploadDir, kind, name), () => {});
}

module.exports = { uploadDir, upload, letterUpload, saveLetter, saveImage, saveDoc, removeFile };
