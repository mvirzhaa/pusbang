CREATE TABLE site_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL DEFAULT '');

CREATE TABLE admins (
  id SERIAL PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('admin','editor'))
);

CREATE TABLE banners (
  id SERIAL PRIMARY KEY, title TEXT NOT NULL, subtitle TEXT NOT NULL DEFAULT '',
  image TEXT NOT NULL DEFAULT '', link_url TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true, sort_order INT NOT NULL DEFAULT 0
);

CREATE TABLE announcements ( -- running text
  id SERIAL PRIMARY KEY, text TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true, sort_order INT NOT NULL DEFAULT 0
);

CREATE TABLE leaders (
  id SERIAL PRIMARY KEY, name TEXT NOT NULL, position TEXT NOT NULL,
  photo TEXT NOT NULL DEFAULT '', bio TEXT NOT NULL DEFAULT '', sort_order INT NOT NULL DEFAULT 0
);

CREATE TABLE khdtk (
  id SERIAL PRIMARY KEY, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '', potential TEXT NOT NULL DEFAULT '',
  photo TEXT NOT NULL DEFAULT '', sort_order INT NOT NULL DEFAULT 0
);

CREATE TABLE articles (
  id SERIAL PRIMARY KEY, slug TEXT NOT NULL UNIQUE, title TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('siaran-pers','berita-pusbang','berita-khdtk')),
  excerpt TEXT NOT NULL DEFAULT '', body TEXT NOT NULL, image TEXT NOT NULL DEFAULT '',
  khdtk_id INT REFERENCES khdtk(id) ON DELETE SET NULL,
  published_at DATE NOT NULL DEFAULT CURRENT_DATE,
  is_published BOOLEAN NOT NULL DEFAULT true,
  views INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX articles_pub_idx ON articles (is_published, published_at DESC);

CREATE TABLE events ( -- agenda kegiatan
  id SERIAL PRIMARY KEY, title TEXT NOT NULL, event_date DATE NOT NULL,
  location TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT ''
);

CREATE TABLE gallery (
  id SERIAL PRIMARY KEY, title TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'foto' CHECK (kind IN ('foto','video')),
  image TEXT NOT NULL DEFAULT '', video_url TEXT NOT NULL DEFAULT '',
  caption TEXT NOT NULL DEFAULT '', created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE publications (
  id SERIAL PRIMARY KEY, title TEXT NOT NULL, category TEXT NOT NULL DEFAULT 'Umum',
  description TEXT NOT NULL DEFAULT '', file_name TEXT NOT NULL DEFAULT '',
  original_name TEXT NOT NULL DEFAULT '', downloads INT NOT NULL DEFAULT 0,
  published_at DATE NOT NULL DEFAULT CURRENT_DATE
);

CREATE TABLE visit_requests (
  id SERIAL PRIMARY KEY, name TEXT NOT NULL, institution TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '',
  destination TEXT NOT NULL, visit_date DATE, purpose TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'baru' CHECK (status IN ('baru','diproses','selesai')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE page_views (
  day DATE NOT NULL, path TEXT NOT NULL, count INT NOT NULL DEFAULT 0,
  PRIMARY KEY (day, path)
);
