require('dotenv').config();
// Zona waktu aplikasi: WIB (bisa diubah lewat TZ di .env)
process.env.TZ = process.env.TZ || 'Asia/Jakarta';
const { Pool } = require('pg');

// Kolom DATE dikembalikan sebagai teks 'YYYY-MM-DD' agar tidak bergeser oleh zona waktu
require('pg').types.setTypeParser(1082, v => v);
const pool = new Pool({ connectionString: process.env.DATABASE_URL, options: '-c timezone=' + process.env.TZ });

module.exports = {
  query: (text, params) => pool.query(text, params),
  pool,
};
