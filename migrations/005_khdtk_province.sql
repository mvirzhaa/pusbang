-- Provinsi KHDTK (untuk statistik jumlah provinsi). Diisi otomatis dari teks lokasi bila memuat nama provinsi.
ALTER TABLE khdtk ADD COLUMN province TEXT NOT NULL DEFAULT '';

UPDATE khdtk k SET province = m.name
FROM (
  SELECT DISTINCT ON (k2.id) k2.id, p.name
  FROM khdtk k2 JOIN (VALUES ('Aceh'),('Sumatera Utara'),('Sumatera Barat'),('Riau'),('Kepulauan Riau'),('Jambi'),('Sumatera Selatan'),('Bangka Belitung'),('Bengkulu'),('Lampung'),('DKI Jakarta'),('Jawa Barat'),('Banten'),('Jawa Tengah'),('DI Yogyakarta'),('Jawa Timur'),('Bali'),('Nusa Tenggara Barat'),('Nusa Tenggara Timur'),('Kalimantan Barat'),('Kalimantan Tengah'),('Kalimantan Selatan'),('Kalimantan Timur'),('Kalimantan Utara'),('Sulawesi Utara'),('Gorontalo'),('Sulawesi Tengah'),('Sulawesi Barat'),('Sulawesi Selatan'),('Sulawesi Tenggara'),('Maluku'),('Maluku Utara'),('Papua'),('Papua Barat'),('Papua Barat Daya'),('Papua Tengah'),('Papua Pegunungan'),('Papua Selatan')) AS p(name)
    ON lower(k2.location) LIKE '%' || lower(p.name) || '%'
  ORDER BY k2.id, length(p.name) DESC
) m
WHERE k.id = m.id;
