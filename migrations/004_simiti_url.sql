-- Tautan SIMITI: isi dengan demo.simiti.id bila belum diatur (atau masih placeholder)
INSERT INTO site_settings(key,value) VALUES ('simiti_url','https://demo.simiti.id/')
  ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
  WHERE site_settings.value = '' OR site_settings.value LIKE '%example.go.id%';
