const express = require('express');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const db = require('../db');
const { upload, saveImage, saveDoc, removeFile, uploadDir } = require('../uploads');
const captcha = require('../captcha');
const path = require('path');
const fs = require('fs');

const PROVINCES = require('../provinces');
const exporter = require('../export');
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
  leaders: { label: 'Profil Pimpinan', table: 'leaders', order: 'sort_order, id', list: ['name', 'position'], fields: [
    { name: 'name', label: 'Nama dan gelar', type: 'text', required: true }, { name: 'position', label: 'Jabatan', type: 'text', required: true },
    { name: 'photo', label: 'Foto resmi', type: 'image', crop: true }, { name: 'bio', label: 'Riwayat singkat dan karier', type: 'textarea' },
    { name: 'sort_order', label: 'Urutan', type: 'number' }] },
  khdtk: { label: 'KHDTK', table: 'khdtk', order: 'sort_order, id', list: ['name', 'province', 'location'], slugFrom: 'name', fields: [
    { name: 'name', label: 'Nama KHDTK', type: 'text', required: true }, { name: 'photo', label: 'Foto', type: 'image', crop: true },
    { name: 'summary', label: 'Ringkasan (untuk daftar)', type: 'text' }, { name: 'description', label: 'Profil dan karakteristik', type: 'textarea' },
    { name: 'province', label: 'Provinsi', type: 'select', options: [['', '— pilih provinsi —'], ...PROVINCES.map(p => [p, p])] },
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
  'fokus-perencanaan': { label: 'Perencanaan dan Formulasi', table: 'focus_perencanaan', order: 'year DESC, sort_order, id', list: ['title', 'year'], fields: [
    { name: 'title', label: 'Judul', type: 'text', required: true }, { name: 'year', label: 'Tahun', type: 'number', required: true, min: 1900, max: 2100 },
    { name: 'sort_order', label: 'Urutan (opsional, untuk tahun yang sama)', type: 'number' }] },
  'fokus-fasilitasi': { label: 'Fasilitasi Penerapan', table: 'focus_fasilitasi', order: 'year DESC, sort_order, id', list: ['title', 'year'], fields: [
    { name: 'title', label: 'Judul', type: 'text', required: true }, { name: 'year', label: 'Tahun', type: 'number', required: true, min: 1900, max: 2100 },
    { name: 'sort_order', label: 'Urutan (opsional, untuk tahun yang sama)', type: 'number' }] },
  'fokus-laboratorium': { label: 'Laboratorium', table: 'focus_laboratorium', order: 'year DESC, sort_order, id', list: ['title', 'year'], fields: [
    { name: 'title', label: 'Judul', type: 'text', required: true }, { name: 'year', label: 'Tahun', type: 'number', required: true, min: 1900, max: 2100 },
    { name: 'sort_order', label: 'Urutan (opsional, untuk tahun yang sama)', type: 'number' }] },
  infografis: { label: 'Infografis', table: 'infographics', order: 'sort_order, id DESC', list: ['title', 'created_at'], fields: [
    { name: 'title', label: 'Judul', type: 'text', required: true }, { name: 'image', label: 'Gambar infografis', type: 'image', required: true },
    { name: 'caption', label: 'Keterangan (opsional)', type: 'textarea' }, { name: 'sort_order', label: 'Urutan (kecil tampil lebih dulu)', type: 'number' }] },
  events: { label: 'Agenda', table: 'events', order: 'event_date DESC, id DESC', list: ['title', 'event_date', 'location'], fields: [
    { name: 'title', label: 'Nama kegiatan', type: 'text', required: true }, { name: 'event_date', label: 'Tanggal', type: 'date', required: true },
    { name: 'location', label: 'Lokasi', type: 'text' }, { name: 'description', label: 'Keterangan', type: 'textarea' }] },
  gallery: { label: 'Galeri', table: 'gallery', order: 'created_at DESC, id DESC', list: ['title', 'kind', 'category_id'], fields: [
    { name: 'title', label: 'Judul', type: 'text', required: true }, { name: 'kind', label: 'Jenis', type: 'select', options: [['foto', 'Foto'], ['video', 'Video (YouTube)']], required: true },
    { name: 'category_id', label: 'Kategori galeri (opsional)', type: 'select', optionsFrom: 'gallery_categories', nullable: true },
    { name: 'image', label: 'Foto (untuk jenis Foto)', type: 'image', crop: true }, { name: 'video_url', label: 'Tautan YouTube (untuk jenis Video)', type: 'text' },
    { name: 'caption', label: 'Keterangan', type: 'textarea' }] },
  publications: { label: 'Publikasi', table: 'publications', order: 'published_at DESC, id DESC', list: ['title', 'category', 'published_at', 'downloads'], fields: [
    { name: 'title', label: 'Judul', type: 'text', required: true }, { name: 'category', label: 'Kategori (mis. Laporan, Buku, Bahan Paparan)', type: 'text', required: true },
    { name: 'published_at', label: 'Tanggal', type: 'date' }, { name: 'description', label: 'Deskripsi', type: 'textarea' },
    { name: 'cover', label: 'Gambar sampul / thumbnail (disarankan potret, mis. sampul buku)', type: 'image', crop: true },
    { name: 'file_name', label: 'Berkas (pdf/doc/xls/ppt/zip, maks. 25 MB)', type: 'file' }] },
};
const KEYS = Object.keys(R).join('|');
const settingKeys = [
  ['site_name', 'Nama singkat', 'text'], ['full_name', 'Nama lengkap', 'text'], ['parent_org', 'Induk organisasi', 'text'], ['tagline', 'Tagline', 'text'],
  ['welcome_text', 'Teks sambutan kepala pusat', 'textarea'], ['khdtk_intro', 'Pengantar umum KHDTK', 'textarea'],
  ['visit_info', 'Informasi kunjungan', 'textarea'],
  ['simiti_url', 'Tautan SIMITI (https://…)', 'text'],
  ['instagram_url', 'Instagram', 'text'], ['youtube_url', 'YouTube', 'text'], ['facebook_url', 'Facebook', 'text'], ['x_url', 'X (Twitter)', 'text'],
];
const officeKeys = [
  ['intro', 'Tentang Pusbang Mitigasi', 'textarea'], ['tusi', 'Tugas dan fungsi', 'textarea'], ['org_structure', 'Struktur organisasi', 'textarea'],
  ['address', 'Alamat kantor (lokasi)', 'textarea'], ['email', 'Email', 'text'], ['phone', 'Telepon kantor', 'text'], ['whatsapp', 'No. WhatsApp', 'text'],
  ['office_hours', 'Jam layanan (mis. Senin–Jumat, 08.00–16.00 WIB)', 'text'], ['map_url', 'Tautan peta kantor (https://…, mis. dari Google Maps)', 'text'],
  ['office_lat', 'Latitude kantor (mis. -6.5944, untuk peta di halaman Profil Kantor)', 'text'], ['office_lng', 'Longitude kantor (mis. 106.7892)', 'text'],
];

// ---------- Login ----------
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false,
  handler: (req, res) => res.status(429).render('admin/login', { title: 'Login', error: 'Terlalu banyak percobaan. Coba lagi nanti.' }) });
router.get('/captcha.svg', (req, res) => {
  const c = captcha.generate();
  req.session.cap = c.token;
  res.set({ 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store' }).send(c.svg);
});
const loginView = (res, error, code = 200) => res.status(code).render('admin/login', { title: 'Login', error });
router.get('/login', (req, res) => loginView(res, null));
router.post('/login', loginLimiter, wrap(async (req, res) => {
  const capOk = captcha.verify(req.session.cap, req.body.captcha);
  delete req.session.cap; // satu kali pakai per percobaan
  if (!capOk) return loginView(res, 'Kode captcha salah atau kedaluwarsa. Coba lagi.', 400);
  const { rows } = await db.query('SELECT * FROM admins WHERE username = $1', [String(req.body.username || '')]);
  const ok = rows[0] && await bcrypt.compare(String(req.body.password || ''), rows[0].password_hash);
  if (!ok) return loginView(res, 'Username atau password salah.', 401);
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
  res.render('admin/dashboard', { title: 'Dashboard', SERVICE_LABELS: { 'buku-tamu': 'Buku Tamu', kunjungan: 'Kunjungan', 'permohonan-data': 'Permohonan Data', pengaduan: 'Pengaduan' }, c: {
    articles: await n('articles'), gallery: await n('gallery'), publications: await n('publications'), khdtk: await n('khdtk'),
    newVisits: await n('service_requests', "WHERE status = 'baru'"),
    newByType: Object.fromEntries((await db.query("SELECT type, count(*)::int n FROM service_requests WHERE status = 'baru' GROUP BY type")).rows.map(r => [r.type, r.n])),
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

// ---------- Pengaturan & profil kantor ----------
const settingPages = {
  pengaturan: { title: 'Pengaturan Situs', keys: settingKeys },
  'profil-kantor': { title: 'Profil Kantor', keys: officeKeys },
};
for (const [slug, pg] of Object.entries(settingPages)) {
  router.get('/' + slug, onlyAdmin, (req, res) => res.render('admin/settings', { title: pg.title, action: slug, keys: pg.keys, saved: req.query.saved === '1' }));
  router.post('/' + slug, onlyAdmin, wrap(async (req, res) => {
    for (const [k] of pg.keys) {
      if (!(k in req.body)) continue; // jangan menimpa pengaturan yang tidak dikirim
      await db.query('INSERT INTO site_settings(key,value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value', [k, String(req.body[k] || '').slice(0, 10000)]);
    }
    res.redirect(req.app.locals.url('/admin/' + slug + '?saved=1'));
  }));
}

// ---------- Permintaan layanan (buku tamu, kunjungan, permohonan data, pengaduan) ----------
const SERVICE = {
  'buku-tamu': { label: 'Buku Tamu', msg: 'Keperluan', letter: false },
  kunjungan: { label: 'Kunjungan', msg: 'Keperluan', letter: true },
  'permohonan-data': { label: 'Permohonan Data', msg: 'Keperluan', letter: true },
  pengaduan: { label: 'Pengaduan', msg: 'Isi pengaduan', letter: false },
};
const SVC = Object.keys(SERVICE).join('|');
router.get('/kontak', (req, res) => res.redirect(req.app.locals.url('/admin/profil-kantor')));
router.get('/kunjungan', (req, res) => res.redirect(req.app.locals.url('/admin/layanan/kunjungan')));
// Filter daftar layanan (dipakai tampilan dan ekspor)
function serviceFilter(type, query) {
  const params = [type], where = ['type = $1'];
  const q = String(query.q || '').trim().slice(0, 100);
  if (q) { params.push(ilike(q)); where.push('(' + ['name', 'institution', 'email', 'whatsapp', 'message', 'status', 'created_at'].map(c => `${c}::text ILIKE $${params.length}`).join(' OR ') + ')'); }
  const status = ['baru', 'diproses', 'selesai'].includes(query.status) ? query.status : '';
  if (status) { params.push(status); where.push(`status = $${params.length}`); }
  const dir = query.dir === 'asc' ? 'ASC' : 'DESC';
  const sort = { created_at: 'created_at', name: 'name', institution: 'institution', status: 'status' }[query.sort] || 'created_at';
  return { params, q, status, dir, sort, W: 'WHERE ' + where.join(' AND ') };
}
router.get(`/layanan/:type(${SVC})`, wrap(async (req, res) => {
  const type = req.params.type;
  const { params, q, status, dir, sort, W } = serviceFilter(type, req.query);
  const total = (await db.query(`SELECT count(*)::int n FROM service_requests ${W}`, params)).rows[0].n;
  const pg = pageInfo(req, total);
  const rows = (await db.query(`SELECT * FROM service_requests ${W} ORDER BY ${sort} ${dir}, id DESC LIMIT ${pg.per} OFFSET ${pg.offset}`, params)).rows;
  res.render('admin/service', { title: SERVICE[type].label, type, svc: SERVICE[type], rows, pg, q, status, sort, dir: dir.toLowerCase(), PER_OPTIONS,
    qs: makeQs(req, k => ['q', 'per', 'sort', 'dir', 'page', 'status'].includes(k)) });
}));
// Unduh tabel (semua baris yang cocok dengan pencarian/filter, tanpa paging) sebagai Excel atau PDF landscape
router.get(`/layanan/:type(${SVC})/ekspor.:fmt(xlsx|pdf)`, wrap(async (req, res) => {
  const { type, fmt } = req.params, svc = SERVICE[type];
  const { params, q, status, dir, sort, W } = serviceFilter(type, req.query);
  const rows = (await db.query(`SELECT * FROM service_requests ${W} ORDER BY ${sort} ${dir}, id DESC`, params)).rows;
  const stamp = new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'long', timeStyle: 'short' });
  const meta = `Diunduh ${stamp} WIB · ${rows.length} data` + (status ? ` · status: ${status}` : '') + (q ? ` · pencarian: "${q}"` : '');
  const file = `${type}-${new Date().toISOString().slice(0, 10)}.${fmt}`;
  const buf = fmt === 'xlsx' ? await exporter.toXlsx(svc, rows, meta) : await exporter.toPdf(svc, rows, meta);
  res.set({ 'Content-Type': fmt === 'xlsx' ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'application/pdf',
    'Content-Disposition': `attachment; filename="${file}"`, 'Cache-Control': 'no-store' }).send(Buffer.from(buf));
}));
router.get('/layanan/:id(\\d+)/surat', wrap(async (req, res, next) => {
  const r = (await db.query("SELECT letter_file, letter_name FROM service_requests WHERE id = $1 AND letter_file <> ''", [Number(req.params.id)])).rows[0];
  const file = r && path.join(uploadDir, 'letters', path.basename(r.letter_file));
  if (!r || !fs.existsSync(file)) return next();
  res.download(file, r.letter_name || r.letter_file);
}));
router.post('/layanan/:id(\\d+)/status', wrap(async (req, res) => {
  const row = (await db.query('SELECT type FROM service_requests WHERE id = $1', [Number(req.params.id)])).rows[0];
  if (row && ['baru', 'diproses', 'selesai'].includes(req.body.status))
    await db.query('UPDATE service_requests SET status = $1 WHERE id = $2', [req.body.status, Number(req.params.id)]);
  res.redirect(req.get('referer') && /\/admin\/layanan\//.test(req.get('referer')) ? new URL(req.get('referer')).pathname + new URL(req.get('referer')).search : req.app.locals.url('/admin/layanan/' + (row ? row.type : 'kunjungan')));
}));
router.post('/layanan/:id(\\d+)/hapus', onlyAdmin, wrap(async (req, res) => {
  const row = (await db.query('DELETE FROM service_requests WHERE id = $1 RETURNING type, letter_file', [Number(req.params.id)])).rows[0];
  if (row && row.letter_file) removeFile('letters', row.letter_file);
  res.redirect(req.app.locals.url('/admin/layanan/' + (row ? row.type : 'kunjungan')));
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


// ---------- Daftar data: pencarian, filter, sorting, paging (sisi server) ----------
const PER_OPTIONS = [10, 20, 50, 100];
function makeQs(req, keep) {
  return (over = {}) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(req.query)) if (typeof v === 'string' && keep(k) && v !== '') p.set(k, v);
    for (const [k, v] of Object.entries(over)) { if (v === null || v === '') p.delete(k); else p.set(k, String(v)); }
    const s = p.toString();
    return s ? '?' + s : '?';
  };
}
const ilike = s => '%' + s.replace(/[\\%_]/g, '\\$&') + '%';
const localDate = d => d instanceof Date ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : d;

function pageInfo(req, total) {
  const per = PER_OPTIONS.includes(Number(req.query.per)) ? Number(req.query.per) : 10;
  const pages = Math.max(1, Math.ceil(total / per));
  const page = Math.min(Math.max(1, parseInt(req.query.page, 10) || 1), pages);
  return { per, pages, page, offset: (page - 1) * per, from: total ? (page - 1) * per + 1 : 0, to: Math.min(total, page * per), total };
}

async function listData(req, cfg) {
  const fieldOf = n => cfg.fields.find(f => f.name === n);
  const params = [], where = [];
  const add = v => { params.push(v); return '$' + params.length; };

  // Pencarian di semua kolom (kolom tampil + semua isian teks/angka/tanggal)
  const q = String(req.query.q || '').trim().slice(0, 100);
  const searchCols = new Set(cfg.list);
  cfg.fields.forEach(f => { if (['text', 'textarea', 'number', 'date', 'select', 'coord'].includes(f.type)) searchCols.add(f.name); });
  if (cfg.slugFrom) searchCols.add('slug');
  cfg.list.forEach(c => { const f = fieldOf(c); if (f && f.type === 'checkbox') searchCols.delete(c); });
  if (q) { const ph = add(ilike(q)); where.push('(' + [...searchCols].map(c => `${c}::text ILIKE ${ph}`).join(' OR ') + ')'); }

  // Filter per kolom (pilihan / ya-tidak) + rentang tanggal
  const full = await withOptions(cfg), filters = [];
  for (const c of cfg.list) {
    const f = full.fields.find(x => x.name === c);
    if (!f) continue;
    if (f.type === 'checkbox') filters.push({ name: c, label: f.label, options: [['1', 'Ya'], ['0', 'Tidak']] });
    else if (f.type === 'select') filters.push({ name: c, label: f.label.replace(/ \(.*/, ''), options: f.options });
  }
  for (const f of filters) {
    const v = String(req.query['f_' + f.name] || '');
    if (!v || !f.options.some(o => String(o[0]) === v)) continue;
    where.push(fieldOf(f.name).type === 'checkbox' ? `${f.name} = ${add(v === '1')}` : `${f.name}::text = ${add(v)}`);
  }
  const dateCol = cfg.list.find(c => fieldOf(c) && fieldOf(c).type === 'date');
  const dfrom = /^\d{4}-\d{2}-\d{2}$/.test(req.query.dfrom || '') ? req.query.dfrom : '', dto = /^\d{4}-\d{2}-\d{2}$/.test(req.query.dto || '') ? req.query.dto : '';
  if (dateCol && dfrom) where.push(`${dateCol} >= ${add(dfrom)}`);
  if (dateCol && dto) where.push(`${dateCol} <= ${add(dto)}`);

  // Sorting (hanya kolom yang tampil)
  const sort = cfg.list.includes(req.query.sort) ? req.query.sort : null;
  const dir = req.query.dir === 'desc' ? 'desc' : 'asc';
  const order = sort ? `${sort} ${dir.toUpperCase()} NULLS LAST, id` : cfg.order;

  const W = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const total = (await db.query(`SELECT count(*)::int n FROM ${cfg.table} ${W}`, params)).rows[0].n;
  const pg = pageInfo(req, total);
  const rows = (await db.query(`SELECT * FROM ${cfg.table} ${W} ORDER BY ${order} LIMIT ${pg.per} OFFSET ${pg.offset}`, params)).rows;
  const labels = {};
  full.fields.forEach(f => { if (f.type === 'select' && f.options) labels[f.name] = Object.fromEntries(f.options.map(o => [String(o[0]), o[1]])); });
  const selected = Object.fromEntries(filters.map(f => [f.name, String(req.query['f_' + f.name] || '')]));
  return { rows, pg, q, filters, labels, selected, sort, dir, dateCol, dfrom, dto, filtered: where.length > 0 };
}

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
  const d = await listData(req, cfg);
  res.render('admin/list', { title: cfg.label, key: req.params.key, cfg, ...d, localDate, PER_OPTIONS,
    qs: makeQs(req, k => ['q', 'per', 'sort', 'dir', 'page', 'dfrom', 'dto'].includes(k) || k.startsWith('f_')) });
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
      } else if (f.required && !(old && old[f.name] && !body['remove_' + f.name])) { errors.push(`${f.label} wajib diunggah.`); continue;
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
    else if (f.type === 'number') {
      const n = raw === '' ? 0 : parseInt(raw, 10);
      if (f.required && raw === '') errors.push(`${f.label} wajib diisi.`);
      if (raw !== '' && (!Number.isFinite(n) || (f.min !== undefined && n < f.min) || (f.max !== undefined && n > f.max))) errors.push(`${f.label}: angka tidak valid.`);
      vals.push(Number.isFinite(n) ? n : 0);
    }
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
