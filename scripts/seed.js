// Data contoh (placeholder). Ganti lewat dashboard admin. Aman dijalankan ulang.
const bcrypt = require('bcryptjs');
const { pool } = require('../src/db');

const settings = {
  site_name: 'Pusbang Mitigasi',
  full_name: 'Pusat Pengembangan Mitigasi dan Adaptasi Bencana Hidrometeorologi Kehutanan',
  parent_org: 'Sekretariat Jenderal Kementerian Kehutanan',
  tagline: 'Mitigasi dan adaptasi bencana hidrometeorologi kehutanan',
  intro: 'Pusbang Mitigasi merupakan satuan kerja di bawah Sekretariat Jenderal Kementerian Kehutanan yang bergerak di bidang mitigasi dan adaptasi bencana hidrometeorologi kehutanan.',
  welcome_name: 'Nama Kepala Pusat',
  welcome_text: '[Placeholder] Selamat datang di website resmi Pusbang Mitigasi. Melalui website ini kami menyampaikan informasi kelembagaan, kegiatan, dokumentasi, dan layanan kepada masyarakat.',
  tusi: '[Placeholder] Tugas dan fungsi Pusbang Mitigasi diisi sesuai dokumen resmi.',
  org_structure: '[Placeholder] Struktur organisasi diisi sesuai dokumen resmi.',
  khdtk_intro: '[Placeholder] Kawasan Hutan dengan Tujuan Khusus (KHDTK) dikelola untuk penelitian, pengembangan, pendidikan, dan pelatihan kehutanan. Isi pengantar umum dan fungsi KHDTK di sini.',
  visit_info: 'Kunjungan ke kantor atau KHDTK perlu diajukan terlebih dahulu. Isi formulir kunjungan dan tim kami akan menghubungi Anda.',
  address: '[Placeholder] Alamat kantor Pusbang Mitigasi',
  map_url: '',
  email: 'info@example.go.id',
  phone: '(000) 000-0000',
  simiti_url: process.env.SIMITI_URL || 'https://demo.simiti.id/',
  instagram_url: '', youtube_url: '', facebook_url: '', x_url: '',
};
const lorem = '[Placeholder] Isi artikel contoh. Ganti dengan konten resmi melalui dashboard admin.\n\nParagraf kedua artikel contoh.';

(async () => {
  for (const [k, v] of Object.entries(settings))
    await pool.query('INSERT INTO site_settings(key,value) VALUES ($1,$2) ON CONFLICT (key) DO NOTHING', [k, v]);
  const empty = async t => (await pool.query(`SELECT count(*)::int n FROM ${t}`)).rows[0].n === 0;

  if (await empty('banners'))
    await pool.query("INSERT INTO banners(title,subtitle,link_url) VALUES ('Mitigasi dan Adaptasi Bencana Hidrometeorologi Kehutanan','Informasi, publikasi, dan layanan Pusbang Mitigasi','/profil')");
  if (await empty('announcements'))
    await pool.query("INSERT INTO announcements(text,sort_order) VALUES ('[Placeholder] Selamat datang di website Pusbang Mitigasi',0),('[Placeholder] Pengumuman penting tampil di sini sebagai running text',1)");
  if (await empty('leaders'))
    await pool.query("INSERT INTO leaders(name,position,bio) VALUES ('Nama Kepala Pusat','Kepala Pusat','[Placeholder] Riwayat singkat dan karier.')");
  if (await empty('khdtk')) {
    // Koordinat hanya contoh (placeholder); ganti lewat admin
    const coords = [[-6.595, 106.816], [-7.25, 112.75], [-0.95, 100.35]];
    for (const [i, n] of ['KHDTK Contoh 1', 'KHDTK Contoh 2', 'KHDTK Contoh 3'].entries())
      await pool.query('INSERT INTO khdtk(slug,name,summary,description,location,potential,sort_order,latitude,longitude) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
        ['khdtk-contoh-' + (i + 1), n, '[Placeholder] Ringkasan kawasan.', '[Placeholder] Profil dan karakteristik kawasan.', '[Placeholder] Lokasi kawasan.', '[Placeholder] Potensi kawasan.', i, ...coords[i]]);
  }
  if (await empty('articles')) {
    const rows = [['Contoh siaran pers', 'siaran-pers'], ['Contoh berita Pusbang Mitigasi', 'berita-pusbang'], ['Contoh berita KHDTK', 'berita-khdtk']];
    for (const [i, [t, c]] of rows.entries())
      await pool.query('INSERT INTO articles(slug,title,category,excerpt,body) VALUES ($1,$2,$3,$4,$5)', ['contoh-berita-' + (i + 1), t, c, 'Ringkasan contoh.', lorem]);
  }
  for (const [t, n] of [['focus_perencanaan', 'Perencanaan dan Formulasi'], ['focus_fasilitasi', 'Fasilitasi Penerapan'], ['focus_laboratorium', 'Laboratorium']]) {
    if (await empty(t))
      for (const y of [2025, 2024])
        await pool.query(`INSERT INTO ${t}(title,year) VALUES ($1,$2)`, [`[Placeholder] Contoh judul ${n} ${y}`, y]);
  }
  if (await empty('events'))
    await pool.query("INSERT INTO events(title,event_date,location) VALUES ('[Placeholder] Agenda kegiatan', CURRENT_DATE + 7, 'Lokasi kegiatan')");
  if (await empty('publications'))
    await pool.query("INSERT INTO publications(title,category,description) VALUES ('[Placeholder] Publikasi contoh','Umum','Unggah berkas melalui dashboard admin.')");

  const user = process.env.ADMIN_USER || 'admin', pass = process.env.ADMIN_PASSWORD || 'admin123';
  if (!process.env.ADMIN_PASSWORD) console.warn('PERINGATAN: memakai password contoh "admin123". Ganti ADMIN_PASSWORD di .env sebelum produksi.');
  {
    await pool.query(`INSERT INTO admins(username,password_hash,role) VALUES ($1,$2,'admin')
      ON CONFLICT (username) DO UPDATE SET password_hash = EXCLUDED.password_hash`, [user, await bcrypt.hash(pass, 10)]);
    console.log('Akun admin siap:', user);
    await pool.query(`INSERT INTO admins(username,password_hash,role) VALUES ('editor',$1,'editor') ON CONFLICT (username) DO NOTHING`, [await bcrypt.hash('editor123', 10)]);
    console.log('Akun contoh editor: editor / editor123 (hak akses terbatas)');
  }
  console.log('Seed selesai.');
  await pool.end();
})().catch(e => { console.error(e); process.exit(1); });
