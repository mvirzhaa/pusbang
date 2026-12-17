-- Halaman Fokus (3 tabel), permintaan layanan (buku tamu, kunjungan, permohonan data, pengaduan), infografis
CREATE TABLE focus_perencanaan (id SERIAL PRIMARY KEY, title TEXT NOT NULL, year INT NOT NULL, sort_order INT NOT NULL DEFAULT 0);
CREATE TABLE focus_fasilitasi  (id SERIAL PRIMARY KEY, title TEXT NOT NULL, year INT NOT NULL, sort_order INT NOT NULL DEFAULT 0);
CREATE TABLE focus_laboratorium(id SERIAL PRIMARY KEY, title TEXT NOT NULL, year INT NOT NULL, sort_order INT NOT NULL DEFAULT 0);

CREATE TABLE infographics (
  id SERIAL PRIMARY KEY, title TEXT NOT NULL, image TEXT NOT NULL, caption TEXT NOT NULL DEFAULT '',
  sort_order INT NOT NULL DEFAULT 0, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE service_requests (
  id SERIAL PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('buku-tamu','kunjungan','permohonan-data','pengaduan')),
  name TEXT NOT NULL, institution TEXT NOT NULL DEFAULT '', email TEXT NOT NULL,
  whatsapp TEXT NOT NULL, message TEXT NOT NULL,
  letter_file TEXT NOT NULL DEFAULT '', letter_name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'baru' CHECK (status IN ('baru','diproses','selesai')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX service_requests_type_idx ON service_requests (type, created_at DESC);

-- Pindahkan pengajuan kunjungan lama (tujuan dan tanggal dimasukkan ke teks keperluan)
INSERT INTO service_requests(type,name,institution,email,whatsapp,message,status,created_at)
SELECT 'kunjungan', name, institution, email, phone,
       purpose || E'\n\nTujuan: ' || destination || COALESCE(E'\nRencana tanggal: ' || visit_date::text, ''), status, created_at
FROM visit_requests;
DROP TABLE visit_requests;
