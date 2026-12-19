// Ekspor tabel layanan ke Excel (.xlsx) dan PDF (landscape).
const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');

const TZ = 'Asia/Jakarta';
const fmtDate = d => new Date(d).toLocaleString('id-ID', { timeZone: TZ, dateStyle: 'medium', timeStyle: 'short' });

// Definisi kolom lengkap; lebar dalam karakter (Excel) dan poin (PDF)
function columns(svc) {
  const cols = [
    { key: 'no', title: 'No', w: 5, pw: 24 },
    { key: 'created_at', title: 'Tanggal Masuk', w: 20, pw: 70, get: r => fmtDate(r.created_at) },
    { key: 'name', title: 'Nama', w: 26, pw: 85 },
    { key: 'institution', title: 'Instansi', w: 26, pw: 85 },
    { key: 'email', title: 'Email', w: 30, pw: 115 },
    { key: 'whatsapp', title: 'No. WhatsApp', w: 18, pw: 66 },
    { key: 'message', title: svc.msg, w: 50, pw: 0 }, // pw 0 = sisa lebar
  ];
  if (svc.letter) cols.push({ key: 'letter_name', title: 'Surat (nama berkas)', w: 28, pw: 85 });
  cols.push({ key: 'status', title: 'Status', w: 11, pw: 40 });
  return cols;
}
const cell = (c, r, i) => c.key === 'no' ? i + 1 : c.get ? c.get(r) : (r[c.key] == null ? '' : String(r[c.key]));

async function toXlsx(svc, rows, meta) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Pusbang Mitigasi'; wb.created = new Date();
  const ws = wb.addWorksheet(svc.label.slice(0, 31), {
    pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 } },
  });
  const cols = columns(svc);
  ws.mergeCells(1, 1, 1, cols.length);
  ws.getCell(1, 1).value = `Data ${svc.label} – Pusbang Mitigasi`;
  ws.getCell(1, 1).font = { bold: true, size: 14 };
  ws.mergeCells(2, 1, 2, cols.length);
  ws.getCell(2, 1).value = meta;
  ws.getCell(2, 1).font = { italic: true, color: { argb: 'FF555555' } };
  const head = ws.getRow(4);
  cols.forEach((c, i) => { head.getCell(i + 1).value = c.title; ws.getColumn(i + 1).width = c.w; });
  head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  head.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  head.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F6F3F' } }; });
  head.height = 22;
  rows.forEach((r, i) => {
    const row = ws.addRow(cols.map(c => cell(c, r, i)));
    row.alignment = { vertical: 'top', wrapText: true };
    row.getCell(1).alignment = { vertical: 'top', horizontal: 'center' };
  });
  ws.eachRow({ includeEmpty: false }, (row, n) => {
    if (n < 4) return;
    row.eachCell(c => { c.border = { top: { style: 'thin', color: { argb: 'FFBBBBBB' } }, left: { style: 'thin', color: { argb: 'FFBBBBBB' } }, bottom: { style: 'thin', color: { argb: 'FFBBBBBB' } }, right: { style: 'thin', color: { argb: 'FFBBBBBB' } } }; });
  });
  ws.views = [{ state: 'frozen', ySplit: 4 }];
  ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: cols.length } };
  ws.headerFooter = { oddFooter: '&LPusbang Mitigasi&RHalaman &P dari &N' };
  ws.pageSetup.printTitlesRow = '4:4';
  return wb.xlsx.writeBuffer();
}

function toPdf(svc, rows, meta) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 28, bufferPages: true });
    const chunks = [];
    doc.on('data', c => chunks.push(c)); doc.on('end', () => resolve(Buffer.concat(chunks))); doc.on('error', reject);
    const cols = columns(svc);
    const left = doc.page.margins.left, width = doc.page.width - left - doc.page.margins.right;
    const fixed = cols.reduce((a, c) => a + c.pw, 0);
    cols.forEach(c => { if (!c.pw) c.pw = Math.max(150, width - fixed); });
    const total = cols.reduce((a, c) => a + c.pw, 0), k = width / total;
    cols.forEach(c => { c.pw = c.pw * k; });
    const pad = 3, fs = 7.5, bottom = doc.page.height - doc.page.margins.bottom - 14;

    const header = () => {
      let x = left; const y = doc.y;
      doc.font('Helvetica-Bold').fontSize(fs);
      const h = Math.max(...cols.map(c => doc.heightOfString(c.title, { width: c.pw - pad * 2 }))) + pad * 2;
      cols.forEach(c => {
        doc.rect(x, y, c.pw, h).fillAndStroke('#1f6f3f', '#1f6f3f');
        doc.fillColor('#ffffff').text(c.title, x + pad, y + pad, { width: c.pw - pad * 2, align: 'left' });
        x += c.pw;
      });
      doc.fillColor('#000000'); doc.y = y + h;
    };
    doc.font('Helvetica-Bold').fontSize(14).text(`Data ${svc.label} – Pusbang Mitigasi`, left, doc.page.margins.top);
    doc.font('Helvetica-Oblique').fontSize(8).fillColor('#555555').text(meta).fillColor('#000000').moveDown(0.6);
    header();
    rows.forEach((r, i) => {
      doc.font('Helvetica').fontSize(fs);
      const vals = cols.map(c => cell(c, r, i));
      const h = Math.max(...vals.map((v, j) => doc.heightOfString(v, { width: cols[j].pw - pad * 2 }))) + pad * 2;
      if (doc.y + h > bottom) { doc.addPage(); header(); }
      let x = left; const y = doc.y;
      if (i % 2) doc.rect(left, y, width, h).fill('#f3f7f4');
      doc.fillColor('#000000');
      vals.forEach((v, j) => {
        doc.rect(x, y, cols[j].pw, h).lineWidth(0.4).stroke('#bbbbbb');
        doc.font('Helvetica').fontSize(fs).fillColor('#000000').text(v, x + pad, y + pad, { width: cols[j].pw - pad * 2 });
        x += cols[j].pw;
      });
      doc.y = y + h;
    });
    if (!rows.length) doc.font('Helvetica-Oblique').fontSize(9).text('Tidak ada data.', left, doc.y + 6);
    const range = doc.bufferedPageRange();
    for (let p = 0; p < range.count; p++) {
      doc.switchToPage(p);
      doc.font('Helvetica').fontSize(7).fillColor('#666666').text(`Halaman ${p + 1} dari ${range.count}`, left, doc.page.height - doc.page.margins.bottom + 2, { width, align: 'right', lineBreak: false });
    }
    doc.end();
  });
}

module.exports = { toXlsx, toPdf };
