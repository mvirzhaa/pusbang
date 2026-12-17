// Konfirmasi hapus tanpa inline script (kompatibel dengan CSP)
document.addEventListener('submit', function (e) {
  var msg = e.target.getAttribute('data-confirm');
  if (msg && !window.confirm(msg)) e.preventDefault();
});

// Lightbox galeri: klik foto untuk memperbesar, klik video untuk memutar (YouTube).
(function () {
  var items = Array.prototype.slice.call(document.querySelectorAll('[data-gallery]'));
  if (!items.length) return;
  var dlg = document.createElement('dialog');
  dlg.className = 'lightbox';
  dlg.innerHTML = '<button type="button" class="lb-close" aria-label="Tutup">×</button>' +
    '<button type="button" class="lb-nav lb-prev" aria-label="Sebelumnya">‹</button>' +
    '<div class="lb-stage"></div><p class="lb-cap"></p>' +
    '<button type="button" class="lb-nav lb-next" aria-label="Berikutnya">›</button>';
  document.body.appendChild(dlg);
  var stage = dlg.querySelector('.lb-stage'), cap = dlg.querySelector('.lb-cap'), idx = 0;

  function show(i) {
    idx = (i + items.length) % items.length;
    var el = items[idx];
    stage.textContent = '';
    if (el.dataset.video) {
      var f = document.createElement('iframe');
      f.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(el.dataset.video) + '?autoplay=1&rel=0';
      f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      f.allowFullscreen = true; f.title = el.dataset.title;
      stage.appendChild(f);
    } else {
      var img = document.createElement('img');
      img.src = el.dataset.src; img.alt = el.dataset.title;
      stage.appendChild(img);
    }
    cap.textContent = el.dataset.title + (el.dataset.caption ? ' — ' + el.dataset.caption : '');
    var many = items.length > 1;
    dlg.querySelector('.lb-prev').hidden = dlg.querySelector('.lb-next').hidden = !many;
  }
  items.forEach(function (el, i) {
    el.addEventListener('click', function () { show(i); if (!dlg.open) dlg.showModal(); });
  });
  dlg.querySelector('.lb-close').addEventListener('click', function () { dlg.close(); });
  dlg.querySelector('.lb-prev').addEventListener('click', function () { show(idx - 1); });
  dlg.querySelector('.lb-next').addEventListener('click', function () { show(idx + 1); });
  dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); }); // klik latar
  dlg.addEventListener('close', function () { stage.textContent = ''; }); // hentikan video
  dlg.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') show(idx - 1);
    if (e.key === 'ArrowRight') show(idx + 1);
  });
})();

// Filter/pilihan pada toolbar daftar admin langsung diterapkan saat diubah
document.addEventListener('change', function (e) {
  var t = e.target;
  if (t && t.hasAttribute && t.hasAttribute('data-autosubmit') && t.form) {
    var pg = t.form.querySelector('input[name="page"]'); if (pg) pg.remove();
    t.form.submit();
  }
});

// Ikon pencarian di header: buka/tutup kolom cari (tanpa JS, ikon menuju halaman /cari)
(function () {
  var btn = document.querySelector('[data-search-toggle]'), bar = document.querySelector('.searchbar');
  if (!btn || !bar) return;
  btn.addEventListener('click', function (e) {
    e.preventDefault();
    bar.hidden = !bar.hidden;
    if (!bar.hidden) bar.querySelector('input').focus();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !bar.hidden) { bar.hidden = true; btn.focus(); } });
})();

// Sidebar admin: bagian menu dapat dibuka/tutup (accordion); keadaan diingat di browser.
(function () {
  var secs = document.querySelectorAll('details.sb-sec');
  if (!secs.length) return;
  var KEY = 'admSidebar', saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) {}
  secs.forEach(function (d) {
    var name = d.getAttribute('data-sec');
    if (!d.hasAttribute('data-active') && saved[name] === true) d.open = true;   // bagian halaman aktif selalu terbuka
    if (!d.hasAttribute('data-active') && saved[name] === false) d.open = false;
    d.addEventListener('toggle', function () {
      saved[name] = d.open;
      try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) {}
    });
  });
})();

// Captcha: "Kode baru" memuat gambar baru tanpa memuat ulang halaman
(function () {
  var a = document.getElementById('captcha-refresh'), img = document.getElementById('captcha-img');
  if (!a || !img) return;
  var BASE = (document.querySelector('meta[name="base-path"]') || {}).content || '';
  a.addEventListener('click', function (e) { e.preventDefault(); img.src = BASE + '/admin/captcha.svg?' + Date.now(); });
})();
