const path = require('path');
const fs = require('fs');
const express = require('express');
const rateLimit = require('express-rate-limit');
const db = require('../db');
const { uploadDir, letterUpload, saveLetter, removeFile } = require('../uploads');

const router = express.Router();
const q = async (sql, p) => (await db.query(sql, p)).rows;
const PER_PAGE = 9;
const khdtkStats = async () => (await q("SELECT count(*)::int AS total, count(DISTINCT NULLIF(province, ''))::int AS provinces FROM khdtk"))[0];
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
    khdtkStats: await khdtkStats(),
    gallery: await q('SELECT * FROM gallery ORDER BY created_at DESC, id DESC LIMIT 8'),
    pubs: await q('SELECT * FROM publications ORDER BY published_at DESC, id DESC LIMIT 4'),
    infographics: await q('SELECT * FROM infographics ORDER BY sort_order, id DESC LIMIT 4'),
  });
}));

router.get('/profil', wrap(async (req, res) => {
  res.render('profil', { title: 'Profil Kantor', khdtk: await q('SELECT slug, name FROM khdtk ORDER BY sort_order, id') });
}));
router.get('/profil/pimpinan', wrap(async (req, res) => {
  res.render('pimpinan', { title: 'Profil Pimpinan', leaders: await q('SELECT * FROM leaders ORDER BY sort_order, id') });
}));

router.get('/khdtk', wrap(async (req, res) => {
  const PER_OPTS = [10, 20, 50, 100];
  const qtext = String(req.query.q || '').trim().slice(0, 100);
  const provinces = (await q("SELECT DISTINCT province FROM khdtk WHERE province <> '' ORDER BY province")).map(r => r.province);
  const prov = provinces.includes(req.query.provinsi) ? req.query.provinsi : '';
  const sortKey = ['nama', 'provinsi'].includes(req.query.urut) ? req.query.urut : '';
  const per = PER_OPTS.includes(Number(req.query.per)) ? Number(req.query.per) : 10;

  const params = [], where = [];
  if (qtext) {
    params.push('%' + qtext.replace(/[\\%_]/g, '\\$&') + '%');
    where.push("concat_ws(' ', name, summary, description, location, potential, province) ILIKE $1");
  }
  if (prov) { params.push(prov); where.push('province = $' + params.length); }
  const W = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const order = sortKey === 'nama' ? 'name, id' : sortKey === 'provinsi' ? "NULLIF(province, '') NULLS LAST, name, id" : 'sort_order, id';

  const all = await q(`SELECT * FROM khdtk ${W} ORDER BY ${order}`, params);
  const total = all.length, pages = Math.max(1, Math.ceil(total / per));
  const page = Math.min(Math.max(1, parseInt(req.query.page, 10) || 1), pages);
  const offset = (page - 1) * per;
  const list = all.slice(offset, offset + per);
  const keep = new URLSearchParams();
  if (qtext) keep.set('q', qtext); if (prov) keep.set('provinsi', prov); if (sortKey) keep.set('urut', sortKey); if (per !== 10) keep.set('per', per);
  res.locals.map = true;
  res.render('khdtk', { title: 'KHDTK', list, khdtkStats: await khdtkStats(), PER_OPTS,
    khdtkPoints: all.filter(k => k.latitude !== null && k.longitude !== null),
    qtext, prov, provinces, sortKey, per, filtered: !!(qtext || prov), total,
    pg: { page, pages, from: total ? offset + 1 : 0, to: Math.min(total, offset + per) },
    base: req.app.locals.url('/khdtk?' + (keep.toString() ? keep.toString() + '&' : '')) });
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


// ---------- Pencarian seluruh konten ----------
const escRe = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function snippet(text, terms, len = 180) {
  text = String(text || '').replace(/\s+/g, ' ').trim();
  const low = text.toLowerCase();
  let at = -1;
  for (const t of terms) { const i = low.indexOf(t.toLowerCase()); if (i >= 0 && (at < 0 || i < at)) at = i; }
  const start = Math.max(0, at < 0 ? 0 : at - 50), part = text.slice(start, start + len);
  const re = new RegExp('(' + terms.map(escRe).join('|') + ')', 'gi');
  const out = [];
  part.split(re).forEach((seg, i) => { if (seg) out.push({ t: seg, hit: i % 2 === 1 }); });
  if (start > 0) out.unshift({ t: '… ', hit: false });
  if (start + len < text.length) out.push({ t: ' …', hit: false });
  return out;
}

router.get('/cari', wrap(async (req, res) => {
  const qtext = String(req.query.q || '').trim().slice(0, 100);
  const terms = [...new Set(qtext.split(/\s+/).filter(Boolean))].slice(0, 5);
  const groups = [];
  if (terms.length) {
    const like = terms.map(t => '%' + t.replace(/[\\%_]/g, '\\$&') + '%');
    const LIMIT = 12;
    const fmt = d => new Date(d).toLocaleDateString('id-ID', { dateStyle: 'long' });
    const run = async (label, table, cols, extraWhere, order, map) => {
      const expr = `concat_ws(' ', ${cols.join(', ')})`;
      const where = like.map((_, i) => `${expr} ILIKE $${i + 1}`).join(' AND ') + (extraWhere ? ' AND ' + extraWhere : '');
      const total = (await q(`SELECT count(*)::int n FROM ${table} WHERE ${where}`, like))[0].n;
      if (!total) return;
      const rows = await q(`SELECT *, ${expr} AS _text FROM ${table} WHERE ${where} ORDER BY ${order} LIMIT ${LIMIT}`, like);
      groups.push({ label, total, items: rows.map(r => { const m = map(r); return { title: m.title, url: m.url, meta: m.meta, parts: snippet(m.text !== undefined ? m.text : r._text, terms) }; }) });
    };
    await run('Berita', 'articles', ['title', 'excerpt', 'body'], 'is_published', 'published_at DESC, id DESC',
      r => ({ title: r.title, url: '/berita/' + r.slug, meta: (res.locals.CATS[r.category] || r.category) + ' · ' + fmt(r.published_at), text: r.excerpt + ' ' + r.body }));
    await run('KHDTK', 'khdtk', ['name', 'summary', 'description', 'location', 'potential'], '', 'sort_order, id',
      r => ({ title: r.name, url: '/khdtk/' + r.slug, meta: 'KHDTK', text: [r.summary, r.description, r.location, r.potential].join(' ') }));
    await run('Publikasi', 'publications', ['title', 'category', 'description'], '', 'published_at DESC, id DESC',
      r => ({ title: r.title, url: '/publikasi?kategori=' + encodeURIComponent(r.category), meta: r.category + ' · ' + fmt(r.published_at), text: r.description }));
    await run('Galeri', 'gallery', ['title', 'caption'], '', 'created_at DESC, id DESC',
      r => ({ title: r.title, url: '/galeri', meta: r.kind === 'video' ? 'Video' : 'Foto', text: r.caption }));
    await run('Agenda', 'events', ['title', 'location', 'description'], '', 'event_date DESC, id DESC',
      r => ({ title: r.title, url: '/', meta: fmt(r.event_date) + (r.location ? ' · ' + r.location : ''), text: r.description || r.location }));
    for (const [slug, fo] of Object.entries(FOKUS))
      await run('Fokus: ' + fo.label, fo.table, ['title', "year::text"], '', 'year DESC, id',
        r => ({ title: r.title, url: '/fokus/' + slug, meta: 'Tahun ' + r.year, text: r.title }));
    await run('Infografis', 'infographics', ['title', 'caption'], '', 'sort_order, id DESC',
      r => ({ title: r.title, url: '/layanan/infografis', meta: 'Infografis', text: r.caption }));
    await run('Pimpinan', 'leaders', ['name', 'position', 'bio'], '', 'sort_order, id',
      r => ({ title: r.name, url: '/profil/pimpinan', meta: r.position, text: r.bio }));
    // Halaman statis (teks dari Pengaturan)
    const s = res.locals.site;
    const pages = [
      ['/profil', 'Profil Kantor Pusbang Mitigasi', [s.intro, s.tusi, s.org_structure, s.address].join(' ')],
      ['/layanan/kunjungan', 'Layanan Kunjungan', s.visit_info || ''],
      ['/khdtk', 'Kawasan Hutan dengan Tujuan Khusus (KHDTK)', s.khdtk_intro || ''],
    ];
    for (const [url, title, text] of pages) {
      if (terms.every(t => text.toLowerCase().includes(t.toLowerCase()))) {
        let g = groups.find(x => x.label === 'Halaman');
        if (!g) { g = { label: 'Halaman', total: 0, items: [] }; groups.push(g); }
        g.total++; g.items.push({ title, url, meta: 'Halaman', parts: snippet(text, terms) });
      }
    }
  }
  res.render('cari', { title: qtext ? 'Hasil pencarian: ' + qtext : 'Pencarian', qtext, terms, groups, total: groups.reduce((a, g) => a + g.total, 0) });
}));

router.get('/simiti', (req, res) => {
  const u = res.locals.site.simiti_url;
  /^https?:\/\//.test(u) ? res.redirect(u) : res.redirect(req.app.locals.url('/'));
});

// ---------- Fokus (tabel judul + tahun) ----------
const FOKUS = {
  'perencanaan-formulasi': { label: 'Perencanaan dan Formulasi', table: 'focus_perencanaan' },
  'fasilitasi-penerapan': { label: 'Fasilitasi Penerapan', table: 'focus_fasilitasi' },
  laboratorium: { label: 'Laboratorium', table: 'focus_laboratorium' },
};
router.get('/fokus', (req, res) => res.render('fokus-index', { title: 'Fokus', FOKUS }));
router.get('/fokus/:slug', wrap(async (req, res, next) => {
  const f = FOKUS[req.params.slug];
  if (!f) return next();
  const rows = await q(`SELECT * FROM ${f.table} ORDER BY year DESC, sort_order, id`);
  res.render('fokus', { title: f.label, f, rows, FOKUS, slug: req.params.slug });
}));

// ---------- Layanan ----------
const LAYANAN = {
  'buku-tamu': { label: 'Buku Tamu', msg: 'Keperluan', letter: false, intro: 'Isi buku tamu untuk mencatat kunjungan atau kontak Anda ke Pusbang Mitigasi.' },
  kunjungan: { label: 'Kunjungan', msg: 'Keperluan', letter: true, intro: 'Ajukan kunjungan ke kantor atau KHDTK. Lampirkan surat permohonan; tim kami akan menghubungi Anda melalui WhatsApp atau email.' },
  'permohonan-data': { label: 'Permohonan Data', msg: 'Keperluan', letter: true, intro: 'Ajukan permohonan data atau informasi. Lampirkan surat permohonan dari instansi Anda.' },
  pengaduan: { label: 'Pengaduan', msg: 'Isi pengaduan', letter: false, intro: 'Sampaikan pengaduan atau masukan Anda. Kami akan menindaklanjutinya.' },
};
const LAYANAN_RE = Object.keys(LAYANAN).join('|');
router.get('/kunjungan', (req, res) => res.redirect(301, req.app.locals.url('/layanan/kunjungan')));
router.get('/layanan', (req, res) => res.render('layanan-index', { title: 'Layanan', LAYANAN }));

router.get('/layanan/infografis', wrap(async (req, res) => {
  const total = (await q('SELECT count(*)::int n FROM infographics'))[0].n;
  const pg = pager(total, pageOf(req));
  res.render('infografis', { title: 'Infografis', pg, base: req.app.locals.url('/layanan/infografis?'),
    rows: await q(`SELECT * FROM infographics ORDER BY sort_order, id DESC LIMIT ${PER_PAGE} OFFSET ${pg.offset}`) });
}));

const serviceView = (res, type, extra = {}) => res.render('layanan-form', { title: LAYANAN[type].label, type, svc: LAYANAN[type], LAYANAN, sent: false, errors: [], form: {}, ...extra });
router.get(`/layanan/:type(${LAYANAN_RE})`, (req, res) => serviceView(res, req.params.type, { sent: req.query.sent === '1' }));

const serviceLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false,
  handler: (req, res) => serviceView(res.status(429), req.params.type, { errors: ['Terlalu banyak pengiriman. Coba lagi nanti.'], form: req.body || {} }) });
const letterMw = (req, res, next) => letterUpload.single('letter')(req, res, err => { if (err) req.uploadError = err.code === 'LIMIT_FILE_SIZE' ? 'Ukuran surat maksimal 5 MB.' : 'Surat tidak dapat diunggah.'; next(); });

router.post(`/layanan/:type(${LAYANAN_RE})`, serviceLimiter, letterMw, wrap(async (req, res) => {
  const type = req.params.type, svc = LAYANAN[type];
  if (!req.body || req.body._csrf !== req.session.csrf) return res.status(403).send('Token CSRF tidak valid. Muat ulang halaman dan coba lagi.');
  const f = {};
  for (const k of ['name', 'institution', 'email', 'whatsapp', 'message']) f[k] = String((req.body || {})[k] || '').trim();
  if (req.body.website) return res.redirect(req.app.locals.url(`/layanan/${type}?sent=1`)); // honeypot
  const errors = [];
  if (!f.name || f.name.length > 100) errors.push('Nama wajib diisi (maks. 100 karakter).');
  if (f.institution.length > 150) errors.push('Instansi terlalu panjang.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email) || f.email.length > 200) errors.push('Email tidak valid.');
  if (!/^[0-9+\-\s()]{8,20}$/.test(f.whatsapp)) errors.push('No. Whatsapp tidak valid (8–20 angka, boleh diawali +).');
  if (f.message.length < 10 || f.message.length > 5000) errors.push(`${svc.msg} harus 10–5000 karakter.`);
  let letter = null;
  if (svc.letter) {
    if (req.uploadError) errors.push(req.uploadError);
    else if (!req.file) errors.push('Surat wajib diunggah (PDF, JPG, PNG, DOC, DOCX; maks. 5 MB).');
    else { try { letter = saveLetter(req.file); } catch (e) { errors.push(e.message); } }
  }
  if (errors.length) { if (letter) removeFile('letters', letter.name); return serviceView(res.status(400), type, { errors, form: f }); }
  await db.query('INSERT INTO service_requests(type,name,institution,email,whatsapp,message,letter_file,letter_name) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
    [type, f.name, f.institution, f.email, f.whatsapp, f.message, letter ? letter.name : '', letter ? letter.original : '']);
  res.redirect(req.app.locals.url(`/layanan/${type}?sent=1`));
}));

module.exports = router;
