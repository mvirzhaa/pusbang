-- Kategori berita dan galeri yang dapat dikelola dari admin
CREATE TABLE article_categories (
  id SERIAL PRIMARY KEY, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL, sort_order INT NOT NULL DEFAULT 0
);
INSERT INTO article_categories(slug,name,sort_order) VALUES
  ('siaran-pers','Siaran Pers',0), ('berita-pusbang','Berita Pusbang Mitigasi',1), ('berita-khdtk','Berita KHDTK',2);

ALTER TABLE articles DROP CONSTRAINT IF EXISTS articles_category_check;
ALTER TABLE articles ADD CONSTRAINT articles_category_fk
  FOREIGN KEY (category) REFERENCES article_categories(slug) ON UPDATE CASCADE ON DELETE RESTRICT;

CREATE TABLE gallery_categories (
  id SERIAL PRIMARY KEY, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL, sort_order INT NOT NULL DEFAULT 0
);
INSERT INTO gallery_categories(slug,name,sort_order) VALUES ('kegiatan','Kegiatan',0), ('kawasan','Kawasan',1);
ALTER TABLE gallery ADD COLUMN category_id INT REFERENCES gallery_categories(id) ON DELETE SET NULL;
