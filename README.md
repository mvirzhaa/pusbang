# Website Pusbang Mitigasi

Website Pusat Pengembangan Mitigasi dan Adaptasi Bencana Hidrometeorologi Kehutanan, dibuat dari brief
"Brief_Pengembangan_Website_Pusbang_Mitigasi". Stack: Node.js (Express, EJS) + PostgreSQL. Seluruh isi
(teks, KHDTK, pimpinan, dll.) masih **placeholder** dan diganti lewat dashboard admin.

## Fitur
**Publik:** Beranda (banner, running text, sambutan kepala, berita terbaru, agenda, jelajah KHDTK, galeri foto/video,
publikasi, tautan media sosial), Profil (tentang, tusi, struktur organisasi, lokasi, pimpinan), KHDTK (daftar + detail
+ berita terkait), Berita (kategori Siaran Pers / Berita Pusbang Mitigasi / Berita KHDTK, pagination), Galeri (pagination),
Publikasi (kategori, unduh, pagination), Kunjungan (formulir pengajuan), tautan SIMITI (`/simiti`).

**Admin (`/admin`):** CRUD untuk Banner, Running Text, Berita, Kategori Berita, Agenda, Galeri, Kategori Galeri, Publikasi, KHDTK, Pimpinan; Pengaturan situs
(teks profil, kontak, tautan SIMITI & media sosial); Pengajuan kunjungan (ubah status); Pengguna; Statistik
(kunjungan halaman, berita paling dibaca, publikasi paling diunduh).

**Peta KHDTK:** setiap KHDTK punya latitude/longitude. Di admin (form KHDTK) titik ditentukan dengan klik/seret penanda pada peta, atau mengetik koordinat. Di web, peta sebaran semua KHDTK tampil di Beranda dan halaman KHDTK (klik penanda → ringkasan → detail), dan halaman detail menampilkan peta titiknya. Peta memakai Leaflet (sudah disertakan di `public/vendor/leaflet`) dengan tile OpenStreetMap, sehingga browser pengunjung perlu akses ke `tile.openstreetmap.org`.

**Fokus:** menu dropdown dengan 3 halaman (Perencanaan dan Formulasi, Fasilitasi Penerapan, Laboratorium), masing-masing tabel No, Judul, Tahun. Diisi di Admin → Fokus (No otomatis berurutan).

**Layanan:** menu dropdown berisi Buku Tamu, Kunjungan, Permohonan Data, Pengaduan (formulir: nama, instansi, email, No. Whatsapp, keperluan/isi pengaduan; Kunjungan dan Permohonan Data wajib melampirkan surat, maks. 5 MB), dan Infografis (gambar yang diunggah admin; tampil juga di Beranda). Pengiriman masuk ke Admin → Layanan (cari, filter status, ubah status, unduh surat). Surat disimpan di `uploads/letters/` dan hanya bisa diunduh admin/editor.

**Login admin:** memakai captcha teks buatan sendiri (tanpa layanan eksternal), berlaku 10 menit dan sekali pakai per percobaan.

**Hak akses:** `admin` = penuh. `editor` = tambah/ubah konten, tidak bisa menghapus, mengubah pengaturan, atau mengelola pengguna.

**Gambar:** setiap unggahan gambar otomatis diperkecil (maks. lebar 1600 px) dan dikompres (JPEG), dengan pilihan potong
otomatis (16:9, 4:3, 1:1, 3:4). **File asli tetap disimpan** di `uploads/originals/` (tidak disajikan ke publik; nama file
sama dengan versi web, ekstensi asli). Versi web ada di `uploads/images/`. Dokumen publikasi di `uploads/docs/`.

## Menjalankan
Prasyarat: Node.js ≥ 18, PostgreSQL ≥ 13.

```bash
npm install
createdb pusbang_mitigasi            # atau lewat psql / pgAdmin
cp .env.example .env                 # lalu isi DATABASE_URL, SESSION_SECRET, ADMIN_PASSWORD, UPLOAD_DIR
npm run setup                        # migrasi tabel + data contoh + akun admin
npm start                            # http://localhost:3000   (admin: /admin)
```

Di Windows, ganti `cp` dengan `copy`. Jika memakai psql: `CREATE DATABASE pusbang_mitigasi;`.

**Akun contoh** (dibuat oleh `npm run setup`):
| Username | Password | Peran |
|---|---|---|
| `admin` | nilai `ADMIN_PASSWORD` di `.env` (default `admin123`) | admin |
| `editor` | `editor123` | editor |

⚠️ Ganti password (menu Admin → Pengguna) dan hapus akun `editor` contoh sebelum produksi.

## Variabel lingkungan
`PORT`, `DATABASE_URL`, `SESSION_SECRET` (wajib), `ADMIN_USER`, `ADMIN_PASSWORD`, `UPLOAD_DIR` (folder unggahan; ikutkan
dalam backup), `SIMITI_URL` (nilai awal; bisa diubah di Pengaturan), `NODE_ENV=production` di server sebenarnya.

## Produksi (ringkas)
Jalankan di balik reverse proxy HTTPS (Nginx/Apache) dengan `NODE_ENV=production`, gunakan process manager
(pm2/systemd), dan atur `client_max_body_size` ≥ 25 MB di proxy. Backup: database PostgreSQL + folder `UPLOAD_DIR`.
Konfigurasi server dikoordinasikan dengan pengelola server.

## Struktur
`src/routes/public.js` & `admin.js` (rute; konfigurasi CRUD admin ada di `admin.js`), `src/uploads.js` (kompresi gambar),
`src/views/` (template EJS), `migrations/` (SQL), `scripts/` (migrate, seed), `public/` (CSS/JS).
Tambah tabel/kolom baru dengan menambah file `migrations/002_*.sql` lalu `npm run migrate`.

## Catatan / belum ada
- Logo (ikon Kementerian Kehutanan, tanpa tulisan) ada di `public/img/logo.png`; ganti file itu bila perlu versi resolusi lebih tinggi.
- Showcase media sosial berupa tautan (embed feed pihak ketiga belum ada).
- Banner di beranda: yang tampil adalah banner aktif dengan urutan paling kecil (jika sama, yang terbaru).


## Pembaruan terbaru
- **Publikasi:** setiap publikasi punya gambar sampul (thumbnail) yang diunggah di admin; tampil di daftar Publikasi bersama kategori, tahun, dan judul.
- **Ekspor layanan:** di Admin → Layanan (Buku Tamu, Kunjungan, Permohonan Data, Pengaduan) ada tombol *Unduh tabel* Excel (.xlsx) dan PDF, format landscape, semua kolom, mengikuti pencarian/filter yang aktif. Memerlukan `npm install` (paket `exceljs` dan `pdfkit`).
- **Lokasi dan kontak kantor:** diisi di Admin → Profil → Profil Kantor (alamat, email, telepon, WhatsApp, jam layanan, tautan peta, latitude/longitude). Tampil di halaman Profil Kantor (dengan peta bila koordinat diisi), footer, dan halaman Layanan. Halaman Kontak & Alamat yang lama digabung ke sini. Jalankan `npm run migrate` (migrasi 007).
