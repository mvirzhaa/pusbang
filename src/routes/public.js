const path = require('path');
const fs = require('fs');
const express = require('express');
const rateLimit = require('express-rate-limit');
const db = require('../db');
const { uploadDir } = require('../uploads');

const router = express.Router();
const q = async (sql, p) => (await db.query(sql, p)).rows;
const PER_PAGE = 9;
const wrap = fn => (req, res, next) => fn(req, res, next).catch(next);

function pager(total, page) {
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  return { page: Math.min(page, pages), pages, offset: (Math.min(page, pages) - 1) * PER_PAGE };
}
const pageOf = req => Math.max(1, parseInt(req.query.page, 10) || 1);

function youtubeId(url) {
  const m = String(url).match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{11})/);
  return m ? m[1] : null;
}
router.use(wrap(async (req, res, next) => {
  const ac = await q('SELECT slug, name FROM article_categories ORDER BY sort_order, id');
  res.locals.CATS = Object.fromEntries(ac.map(c => [c.slug, c.name]));
  res.locals.youtubeId = youtubeId;
  next();
}));

router.get('/', wrap(async (req, res) => {
  res.locals.map = true;
  res.render('home', {
    title: 'Beranda',
    banners: await q('SELECT * FROM banners WHERE is_active ORDER BY sort_order, id DESC'),
    ticker: await q('SELECT text FROM announcements WHERE is_active ORDER BY sort_order, id DESC'),
    leader: (await q('SELECT * FROM leaders ORDER BY sort_order, id LIMIT 1'))[0],
    news: await q('SELECT * FROM articles WHERE is_published ORDER BY published_at DESC, id DESC LIMIT 6'),
    events: await q('SELECT * FROM events WHERE event_date >= CURRENT_DATE ORDER BY event_date LIMIT 5'),
    khdtk: await q('SELECT * FROM khdtk ORDER BY sort_order, id LIMIT 6'),
    khdtkPoints: await q('SELECT slug, name, summary, latitude, longitude FROM khdtk WHERE latitude IS NOT NULL AND longitude IS NOT NULL ORDER BY sort_order, id'),
    gallery: await q('SELECT * FROM gallery ORDER BY created_at DESC, id DESC LIMIT 8'),
    pubs: await q('SELECT * FROM publications ORDER BY published_at DESC, id DESC LIMIT 4'),
  });
}));

router.get('/profil', wrap(async (req, res) => {
  res.render('profil', { title: 'Profil', leaders: await q('SELECT * FROM leaders ORDER BY sort_order, id'),
    khdtk: await q('SELECT slug, name FROM khdtk ORDER BY sort_order, id') });
}));

router.get('/khdtk', wrap(async (req, res) => {
  const list = await q('SELECT * FROM khdtk ORDER BY sort_order, id');
  res.locals.map = true;
  res.render('khdtk', { title: 'KHDTK', list, khdtkPoints: list.filter(k => k.latitude !== null && k.longitude !== null) });
}));
router.get('/khdtk/:slug', wrap(async (req, res, next) => {
  const k = (await q('SELECT * FROM khdtk WHERE slug = $1', [req.params.slug]))[0];
  if (!k) return next();
  res.locals.map = true;
  res.render('khdtk-detail', { title: k.name, k,
    news: await q('SELECT * FROM articles WHERE is_published AND khdtk_id = $1 ORDER BY published_at DESC LIMIT 6', [k.id]) });
}));

router.get('/berita', wrap(async (req, res) => {
  const CATS = res.locals.CATS, cat = CATS[req.query.kategori] ? req.query.kategori : null;
  const where = 'is_published' + (cat ? ' AND category = $1' : ''), params = cat ? [cat] : [];
  const total = (await q(`SELECT count(*)::int n FROM articles WHERE ${where}`, params))[0].n;
  const pg = pager(total, pageOf(req));
  const rows = await q(`SELECT * FROM articles WHERE ${where} ORDER BY published_at DESC, id DESC LIMIT ${PER_PAGE} OFFSET ${pg.offset}`, params);
  res.render('berita', { title: cat ? CATS[cat] : 'Berita', rows, cat, pg, base: req.app.locals.url('/berita' + (cat ? '?kategori=' + cat + '&' : '?')) });
}));
router.get('/berita/:slug', wrap(async (req, res, next) => {
  const a = (await q('UPDATE articles SET views = views + 1 WHERE slug = $1 AND is_published RETURNING *', [req.params.slug]))[0];
  if (!a) return next();
  res.render('berita-detail', { title: a.title, a,
    related: await q('SELECT title, slug, published_at FROM articles WHERE is_published AND id <> $1 AND category = $2 ORDER BY published_at DESC LIMIT 4', [a.id, a.category]) });
}));

router.get('/galeri', wrap(async (req, res) => {
  const cats = await q('SELECT slug, name FROM gallery_categories ORDER BY sort_order, id');
  const cat = cats.find(c => c.slug === req.query.kategori) || null;
  const where = cat ? 'WHERE category_id = (SELECT id FROM gallery_categories WHERE slug = $1)' : '', params = cat ? [cat.slug] : [];
  const total = (await q(`SELECT count(*)::int n FROM gallery ${where}`, params))[0].n;
  const pg = pager(total, pageOf(req));
  res.render('galeri', { title: 'Galeri', pg, cats, cat: cat && cat.slug, base: req.app.locals.url('/galeri?' + (cat ? 'kategori=' + cat.slug + '&' : '')),
    rows: await q(`SELECT * FROM gallery ${where} ORDER BY created_at DESC, id DESC LIMIT ${PER_PAGE} OFFSET ${pg.offset}`, params) });
}));

router.get('/publikasi', wrap(async (req, res) => {
  const cats = (await q('SELECT DISTINCT category FROM publications ORDER BY category')).map(r => r.category);
  const cat = cats.includes(req.query.kategori) ? req.query.kategori : null;
  const where = cat ? 'WHERE category = $1' : '', params = cat ? [cat] : [];
  const total = (await q(`SELECT count(*)::int n FROM publications ${where}`, params))[0].n;
  const pg = pager(total, pageOf(req));
  res.render('publikasi', { title: 'Publikasi', cats, cat, pg, base: req.app.locals.url('/publikasi?' + (cat ? 'kategori=' + encodeURIComponent(cat) + '&' : '')),
    rows: await q(`SELECT * FROM publications ${where} ORDER BY published_at DESC, id DESC LIMIT ${PER_PAGE} OFFSET ${pg.offset}`, params) });
}));
router.get('/publikasi/:id/unduh', wrap(async (req, res, next) => {
  const p = (await q('SELECT * FROM publications WHERE id = $1 AND file_name <> \'\'', [Number(req.params.id) || 0]))[0];
  if (!p) return next();
  const file = path.join(uploadDir, 'docs', path.basename(p.file_name));
  if (!fs.existsSync(file)) return next();
  await db.query('UPDATE publications SET downloads = downloads + 1 WHERE id = $1', [p.id]);
  res.download(file, p.original_name || p.file_name);
}));

router.get('/simiti', (req, res) => {
  const u = res.locals.site.simiti_url;
  /^https?:\/\//.test(u) ? res.redirect(u) : res.redirect(req.app.locals.url('/'));
});

const visitLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: true, legacyHeaders: false,
  handler: (req, res) => res.status(429).render('kunjungan', { title: 'Kunjungan', sent: false, errors: ['Terlalu banyak pengiriman. Coba lagi nanti.'], form: req.body, khdtk: [] }) });
const khdtkNames = async () => (await q('SELECT name FROM khdtk ORDER BY sort_order, id')).map(r => r.name);

router.get('/kunjungan', wrap(async (req, res) => {
  res.render('kunjungan', { title: 'Kunjungan', sent: req.query.sent === '1', errors: [], form: {}, khdtk: await khdtkNames() });
}));
router.post('/kunjungan', visitLimiter, wrap(async (req, res) => {
  const f = {};
  for (const k of ['name', 'institution', 'email', 'phone', 'destination', 'visit_date', 'purpose']) f[k] = String(req.body[k] || '').trim();
  if (req.body.website) return res.redirect(req.app.locals.url('/kunjungan?sent=1')); // honeypot
  const names = await khdtkNames(), errors = [];
  if (!f.name || f.name.length > 100) errors.push('Nama wajib diisi (maks. 100 karakter).');
  if (f.institution.length > 150) errors.push('Instansi terlalu panjang.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email) || f.email.length > 200) errors.push('Email tidak valid.');
  if (f.phone.length > 30) errors.push('Nomor telepon terlalu panjang.');
  if (!['Kantor', ...names].includes(f.destination)) errors.push('Pilih tujuan kunjungan.');
  if (f.visit_date && !/^\d{4}-\d{2}-\d{2}$/.test(f.visit_date)) errors.push('Tanggal tidak valid.');
  if (f.purpose.length < 10 || f.purpose.length > 3000) errors.push('Tujuan kunjungan harus 10–3000 karakter.');
  if (errors.length) return res.status(400).render('kunjungan', { title: 'Kunjungan', sent: false, errors, form: f, khdtk: names });
  await db.query('INSERT INTO visit_requests(name,institution,email,phone,destination,visit_date,purpose) VALUES ($1,$2,$3,$4,$5,$6,$7)',
    [f.name, f.institution, f.email, f.phone, f.destination, f.visit_date || null, f.purpose]);
  res.redirect(req.app.locals.url('/kunjungan?sent=1'));
}));

module.exports = router;
