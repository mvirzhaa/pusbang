// Peta KHDTK (Leaflet + OpenStreetMap). Tanpa inline script agar sesuai CSP.
(function () {
  if (!window.L) return;
  var BASE = (document.querySelector('meta[name="base-path"]') || {}).content || '';
  L.Icon.Default.imagePath = BASE + '/vendor/leaflet/images/';
  var INDONESIA = [-2.5, 118];

  function baseMap(el, center, zoom) {
    var m = L.map(el, { scrollWheelZoom: false }).setView(center, zoom);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(m);
    m.on('focus', function () { m.scrollWheelZoom.enable(); });
    m.on('blur', function () { m.scrollWheelZoom.disable(); });
    return m;
  }

  // Peta tampilan publik: data-points = [{slug,name,summary,latitude,longitude}]
  document.querySelectorAll('[data-khdtk-map]').forEach(function (el) {
    var pts = JSON.parse(el.getAttribute('data-points') || '[]');
    var single = el.hasAttribute('data-single');
    var m = baseMap(el, INDONESIA, 4), bounds = [];
    pts.forEach(function (p) {
      var ll = [p.latitude, p.longitude];
      var mk = L.marker(ll, { title: p.name }).addTo(m);
      var box = document.createElement('div');
      var h = document.createElement('strong'); h.textContent = p.name; box.appendChild(h);
      if (!single) {
        if (p.summary) { var s = document.createElement('div'); s.textContent = p.summary; box.appendChild(s); }
        var a = document.createElement('a'); a.href = BASE + '/khdtk/' + encodeURIComponent(p.slug); a.textContent = 'Lihat detail →'; box.appendChild(a);
      }
      mk.bindPopup(box);
      bounds.push(ll);
    });
    if (single && bounds.length) m.setView(bounds[0], 11);
    else if (bounds.length > 1) m.fitBounds(bounds, { padding: [40, 40], maxZoom: 9 });
    else if (bounds.length === 1) m.setView(bounds[0], 9);
  });

  // Pemilih titik di admin: klik peta / seret penanda untuk mengisi latitude & longitude
  document.querySelectorAll('[data-map-picker]').forEach(function (el) {
    var latIn = document.querySelector('input[name="latitude"]'), lngIn = document.querySelector('input[name="longitude"]');
    if (!latIn || !lngIn) return;
    var lat = parseFloat(String(latIn.value).replace(',', '.')), lng = parseFloat(String(lngIn.value).replace(',', '.'));
    var has = isFinite(lat) && isFinite(lng);
    var m = baseMap(el, has ? [lat, lng] : INDONESIA, has ? 11 : 4), mk = null;
    m.scrollWheelZoom.enable();
    function put(ll, move) {
      if (!mk) {
        mk = L.marker(ll, { draggable: true }).addTo(m);
        mk.on('dragend', function () { fill(mk.getLatLng()); });
      } else mk.setLatLng(ll);
      if (move) m.setView(ll, Math.max(m.getZoom(), 11));
    }
    function fill(ll) { latIn.value = ll.lat.toFixed(6); lngIn.value = ll.lng.toFixed(6); }
    if (has) put([lat, lng], false);
    m.on('click', function (e) { put(e.latlng, false); fill(e.latlng); });
    function fromInputs() {
      var a = parseFloat(String(latIn.value).replace(',', '.')), b = parseFloat(String(lngIn.value).replace(',', '.'));
      if (isFinite(a) && isFinite(b) && Math.abs(a) <= 90 && Math.abs(b) <= 180) put([a, b], true);
    }
    latIn.addEventListener('change', fromInputs); lngIn.addEventListener('change', fromInputs);
    var clear = document.getElementById('map-clear');
    if (clear) clear.addEventListener('click', function () { latIn.value = ''; lngIn.value = ''; if (mk) { m.removeLayer(mk); mk = null; } });
    // peta dalam form yang baru tampil perlu menghitung ulang ukuran
    setTimeout(function () { m.invalidateSize(); }, 200);
  });
})();
