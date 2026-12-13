-- Titik koordinat KHDTK (untuk peta)
ALTER TABLE khdtk
  ADD COLUMN latitude  DOUBLE PRECISION CHECK (latitude  BETWEEN -90  AND 90),
  ADD COLUMN longitude DOUBLE PRECISION CHECK (longitude BETWEEN -180 AND 180);
