require('dotenv').config();
process.env.TZ = process.env.TZ || 'Asia/Jakarta';
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const helmet = require('helmet');
const cookieSession = require('cookie-session');
const db = require('./db');
const { uploadDir } = require('./uploads');

const app = express();
const secret = process.env.SESSION_SECRET;
if (!secret) { console.error('SESSION_SECRET wajib diisi di .env'); process.exit(1); }

const rawBase = (process.env.BASE_PATH || '').trim().replace(/\/+$/, '');
const basePath = rawBase ? (rawBase.startsWith('/') ? rawBase : '/' + rawBase) : '';
const url = p => basePath + (p.startsWith('/') ? p : '/' + p);
app.locals.basePath = basePath;
app.locals.url = url;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
if (process.env.NODE_ENV === 'production') app.set('trust proxy', 1);

app.use(helmet({
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  contentSecurityPolicy: { directives: {
    defaultSrc: ["'self'"], imgSrc: ["'self'", 'data:', 'https:'], scriptSrc: ["'self'"],
    styleSrc: ["'self'", "'unsafe-inline'"], frameSrc: ['https://www.youtube.com', 'https://www.youtube-nocookie.com'],
    upgradeInsecureRequests: null } }
}));
app.use(express.urlencoded({ extended: false, limit: '100kb' }));
app.use(cookieSession({ name: 'sess', keys: [secret], httpOnly: true, sameSite: 'lax',
  path: basePath || '/',
  secure: process.env.NODE_ENV === 'production', maxAge: 8 * 3600 * 1000 }));

const sub = express.Router();
sub.use(express.static(path.join(__dirname, '..', 'public')));
sub.use('/uploads/images', express.static(path.join(uploadDir, 'images'), { maxAge: '7d' }));

// CSRF: token per sesi. Form multipart diverifikasi di rute admin setelah multer.
sub.use((req, res, next) => {
  if (!req.session.csrf) req.session.csrf = crypto.randomBytes(24).toString('hex');
  res.locals.csrf = req.session.csrf;
  res.locals.path = req.path;
  res.locals.basePath = basePath;
  res.locals.url = url;
  const multipart = (req.headers['content-type'] || '').startsWith('multipart/');
  if (req.method === 'POST' && !multipart && req.body._csrf !== req.session.csrf)
    return res.status(403).send('Token CSRF tidak valid. Muat ulang halaman dan coba lagi.');
  next();
});

// Pengaturan situs + statistik kunjungan (hanya halaman publik, GET)
sub.use(async (req, res, next) => {
  try {
    const { rows } = await db.query('SELECT key, value FROM site_settings');
    res.locals.site = Object.fromEntries(rows.map(r => [r.key, r.value]));
    // true bila nilai sudah diisi sungguhan (bukan kosong/placeholder bawaan)
    res.locals.real = v => !!v && !/placeholder|example\.go\.id|\(000\)/i.test(v);
    if (req.method === 'GET' && !req.path.startsWith('/admin') && !/\.[a-z0-9]+$/i.test(req.path)
        && !/bot|crawl|spider|slurp/i.test(req.headers['user-agent'] || '')) {
      db.query(`INSERT INTO page_views(day,path,count) VALUES (CURRENT_DATE,$1,1)
        ON CONFLICT (day,path) DO UPDATE SET count = page_views.count + 1`, [req.path.slice(0, 200)]).catch(() => {});
    }
    next();
  } catch (e) { next(e); }
});

sub.use('/', require('./routes/public'));
sub.use('/admin', require('./routes/admin'));
sub.use((req, res) => res.status(404).render('error', { title: '404', message: 'Halaman tidak ditemukan.' }));

app.use(basePath || '/', sub);
app.use((req, res) => res.status(404).render('error', { title: '404', message: 'Halaman tidak ditemukan.' }));
app.use((err, req, res, next) => {
  console.error(err);
  if (res.headersSent) return next(err);
  res.status(err.status || 500).render('error', { title: 'Terjadi kesalahan', message: err.expose ? err.message : 'Terjadi kesalahan pada server.' });
});

const port = process.env.PORT || 3000;
if (require.main === module) app.listen(port, () => console.log(`Server berjalan di http://localhost:${port}${basePath}`));
module.exports = app;
