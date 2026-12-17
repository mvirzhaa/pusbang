// Captcha teks buatan sendiri (tanpa layanan eksternal). Jawaban tidak disimpan di cookie, hanya HMAC-nya.
const crypto = require('crypto');
const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const TTL = 10 * 60 * 1000;
const secret = () => process.env.SESSION_SECRET || '';
const mac = (text, t) => crypto.createHmac('sha256', secret()).update('captcha|' + text + '|' + t).digest('hex');
const rnd = (n) => crypto.randomInt(n);

function generate(text) {
  text = text || Array.from({ length: 5 }, () => CHARS[rnd(CHARS.length)]).join('');
  const t = Date.now();
  const W = 170, H = 54;
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Kode captcha"><rect width="100%" height="100%" fill="#eef4ef"/>`;
  for (let i = 0; i < 6; i++)
    svg += `<line x1="${rnd(W)}" y1="${rnd(H)}" x2="${rnd(W)}" y2="${rnd(H)}" stroke="#${['9bb8a5', 'c5a84a', '7aa0b5'][i % 3]}" stroke-width="${1 + rnd(2)}" opacity=".7"/>`;
  [...text].forEach((ch, i) => {
    const x = 18 + i * 29 + rnd(6), y = 36 + rnd(8) - 4, rot = rnd(41) - 20, size = 28 + rnd(6);
    svg += `<text x="${x}" y="${y}" font-family="Verdana,Arial,sans-serif" font-weight="700" font-size="${size}" fill="#${['134a28', '1f6b3a', '3d3d6b', '7a4a12'][rnd(4)]}" transform="rotate(${rot} ${x} ${y})">${ch}</text>`;
  });
  for (let i = 0; i < 25; i++) svg += `<circle cx="${rnd(W)}" cy="${rnd(H)}" r="1" fill="#445" opacity=".5"/>`;
  svg += '</svg>';
  return { svg, token: { t, h: mac(text, t) } };
}

function verify(token, answer) {
  if (!token || typeof token.h !== 'string' || typeof token.t !== 'number') return false;
  if (Date.now() - token.t > TTL || token.t > Date.now() + 1000) return false;
  const a = Buffer.from(mac(String(answer || '').trim().toUpperCase(), token.t)), b = Buffer.from(token.h);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
module.exports = { generate, verify };
