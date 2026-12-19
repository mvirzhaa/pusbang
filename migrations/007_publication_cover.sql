-- Gambar sampul (thumbnail) publikasi
ALTER TABLE publications ADD COLUMN IF NOT EXISTS cover TEXT NOT NULL DEFAULT '';
