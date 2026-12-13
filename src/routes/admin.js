const express = require('express');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const db = require('../db');
const { upload, saveImage, saveDoc, removeFile } = require('../uploads');

const router = express.Router();
const wrap = fn => (req, res, next) => fn(req, res, next).catch(next);

// Konfigurasi CRUD. table = nama tabel; list = kolom di tabel daftar; order = ORDER BY.
const R = {
  banners: { label: 'Banner', table: 'banners', order: 'sort_order, id', list: ['title', 'is_active'], fields: [
    { name: 'title', label: 'Judul', type: 'text', required: true }, { name: 'subtitle', label: 'Subjudul', type: 'text' },
    { name: 'image', label: 'Gambar banner', type: 'image', crop: true }, { name: 'link_url', label: 'Tautan (/halaman atau https://…)', type: 'text' },
    { name: 'is_active', label: 'Aktif', type: 'checkbox' }, { name: 'sort_order', label: 'Urutan', type: 'number' }] },
  announcements: { label: 'Running Text', table: 'announcements', order: 'sort_order, id', list: ['text', 'is_active'], fields: [
    { name: 'text', label: 'Teks pengumuman', type: 'text', required: true },
    { name: 'is_active', label: 'Aktif', type: 'checkbox' }, { name: 'sort_order', label: 'Urutan', type: 'number' }] },
  leaders: { label: 'Pimpinan', table: 'leaders', order: 'sort_order, id', list: ['name', 'position'], fields: [
    { name: 'name', label: 'Nama dan gelar', type: 'text', required: true }, { name: 'position', label: 'Jabatan', type: 'text', required: true },
    { name: 'photo', label: 'Foto resmi', type: 'image', crop: true }, { name: 'bio', label: 'Riwayat singkat dan karier', type: 'textarea' },
    { name: 'sort_order', label: 'Urutan', type: 'number' }] },
  khdtk: { label: 'KHDTK', table: 'khdtk', order: 'sort_order, id', list: ['name', 'location'], slugFrom: 'name', fields: [
    { name: 'name', label: 'Nama KHDTK', type: 'text', required: true }, { name: 'photo', label: 'Foto', type: 'image', crop: true },
    { name: 'summary', label: 'Ringkasan (untuk daftar)', type: 'text' }, { name: 'description', label: 'Profil dan karakteristik', type: 'textarea' },
    { name: 'location', label: 'Lokasi (alamat/keterangan)', type: 'textarea' }, { name: 'potential', label: 'Potensi kawasan', type: 'textarea' },
    { name: 'latitude', label: 'Latitude (−90 s/d 90)', type: 'coord', min: -90, max: 90 },
    { name: 'longitude', label: 'Longitude (−180 s/d 180)', type: 'coord', min: -180, max: 180 },
    { name: '_map', label: 'Tentukan titik di peta', type: 'mappicker' },
    { name: 'sort_order', label: 'Urutan', type: 'number' }] },
  articles: { label: 'Berita', table: 'articles', order: 'published_at DESC, id DESC', list: ['title', 'category', 'published_at', 'is_published', 'views'], slugFrom: 'title', fields: [
    { name: 'title', label: 'Judul', type: 'text', required: true }, { name: 'category', label: 'Kategori', type: 'select', optionsFrom: 'article_categories', valueCol: 'slug', required: true },
    { name: 'khdtk_id', label: 'KHDTK terkait (opsional)', type: 'select', optionsFrom: 'khdtk', nullable: true },
    { name: 'published_at', label: 'Tanggal terbit', type: 'date' }, { name: 'image', label: 'Gambar utama', type: 'image', crop: true },
    { name: 'excerpt', label: 'Ringkasan', type: 'textarea' }, { name: 'body', label: 'Isi berita', type: 'textarea', rows: 12, required: true },
    { name: 'is_published', label: 'Terbitkan', type: 'checkbox' }] },
  article_categories: { label: 'Kategori Berita', table: 'article_categories', order: 'sort_order, id', list: ['name', 'slug'], slugFrom: 'name', fields: [
    { name: 'name', label: 'Nama kategori', type: 'text', required: true }, { name: 'sort_order', label: 'Urutan', type: 'number' }] },
  gallery_categories: { label: 'Kategori Galeri', table: 'gallery_categories', order: 'sort_order, id', list: ['name', 'slug'], slugFrom: 'name', fields: [
    { name: 'name', label: 'Nama kategori', type: 'text', required: true }, { name: 'sort_order', label: 'Urutan', type: 'number' }] },
  events: { label: 'Agenda', table: 'events', order: 'event_date DESC, id DESC', list: ['title', 'event_date', 'location'], fields: [
    { name: 'title', label: 'Nama kegiatan', type: 'text', required: true }, { name: 'event_date', label: 'Tanggal', type: 'date', required: true },
    { name: 'location', label: 'Lokasi', type: 'text' }, { name: 'description', label: 'Keterangan', type: 'textarea' }] },
  gallery: { label: 'Galeri', table: 'gallery', order: 'created_at DESC, id DESC', list: ['title', 'kind'], fields: [
    { name: 'title', label: 'Judul', type: 'text', required: true }, { name: 'kind', label: 'Jenis', type: 'select', options: [['foto', 'Foto'], ['video', 'Video (YouTube)']], required: true },
    { name: 'category_id', label: 'Kategori galeri (opsional)', type: 'select', optionsFrom: 'gallery_categories', nullable: true },
    { name: 'image', label: 'Foto (untuk jenis Foto)', type: 'image', crop: true }, { name: 'video_url', label: 'Tautan YouTube (untuk jenis Video)', type: 'text' },
    { name: 'caption', label: 'Keterangan', type: 'textarea' }] },
  publications: { label: 'Publikasi', table: 'publications', order: 'published_at DESC, id DESC', list: ['title', 'category', 'published_at', 'downloads'], fields: [
    { name: 'title', label: 'Judul', type: 'text', required: true }, { name: 'category', label: 'Kategori (mis. Laporan, Buku, Bahan Paparan)', type: 'text', required: true },
    { name: 'published_at', label: 'Tanggal', type: 'date' }, { name: 'description', label: 'Deskripsi', type: 'textarea' },
    { name: 'file_name', label: 'Berkas (pdf/doc/xls/ppt/zip, maks. 25 MB)', type: 'file' }] },
};
const KEYS = Object.keys(R).join('|');
const settingKeys = [
  ['site_name', 'Nama singkat', 'text'], ['full_name', 'Nama lengkap', 'text'], ['parent_org', 'Induk organisasi', 'text'], ['tagline', 'Tagline', 'text'],
  ['intro', 'Tentang Pusbang Mitigasi', 'textarea'], ['welcome_text', 'Teks sambutan kepala pusat', 'textarea'],
  ['tusi', 'Tugas dan fungsi', 'textarea'], ['org_structure', 'Struktur organisasi', 'textarea'], ['khdtk_intro', 'Pengantar umum KHDTK', 'textarea'],
  ['visit_info', 'Informasi kunjungan', 'textarea'], ['address', 'Alamat kantor', 'textarea'], ['map_url', 'Tautan peta (https://…)', 'text'],
  ['email', 'Email', 'text'], ['phone', 'Telepon', 'text'], ['simiti_url', 'Tautan SIMITI', 'text'],
  ['instagram_url', 'Instagram', 'text'], ['youtube_url', 'YouTube', 'text'], ['facebook_url', 'Facebook', 'text'], ['x_url', 'X (Twitter)', 'text'],
];

// ---------- Login ----------
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false,
  handler: (req, res) => res.status(429).render('admin/login', { title: 'Login', error: 'Terlalu banyak percobaan. Coba lagi nanti.' }) });
router.get('/login', (req, res) => res.render('admin/login', { title: 'Login', error: null }));
router.post('/login', loginLimiter, wrap(async (req, res) => {
  const { rows } = await db.query('SELECT * FROM admins WHERE username = $1', [String(req.body.username || '')]);
  const ok = rows[0] && await bcrypt.compare(String(req.body.password || ''), rows[0].password_hash);
  if (!ok) return res.status(401).render('admin/login', { title: 'Login', error: 'Username atau password salah.' });
  req.session = { csrf: req.session.csrf, adminId: rows[0].id, adminName: rows[0].username, role: rows[0].role };
  res.redirect(req.app.locals.url('/admin'));
}));
router.post('/logout', (req, res) => { req.session = null; res.redirect(req.app.locals.url('/admin/login')); });

router.use((req, res, next) => {
  if (!req.session.adminId) return res.redirect(req.app.locals.url('/admin/login'));
  Object.assign(res.locals, { admin: req.session.adminName, role: req.session.role, R });
  next();
});
const onlyAdmin = (req, res, next) => req.session.role === 'admin' ? next()
  : res.status(403).render('error', { title: '403', message: 'Hanya admin yang boleh mengakses halaman ini.' });
const csrfOk = (req, res, next) => req.body._csrf === req.session.csrf ? next() : res.status(403).send('Token CSRF tidak valid.');

// ---------- Dashboard & statistik ----------
router.get('/', wrap(async (req, res) => {
  const n = async (t, w = '') => (await db.query(`SELECT count(*)::int n FROM ${t} ${w}`)).rows[0].n;
  res.render('admin/dashboard', { title: 'Dashboard', c: {
    articles: await n('articles'), gallery: await n('gallery'), publications: await n('publications'), khdtk: await n('khdtk'),
    newVisits: await n('visit_requests', "WHERE status = 'baru'"),
    views30: (await db.query("SELECT COALESCE(sum(count),0)::int n FROM page_views WHERE day > CURRENT_DATE - 30")).rows[0].n } });
}));

router.get('/statistik', wrap(async (req, res) => {
  const q = async (s) => (await db.query(s)).rows;
  const one = async (s) => (await q(s))[0].n;
  res.render('admin/stats', { title: 'Statistik',
    daily: await q(`SELECT d::date AS day, COALESCE(sum(pv.count),0)::int AS n
      FROM generate_series(CURRENT_DATE - 13, CURRENT_DATE, '1 day') d LEFT JOIN page_views pv ON pv.day = d::date GROUP BY d ORDER BY d`),
    paths: await q("SELECT path, sum(count)::int AS n FROM page_views WHERE day > CURRENT_DATE - 30 GROUP BY path ORDER BY n DESC LIMIT 8"),
    articles: await q('SELECT title, views AS n FROM articles ORDER BY views DESC, id DESC LIMIT 8'),
    pubs: await q('SELECT title, downloads AS n FROM publications ORDER BY downloads DESC, id DESC LIMIT 8'),
    kpi: {
      today: await one('SELECT COALESCE(sum(count),0)::int n FROM page_views WHERE day = CURRENT_DATE'),
      d30: await one('SELECT COALESCE(sum(count),0)::int n FROM page_views WHERE day > CURRENT_DATE - 30'),
      total: await one('SELECT COALESCE(sum(count),0)::int n FROM page_views'),
      reads: await one('SELECT COALESCE(sum(views),0)::int n FROM articles'),
      downloads: await one('SELECT COALESCE(sum(downloads),0)::int n FROM publications') } });
}));

// ---------- Pengaturan (admin) ----------
router.get('/pengaturan', onlyAdmin, (req, res) => res.render('admin/settings', { title: 'Pengaturan', keys: settingKeys, saved: req.query.saved === '1' }));
router.post('/pengaturan', onlyAdmin, wrap(async (req, res) => {
  for (const [k] of settingKeys)
    await db.query('INSERT INTO site_settings(key,value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value', [k, String(req.body[k] || '').slice(0, 10000)]);
  res.redirect(req.app.locals.url('/admin/pengaturan?saved=1'));
}));

// ---------- Pengajuan kunjungan ----------
router.get('/kunjungan', wrap(async (req, res) => {
  res.render('admin/visits', { title: 'Pengajuan Kunjungan', rows: (await db.query('SELECT * FROM visit_requests ORDER BY created_at DESC LIMIT 300')).rows });
}));
router.post('/kunjungan/:id/status', wrap(async (req, res) => {
  if (['baru', 'diproses', 'selesai'].includes(req.body.status))
    await db.query('UPDATE visit_requests SET status = $1 WHERE id = $2', [req.body.status, Number(req.params.id) || 0]);
  res.redirect(req.app.locals.url('/admin/kunjungan'));
}));
router.post('/kunjungan/:id/hapus', onlyAdmin, wrap(async (req, res) => {
  await db.query('DELETE FROM visit_requests WHERE id = $1', [Number(req.params.id) || 0]); res.redirect(req.app.locals.url('/admin/kunjungan'));
}));

// ---------- Pengguna (admin) ----------
router.get('/pengguna', onlyAdmin, wrap(async (req, res) => {
  res.render('admin/users', { title: 'Pengguna', rows: (await db.query('SELECT id, username, role FROM admins ORDER BY id')).rows, error: req.query.error || null });
}));
router.post('/pengguna', onlyAdmin, wrap(async (req, res) => {
  const u = String(req.body.username || '').trim(), p = String(req.body.password || ''), role = req.body.role === 'admin' ? 'admin' : 'editor';
  if (!/^[a-zA-Z0-9._-]{3,40}$/.test(u) || p.length < 8) return res.redirect(req.app.locals.url('/admin/pengguna?error=' + encodeURIComponent('Username 3–40 karakter (huruf/angka/._-) dan password minimal 8 karakter.')));
  await db.query(`INSERT INTO admins(username,password_hash,role) VALUES ($1,$2,$3)
    ON CONFLICT (username) DO UPDATE SET password_hash = EXCLUDED.password_hash, role = EXCLUDED.role`, [u, await bcrypt.hash(p, 10), role]);
  res.redirect(req.app.locals.url('/admin/pengguna'));
}));
router.post('/pengguna/:id/hapus', onlyAdmin, wrap(async (req, res) => {
  const id = Number(req.params.id) || 0;
  if (id !== req.session.adminId) await db.query('DELETE FROM admins WHERE id = $1', [id]);
  res.redirect(req.app.locals.url('/admin/pengguna'));
}));

// ---------- CRUD generik ----------
const slugify = s => s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_-]+/g, '-').slice(0, 80) || 'item';
async function uniqueSlug(table, base) {
  let slug = base, i = 2;
  while ((await db.query(`SELECT 1 FROM ${table} WHERE slug = $1`, [slug])).rowCount) slug = `${base}-${i++}`;
  return slug;
}
async function withOptions(cfg) {
  const out = [];
  for (const f of cfg.fields) {
    if (f.optionsFrom) out.push({ ...f, options: (await db.query(`SELECT ${f.valueCol || 'id'} AS v, name FROM ${f.optionsFrom} ORDER BY sort_order, id`)).rows.map(r => [r.v, r.name]) });
    else out.push(f);
  }
  return { ...cfg, fields: out };
}
const cfgOr404 = (req, res, next) => R[req.params.key] ? (res.locals.key = req.params.key, next()) : next('route');

router.get(`/:key(${KEYS})`, cfgOr404, wrap(async (req, res) => {
  const cfg = R[req.params.key];
  const rows = (await db.query(`SELECT * FROM ${cfg.table} ORDER BY ${cfg.order} LIMIT 500`)).rows;
  res.render('admin/list', { title: cfg.label, key: req.params.key, cfg, rows });
}));
router.get(`/:key(${KEYS})/baru`, cfgOr404, wrap(async (req, res) => {
  const cfg = await withOptions(R[req.params.key]);
  const row = { is_active: true, is_published: true, sort_order: 0, published_at: new Date().toISOString().slice(0, 10) };
  res.render('admin/form', { title: 'Tambah ' + cfg.label, key: req.params.key, cfg, row, error: null });
}));
router.get(`/:key(${KEYS})/:id(\\d+)/ubah`, cfgOr404, wrap(async (req, res, next) => {
  const cfg = await withOptions(R[req.params.key]);
  const { rows } = await db.query(`SELECT * FROM ${cfg.table} WHERE id = $1`, [Number(req.params.id)]);
  if (!rows[0]) return next();
  res.render('admin/form', { title: 'Ubah ' + cfg.label, key: req.params.key, cfg, row: rows[0], error: null });
}));

router.post(`/:key(${KEYS})/simpan`, cfgOr404, upload.any(), csrfOk, wrap(async (req, res) => {
  const cfg = R[req.params.key], id = Number(req.body.id) || 0, body = req.body;
  const files = Object.fromEntries((req.files || []).map(f => [f.fieldname, f]));
  const old = id ? (await db.query(`SELECT * FROM ${cfg.table} WHERE id = $1`, [id])).rows[0] : null;
  if (id && !old) return res.redirect(req.app.locals.url('/admin/' + req.params.key));

  const cols = [], vals = [], errors = [], toRemove = [];
  for (const f of cfg.fields) {
    const raw = String(body[f.name] ?? '').trim();
    if (f.type === 'mappicker') continue;
    if (f.type === 'coord') {
      const raw2 = String(body[f.name] ?? '').trim().replace(',', '.');
      const n = raw2 === '' ? null : Number(raw2);
      if (n !== null && (!Number.isFinite(n) || n < f.min || n > f.max)) errors.push(`${f.label}: angka tidak valid.`);
      cols.push(f.name); vals.push(n); continue;
    }
    if (f.type === 'image') {
      const file = files[f.name];
      if (file) {
        if (!/^image\//.test(file.mimetype)) { errors.push(`${f.label}: harus berupa gambar.`); continue; }
        try { cols.push(f.name); vals.push(await saveImage(file, body['crop_' + f.name])); if (old && old[f.name]) toRemove.push(['images', old[f.name]]); }
        catch { cols.pop(); errors.push(`${f.label}: gambar tidak dapat diproses.`); }
      } else if (body['remove_' + f.name] && old) { cols.push(f.name); vals.push(''); if (old[f.name]) toRemove.push(['images', old[f.name]]); }
      continue;
    }
    if (f.type === 'file') {
      const file = files[f.name];
      if (file) {
        try { const d = saveDoc(file); cols.push(f.name, 'original_name'); vals.push(d.name, d.original); if (old && old[f.name]) toRemove.push(['docs', old[f.name]]); }
        catch (e) { errors.push(`${f.label}: ${e.message}`); }
      }
      continue;
    }
    cols.push(f.name);
    if (f.type === 'checkbox') vals.push(body[f.name] === 'on');
    else if (f.type === 'number') vals.push(raw === '' ? 0 : parseInt(raw, 10) || 0);
    else if (f.type === 'date') { if (raw && !/^\d{4}-\d{2}-\d{2}$/.test(raw)) errors.push(`${f.label}: tanggal tidak valid.`); vals.push(raw || (f.name === 'published_at' ? new Date().toISOString().slice(0, 10) : null)); }
    else if (f.nullable) vals.push(raw ? Number(raw) || null : null);
    else {
      if (f.type === 'select' && f.options && !f.options.some(o => String(o[0]) === raw)) errors.push(`${f.label}: pilihan tidak valid.`);
      if (f.required && !raw) errors.push(`${f.label} wajib diisi.`);
      vals.push(raw.slice(0, 20000));
    }
  }
  if (errors.length) {
    const row = { ...(old || {}), ...body, id: id || undefined };
    return res.status(400).render('admin/form', { title: cfg.label, key: req.params.key, cfg: await withOptions(cfg), row, error: errors.join(' ') });
  }
  if (cfg.slugFrom && !old) { cols.push('slug'); vals.push(await uniqueSlug(cfg.table, slugify(String(body[cfg.slugFrom] || '')))); }
  if (id) await db.query(`UPDATE ${cfg.table} SET ${cols.map((c, i) => `${c} = $${i + 1}`).join(', ')} WHERE id = $${cols.length + 1}`, [...vals, id]);
  else await db.query(`INSERT INTO ${cfg.table}(${cols.join(',')}) VALUES (${cols.map((_, i) => '$' + (i + 1)).join(',')})`, vals);
  toRemove.forEach(([k, n]) => removeFile(k, n));
  res.redirect(req.app.locals.url('/admin/' + req.params.key));
}));

router.post(`/:key(${KEYS})/:id(\\d+)/hapus`, cfgOr404, onlyAdmin, wrap(async (req, res) => {
  const cfg = R[req.params.key];
  let rows;
  try { ({ rows } = await db.query(`DELETE FROM ${cfg.table} WHERE id = $1 RETURNING *`, [Number(req.params.id)])); }
  catch (e) {
    if (e.code === '23503') return res.status(409).render('error', { title: 'Tidak dapat dihapus', message: 'Kategori ini masih dipakai oleh berita. Pindahkan atau hapus berita tersebut terlebih dahulu.' });
    throw e;
  }
  if (rows[0]) cfg.fields.forEach(f => { if (f.type === 'image' && rows[0][f.name]) removeFile('images', rows[0][f.name]); if (f.type === 'file' && rows[0][f.name]) removeFile('docs', rows[0][f.name]); });
  res.redirect(req.app.locals.url('/admin/' + req.params.key));
}));

router.use((err, req, res, next) => {
  if (err && err.code === 'LIMIT_FILE_SIZE') return res.status(413).render('error', { title: 'Berkas terlalu besar', message: 'Ukuran maksimum 25 MB.' });
  next(err);
});

module.exports = router;
