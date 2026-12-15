// Toolloop Prototyp: Screens und Routing (Hash-Anker, kein Build-Schritt).
// Bedienmuster eines Kleinanzeigen-Marktplatzes: Foto-Raster, Merken, Nachrichten, Inserat-Detail.
(function () {
  'use strict';
  const S = window.Store;
  const { CATEGORIES, CONDITIONS, iso } = window.ToolloopSeed;
  const $app = document.getElementById('view');
  const $nav = document.getElementById('nav');

  // ---------- Helfer ----------
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const euro = (n) => n.toLocaleString('de-DE') + ' €';
  const fmtDate = (s, opts) => new Date(s + 'T00:00').toLocaleDateString('de-DE', opts || { day: 'numeric', month: 'short' });
  const initials = (name) => name.split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase();
  const dec = (n) => n.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const firstName = (name) => name.split(' ')[0];
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  // Entfernung nie exakt: auf halbe Kilometer gerundet
  function approxKm(d) {
    if (d < 1) return 'unter 1 km';
    return 'ca. ' + dec(Math.round(d * 2) / 2).replace(',0', '') + ' km';
  }

  function fmtTime(ts) {
    const d = new Date(ts), now = new Date();
    const y = new Date(now); y.setDate(y.getDate() - 1);
    if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    if (d.toDateString() === y.toDateString()) return 'Gestern';
    return d.toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });
  }

  const ICON = {
    search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.5-4.5"/>',
    cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
    doc: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
    alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.01"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 114 2c-1 .6-1.5 1.2-1.5 2.5M12 17v.01"/>',
    // Kategorie-Symbole für Inserate ohne Foto
    'cat-Bohren & Schrauben': '<path d="M3 7h11v5H3zM14 9.5h7"/><path d="M6 12l-1 7h4l1-7"/>',
    'cat-Sägen': '<circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="1.5"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/>',
    'cat-Schleifen': '<path d="M3 15h18v4H3z"/><path d="M6 15v-5h12v5M12 10V5h5"/>',
    'cat-Garten': '<path d="M12 21V11"/><path d="M12 11C12 6 9 3 4 3c0 5 3 8 8 8zM12 14c0-4 3-7 8-7 0 4-3 7-8 7z"/>',
    'cat-Leitern': '<path d="M7 3v18M17 3v18M7 7h10M7 12h10M7 17h10"/>',
    'cat-Reinigung': '<path d="M9 9h6v12H9zM10 9V6h4v3M14 6h3l2-2M17 9l3-1M17 6l3 1"/>',
    'cat-Messen': '<path d="M3 16L16 3l5 5L8 21z"/><path d="M7 12l2 2M10 9l2 2M13 6l2 2"/>',
    'cat-sonst': '<path d="M14 6a4 4 0 00-5 5L3 17l4 4 6-6a4 4 0 005-5l-3 3-3-3z"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z"/>',
    pin: '<path d="M12 21s-7-6.2-7-11a7 7 0 0114 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    next: '<path d="M9 5l7 7-7 7"/>',
    down: '<path d="M6 9l6 6 6-6"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v4h16v-4"/>',
    heart: '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0112 7.4 4.3 4.3 0 0119.5 10c0 5.4-7.5 10-7.5 10z"/>',
    send: '<path d="M4 12l16-8-6 16-2.5-6.5z"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
    map: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
    locate: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
    shield: '<path d="M12 3l8 3v6c0 4.5-3.4 8.2-8 9-4.6-.8-8-4.5-8-9V6z"/>',
    cash: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M7 9v.01M17 15v.01"/>',
  };
  // Einstellungen vom Server (Schutzpreis, Stadtteile, Demo-Login), beim Start geladen
  let CFG = { demoLogin: true, protectionFee: 3, depositMax: 2000, lateFeeFactor: 1.5, districts: [], payMethods: { bar: 'bar', paypal: 'per PayPal', andere: 'anders' } };
  // Funktionen, die nur mit Server gehen (Vertrag, Kaution, Verlust, Konto)
  const SRV = () => S.mode === 'server';
  const acct = () => (S.db && S.db.account) || { verified: true };
  const catIcon = (cat, size) => icon(ICON['cat-' + cat] ? 'cat-' + cat : 'cat-sonst', size);
  const icon = (name, size) => `<svg viewBox="0 0 24 24" width="${size || 22}" height="${size || 22}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICON[name]}</svg>`;
  const STAR_PATH = 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z';
  const star = (size) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" fill="currentColor"><path d="${STAR_PATH}"/></svg>`;

  function ratingHTML(r) {
    if (!r.count) return '<span class="stars">Noch nicht bewertet</span>';
    return `<span class="stars">${star(14)}<b>${dec(r.avg)}</b> (${r.count})</span>`;
  }

  // ---------- Fotos ----------
  // Hochgeladene Fotos liegen im Datensatz. Für die Testdaten sucht die App Dateien
  // nach der Regel img/werkzeuge/<id>.jpg und <id>-2.jpg ... -4.jpg (siehe LIESMICH.md dort).
  function photoSrcs(t) {
    if (t.photos && t.photos.length) return t.photos;
    if (/^t\d+$/.test(t.id)) return [`img/werkzeuge/${t.id}.jpg`, ...[2, 3, 4].map((n) => `img/werkzeuge/${t.id}-${n}.jpg`)];
    return [];
  }
  function photoHTML(t, cls) {
    const src = photoSrcs(t)[0];
    return `<div class="ph ${cls || ''}">
      <span class="ph-empty">${catIcon(t.category, 40)}<span>Foto folgt</span></span>
      ${src ? `<img src="${esc(src)}" alt="" loading="lazy" data-ph>` : ''}</div>`;
  }
  // fehlende Bilddateien still entfernen, dann bleibt der Platzhalter sichtbar
  document.addEventListener('error', (e) => {
    const img = e.target;
    if (img.tagName !== 'IMG') return;
    if (img.hasAttribute('data-ph')) img.remove();
    if (img.hasAttribute('data-slide')) { img.closest('.slide').remove(); updateGallery(); }
  }, true);

  function heartBtn(t, extra) {
    if (t.ownerId === S.me().id) return '';
    const on = S.isFav(t.id);
    return `<button class="heart ${extra || ''}" data-fav="${t.id}" aria-pressed="${on}" aria-label="${esc(t.title)} merken">${icon('heart', 20)}</button>`;
  }

  function itemCard(t, dist) {
    const o = S.user(t.ownerId);
    const own = t.ownerId === S.me().id;
    return `<article class="item">
      <a href="#tool-${t.id}" class="item-link">
        ${photoHTML(t)}
        ${t.example ? '<span class="item-badge">Beispiel</span>' : t.paused ? '<span class="item-badge muted">Pausiert</span>' : ''}
        <div class="item-price">${euro(t.pricePerDay)}<span> / Tag</span></div>
        <div class="item-title">${esc(t.title)}</div>
        <div class="item-meta">${own ? '' : approxKm(dist == null ? S.toolDistance(t) : dist) + ' · '}${esc(t.condition)}</div>
      </a>
      ${heartBtn(t)}
    </article>`;
  }

  const LOGO = `<svg viewBox="0 44 200 112" width="40" height="23" role="img" aria-label="Toolloop Logo"><defs><mask id="ham" maskUnits="userSpaceOnUse" x="0" y="0" width="200" height="200"><rect width="200" height="200" fill="#fff"/><g transform="rotate(35 100 100)" stroke="#000" stroke-width="14" stroke-linejoin="round"><rect x="72" y="52" width="56" height="26" rx="5"/><rect x="93" y="72" width="14" height="78" rx="6"/></g></mask></defs><path d="M100 100 C130 50 190 50 190 100 C190 150 130 150 100 100 C70 50 10 50 10 100 C10 150 70 150 100 100 Z" fill="none" stroke="#1F2326" stroke-width="14" stroke-linejoin="round" mask="url(#ham)"/><g transform="rotate(35 100 100)" fill="#1F2326"><rect x="72" y="52" width="56" height="26" rx="5"/><rect x="93" y="72" width="14" height="78" rx="6"/></g></svg>`;

  let toastTimer;
  function toast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 3000);
  }

  function go(hash) { location.hash = hash; }
  const back = (fallback) => () => (history.length > 1 ? history.back() : go(fallback));

  // Merken per Klick auf ein Herz, überall
  $app.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-fav]');
    if (!btn) return;
    e.preventDefault();
    const on = S.toggleFav(btn.dataset.fav);
    document.querySelectorAll(`[data-fav="${btn.dataset.fav}"]`).forEach((b) => b.setAttribute('aria-pressed', on));
    toast(on ? 'Gemerkt' : 'Nicht mehr gemerkt');
    if (!on && currentRoute === 'gemerkt') render();
  });

  // ---------- Suche (Feed) ----------
  const searchState = { query: '', category: '', radius: 5, view: 'raster' };

  function screenSearch() {
    const me = S.me();
    $app.innerHTML = `
      <div class="feed-head">
        <div class="topbar">
          <a class="brand" href="#start">${LOGO}<span class="brand-word">Tool<span>loop</span></span></a>
          <a class="pill-loc" href="#profil">${icon('pin', 18)}${esc(me.district)}</a>
        </div>
        <h1 class="sr-only">Werkzeug in der Nähe mieten</h1>
        <form class="searchfield" role="search" id="sf">
          ${icon('search')}
          <input type="search" id="q" placeholder="Wonach suchst du?" aria-label="Suche nach Werkzeug oder Kategorie" value="${esc(searchState.query)}" autocomplete="off">
        </form>
      </div>
      <div class="screen">
        <div class="chips" role="group" aria-label="Kategorie">
          <button class="chip" data-cat="" aria-pressed="${!searchState.category}">Alle</button>
          ${CATEGORIES.map((c) => `<button class="chip" data-cat="${esc(c)}" aria-pressed="${searchState.category === c}">${esc(c)}</button>`).join('')}
        </div>
        <div class="toolbar">
          <button class="filter-btn" id="radbtn" aria-haspopup="dialog">Umkreis <b id="radv">${searchState.radius} km</b>${icon('down', 16)}</button>
          <span class="count" id="count"></span>
          <div class="viewtoggle" role="group" aria-label="Ansicht">
            <button data-view="raster" aria-pressed="${searchState.view === 'raster'}" aria-label="Raster">${icon('grid', 18)}</button>
            <button data-view="karte" aria-pressed="${searchState.view === 'karte'}" aria-label="Karte">${icon('map', 18)}</button>
          </div>
        </div>
        <div id="map"></div>
        <div id="results" aria-live="polite"></div>
      </div>`;

    const $q = document.getElementById('q');
    let logTimer;

    function update(logIt) {
      const res = S.search(searchState);
      document.getElementById('radv').textContent = searchState.radius + ' km';
      document.getElementById('count').textContent = plural(res.length, 'Treffer', 'Treffer');
      renderMap(document.getElementById('map'), res, searchState.radius);
      const $r = document.getElementById('results');
      if (!res.length) {
        const canWiden = searchState.radius < 15;
        $r.innerHTML = `<div class="empty"><h2>Nichts gefunden</h2><p>${searchState.query ? `Für „${esc(searchState.query)}“ gibt es` : 'Es gibt'} im Umkreis von ${searchState.radius} km gerade kein passendes Werkzeug.</p>
          ${canWiden ? `<button class="btn btn-dark btn-sm" id="widen">Umkreis auf ${Math.min(15, searchState.radius + 5)} km erweitern</button>` : ''}</div>`;
        const w = document.getElementById('widen');
        if (w) w.onclick = () => { searchState.radius = Math.min(15, searchState.radius + 5); update(true); };
      } else {
        $r.innerHTML = `<div class="grid">${res.map(({ tool: t, dist }) => itemCard(t, dist)).join('')}</div>`;
      }
      if (logIt) {
        clearTimeout(logTimer);
        logTimer = setTimeout(() => {
          const p = { query: searchState.query, category: searchState.category, radiusKm: searchState.radius, results: res.length };
          S.log('search', p);
          if (!res.length) S.log('search_no_result', p); // Lücke im Angebot (MVP-Lernziel Angebot)
        }, 600);
      }
    }

    document.getElementById('sf').onsubmit = (e) => { e.preventDefault(); $q.blur(); };
    $q.oninput = () => { searchState.query = $q.value; update(true); };
    document.querySelectorAll('.chip').forEach((b) => {
      b.onclick = () => {
        searchState.category = b.dataset.cat;
        document.querySelectorAll('.chip').forEach((x) => x.setAttribute('aria-pressed', x === b));
        update(true);
      };
    });
    document.querySelectorAll('[data-view]').forEach((b) => {
      b.onclick = () => {
        searchState.view = b.dataset.view;
        document.querySelectorAll('[data-view]').forEach((x) => x.setAttribute('aria-pressed', x === b));
        update(false);
      };
    });
    document.getElementById('radbtn').onclick = () => {
      const dlg = document.getElementById('dlg');
      dlg.innerHTML = `<form method="dialog">
        <div class="sheet-head"><h2>Umkreis</h2><button class="icon-btn" value="close" aria-label="Schließen">${icon('x', 20)}</button></div>
        <p class="hint">Gezählt ab ${esc(S.me().district)}${S.me().locSource === 'gps' ? ' (dein ungefährer Standort)' : ''}. Angezeigt wird nur die ungefähre Entfernung.</p>
        ${SRV() ? `<button type="button" class="btn btn-ghost btn-sm" id="locbtn">${icon('locate', 18)}Meinen Standort verwenden</button>` : ''}
        <div class="radius"><input type="range" id="rad" min="1" max="15" step="1" value="${searchState.radius}" aria-label="Umkreis in Kilometern"><output for="rad" id="rado">${searchState.radius} km</output></div>
        <button class="btn btn-primary btn-block" value="ok" id="radok">${plural(S.search(searchState).length, 'Treffer', 'Treffer')} anzeigen</button>
      </form>`;
      const $loc = document.getElementById('locbtn');
      if ($loc) $loc.onclick = async () => { dlg.close(); if (await useMyLocation()) screenSearch(); };
      const $rad = document.getElementById('rad');
      $rad.oninput = () => {
        searchState.radius = +$rad.value;
        document.getElementById('rado').textContent = searchState.radius + ' km';
        document.getElementById('radok').textContent = plural(S.search(searchState).length, 'Treffer', 'Treffer') + ' anzeigen';
        update(true);
      };
      dlg.showModal();
    };
    update(false);
  }

  // ---------- Stadtplan (K5): Kartenbilder von OpenStreetMap, eigene Pins, ohne fremde Bibliothek ----------
  // Lage in km relativ zu Stuttgart-Mitte (wie im Server, L1). Andere sieht man nur im 0,5-km-Raster.
  const GEO = { lat: 48.7784, lon: 9.18 };
  const KM_LON = 111.32 * Math.cos(GEO.lat * Math.PI / 180), KM_LAT = 110.574;
  const toLatLon = (x, y) => ({ lat: GEO.lat + y / KM_LAT, lon: GEO.lon + x / KM_LON });
  const TILE = 256;
  function worldPx(lat, lon, z) {
    const s = TILE * 2 ** z, r = lat * Math.PI / 180;
    return { x: (lon + 180) / 360 * s, y: (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * s };
  }
  const mapView = { key: null, z: 13, cx: 0, cy: 0, open: null };

  function renderMap($host, res, radius) {
    if (searchState.view !== 'karte') { $host.innerHTML = ''; return; }
    const me = S.me();
    const meLL = toLatLon(me.x, me.y);
    const key = `${me.id}|${me.x}|${me.y}|${radius}`;
    if (!$host.querySelector('.osm')) {
      $host.innerHTML = `<div class="map"><div class="osm" tabindex="0" aria-label="Stadtplan mit Werkzeugen im Umkreis von ${radius} km. Ziehen zum Verschieben.">
        <div class="osm-layer"></div>
        <div class="osm-ctrl"><button type="button" data-z="1" aria-label="Hineinzoomen">+</button><button type="button" data-z="-1" aria-label="Herauszoomen">−</button><button type="button" data-z="0" aria-label="Zurück zu mir">${icon('locate', 18)}</button></div>
        <div class="osm-card" hidden></div>
        <a class="osm-attr" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap-Mitwirkende</a>
      </div><span class="map-note">${icon('pin', 14)} Ungefähre Lage, keine Adressen. Tippe auf einen Preis.</span></div>`;
      bindMap($host.querySelector('.osm'));
    }
    const $osm = $host.querySelector('.osm');
    if (mapView.key !== key) {
      const H = $osm.clientHeight || 340, W = $osm.clientWidth || 360;
      const mpp = (radius * 2000) / (Math.min(W, H) * 0.9);
      mapView.z = Math.max(10, Math.min(17, Math.round(Math.log2(156543.03 * Math.cos(meLL.lat * Math.PI / 180) / mpp))));
      const c = worldPx(meLL.lat, meLL.lon, mapView.z);
      mapView.cx = c.x; mapView.cy = c.y; mapView.key = key; mapView.open = null;
    }
    $osm._res = res; $osm._radius = radius;
    drawMap($osm);
  }

  function drawMap($osm) {
    const res = $osm._res || [], radius = $osm._radius || 5, me = S.me(), z = mapView.z;
    const W = $osm.clientWidth || 360, H = $osm.clientHeight || 340;
    const left = mapView.cx - W / 2, top = mapView.cy - H / 2;
    const n = 2 ** z;
    let tiles = '';
    for (let ty = Math.floor(top / TILE); ty <= Math.floor((top + H) / TILE); ty++) {
      if (ty < 0 || ty >= n) continue;
      for (let tx = Math.floor(left / TILE); tx <= Math.floor((left + W) / TILE); tx++) {
        const wx = ((tx % n) + n) % n;
        tiles += `<img class="osm-tile" alt="" draggable="false" loading="lazy" src="https://tile.openstreetmap.org/${z}/${wx}/${ty}.png" style="left:${(tx * TILE - left).toFixed(1)}px;top:${(ty * TILE - top).toFixed(1)}px">`;
      }
    }
    const meLL = toLatLon(me.x, me.y), mp = worldPx(meLL.lat, meLL.lon, z);
    const mx = mp.x - left, my = mp.y - top;
    const pxPerKm = (TILE * n) / (40075.016686 * Math.cos(meLL.lat * Math.PI / 180));
    const rPx = radius * pxPerKm;
    // ein Pin je Anbieter*in, leicht versetzt, damit Nachbarn im selben Raster nicht übereinanderliegen
    const byOwner = new Map();
    res.forEach(({ tool: t }) => { if (!byOwner.has(t.ownerId)) byOwner.set(t.ownerId, []); byOwner.get(t.ownerId).push(t); });
    const pinData = [...byOwner.entries()].map(([ownerId, ts]) => {
      const o = S.user(ownerId);
      const h = [...ownerId].reduce((acc, c) => (acc * 31 + c.charCodeAt(0)) % 9973, 7);
      const ll = toLatLon(o.x + ((h % 17) / 17 - 0.5) * 0.3, o.y + ((h % 11) / 11 - 0.5) * 0.3);
      const p = worldPx(ll.lat, ll.lon, z);
      const min = Math.min(...ts.map((t) => t.pricePerDay));
      const label = ts.length > 1 ? `${ts.length} · ab ${euro(min)}` : euro(min);
      return { ownerId, ts, label, x: p.x - left, y: p.y - top, w: 26 + label.length * 7.4, ex: ts.every((t) => t.example) };
    }).sort((a, b) => a.y - b.y);
    // Beschriftungen entzerren: überlappende Pins nach oben oder unten schieben (Lage ist ohnehin ungefähr)
    const placed = [];
    pinData.forEach((d) => {
      const hits = (y) => placed.some((q) => Math.abs(q.x - d.x) < (q.w + d.w) / 2 + 4 && Math.abs(q.y - y) < 36);
      let y = d.y;
      for (let i = 1; i < 12 && hits(y); i++) y = d.y + (i % 2 ? 1 : -1) * 38 * Math.ceil(i / 2);
      d.y = y; placed.push(d);
    });
    const pins = pinData.map((d) => `<button type="button" class="osm-pin${d.ex ? ' ex' : ''}${mapView.open === d.ownerId ? ' on' : ''}" data-owner="${esc(d.ownerId)}" style="left:${d.x.toFixed(1)}px;top:${d.y.toFixed(1)}px" aria-label="${esc(d.ts.map((t) => t.title).join(', '))}, ${d.label}">${d.label}</button>`).join('');
    $osm.querySelector('.osm-layer').innerHTML = `${tiles}
      <svg class="osm-ring" width="${W}" height="${H}" aria-hidden="true"><circle cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" r="${rPx.toFixed(1)}"/></svg>
      <span class="osm-me" style="left:${mx.toFixed(1)}px;top:${my.toFixed(1)}px" title="Du (ungefähr)"></span>${pins}`;
    $osm.querySelector('.osm-layer').style.transform = '';
    $osm.scrollTop = 0; $osm.scrollLeft = 0; // Fokus darf den Ausschnitt nicht verschieben
    const $card = $osm.querySelector('.osm-card');
    const ts = mapView.open && byOwner.get(mapView.open);
    if (ts) {
      const o = S.user(mapView.open);
      $card.innerHTML = `<div class="osm-card-head"><div><b>${esc(o.name)}</b><span class="meta">${approxKm(S.toolDistance(ts[0]))} · ${esc(o.district)}</span></div><button type="button" class="icon-btn" data-close aria-label="Schließen">${icon('x', 18)}</button></div>
        ${ts.map((t) => `<a class="osm-row" href="#tool-${t.id}">${catIcon(t.category, 20)}<span>${esc(t.title)}${t.example ? ' <small>Beispiel</small>' : ''}</span><b>${euro(t.pricePerDay)}</b></a>`).join('')}`;
      $card.hidden = false;
    } else { $card.hidden = true; $card.innerHTML = ''; }
  }

  function bindMap($osm) {
    let drag = null;
    $osm.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button, a, .osm-card')) return;
      drag = { x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
      $osm.setPointerCapture(e.pointerId);
      $osm.classList.add('dragging');
    });
    $osm.addEventListener('pointermove', (e) => {
      if (!drag) return;
      drag.dx = e.clientX - drag.x; drag.dy = e.clientY - drag.y;
      $osm.querySelector('.osm-layer').style.transform = `translate(${drag.dx}px, ${drag.dy}px)`;
    });
    const end = () => {
      if (!drag) return;
      const moved = Math.abs(drag.dx) + Math.abs(drag.dy) > 3;
      if (moved) { mapView.cx -= drag.dx; mapView.cy -= drag.dy; }
      drag = null; $osm.classList.remove('dragging');
      drawMap($osm);
    };
    $osm.addEventListener('pointerup', end);
    $osm.addEventListener('pointercancel', end);
    const zoomBy = (d) => {
      const nz = Math.max(10, Math.min(17, mapView.z + d));
      if (nz === mapView.z) return;
      const f = 2 ** (nz - mapView.z);
      mapView.cx *= f; mapView.cy *= f; mapView.z = nz;
      drawMap($osm);
    };
    $osm.addEventListener('wheel', (e) => { e.preventDefault(); zoomBy(e.deltaY < 0 ? 1 : -1); }, { passive: false });
    $osm.addEventListener('keydown', (e) => {
      const step = 60, k = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (k) { e.preventDefault(); mapView.cx += k[0]; mapView.cy += k[1]; drawMap($osm); }
      else if (e.key === '+' || e.key === '=') zoomBy(1);
      else if (e.key === '-') zoomBy(-1);
    });
    $osm.addEventListener('click', (e) => {
      const zb = e.target.closest('[data-z]');
      if (zb) {
        const d = +zb.dataset.z;
        if (d) zoomBy(d); else { mapView.key = null; renderMap($osm.closest('#map'), $osm._res, $osm._radius); }
        return;
      }
      if (e.target.closest('[data-close]')) { mapView.open = null; drawMap($osm); return; }
      const pin = e.target.closest('.osm-pin');
      if (pin) { mapView.open = mapView.open === pin.dataset.owner ? null : pin.dataset.owner; drawMap($osm); }
    });
  }

  // ---------- Inserat (Detail) ----------
  function updateGallery() {
    const gal = document.getElementById('gal');
    if (!gal) return;
    const slides = gal.querySelectorAll('.slide.ok');
    gal.closest('.gallery-wrap').classList.toggle('is-empty', slides.length === 0);
    const i = Math.round(gal.scrollLeft / Math.max(gal.clientWidth, 1));
    const c = document.getElementById('galcount');
    if (c) c.textContent = slides.length > 1 ? `${Math.min(i + 1, slides.length)} / ${slides.length}` : '';
  }

  function screenTool(id) {
    const t = S.tool(id);
    if (!t) return notFound();
    const o = S.user(t.ownerId);
    const own = t.ownerId === S.me().id;
    const rTool = S.ratingForTool(t.id);
    const rOwner = S.ratingFor(o.id);
    const more = S.db.tools.filter((x) => x.ownerId === o.id && x.id !== t.id && !x.deletedAt && (own || !x.paused));
    const favs = S.favCount(t.id);
    S.log('tool_viewed', { toolId: t.id });

    $app.innerHTML = `<div class="detail"><div class="ad-main">
      <div class="gallery-wrap is-empty">
        <div class="gallery" id="gal" tabindex="0" aria-label="Fotos von ${esc(t.title)}, mit Pfeiltasten wechseln">
          ${photoSrcs(t).map((src, i) => `<div class="slide"><img src="${esc(src)}" alt="${esc(t.title)}, Foto ${i + 1}" data-slide></div>`).join('')}
        </div>
        <div class="gallery-empty">${catIcon(t.category, 30)}<span>${own ? 'Füge ein Foto hinzu, damit Mieter den Zustand sehen.' : 'Noch kein Foto hochgeladen'}</span></div>
        <button class="icon-btn over over-left" id="back" aria-label="Zurück">${icon('back')}</button>
        ${heartBtn(t, 'over over-right')}
        <span class="galcount" id="galcount" aria-live="polite"></span>
      </div>
      <div class="ad-body">
        ${t.description ? `<section class="ad-section ad-desc"><h2>Beschreibung</h2><p>${esc(t.description)}</p></section>` : ''}
        ${more.length ? `<section class="ad-section ad-more"><h2>Mehr von ${esc(firstName(o.name))}</h2>
          <div class="hscroll">${more.map((x) => itemCard(x)).join('')}</div></section>` : ''}
        <section class="ad-section ad-reviews"><h2>Bewertungen zu diesem Werkzeug</h2>
          ${rTool.count ? rTool.list.slice().reverse().map(reviewHTML).join('') : '<p class="hint">Noch niemand hat dieses Werkzeug bewertet.</p>'}</section>
      </div></div>
      <aside class="ad-side">
        <div class="ad-head">
          <div class="price-lg">${euro(t.pricePerDay)}<span> / Tag</span></div>
          <h1>${esc(t.title)}</h1>
          <p class="meta">${own ? 'Dein Inserat' : approxKm(S.toolDistance(t)) + ' · ' + esc(o.district)} · eingestellt am ${fmtDate(t.createdAt, { day: 'numeric', month: 'long' })}${favs ? ` · ${favs}× gemerkt` : ''}</p>
        </div>
        <dl class="specs">
          <div><dt>Zustand</dt><dd>${esc(t.condition)}</dd></div>
          <div><dt>Kategorie</dt><dd>${esc(t.category)}</dd></div>
          <div><dt>Bewertung</dt><dd>${ratingHTML(rTool)}</dd></div>
          <div><dt>${own ? '<label for="buf">Puffer zwischen Mieten</label>' : 'Puffer zwischen Mieten'}</dt><dd>${own
            ? `<select id="buf" class="inline-select">${[0, 1, 2, 3].map((n) => `<option value="${n}" ${n === S.bufferOf(t) ? 'selected' : ''}>${bufferText(n)}</option>`).join('')}</select>`
            : bufferText(S.bufferOf(t))}</dd></div>
          <div><dt>${own && SRV() ? '<label for="tdep">Kaution</label>' : 'Kaution'}</dt><dd>${own && SRV()
            ? `<span class="inline-num"><input type="number" id="tdep" min="0" max="${CFG.depositMax}" step="1" inputmode="numeric" value="${t.deposit || 0}"> €</span>`
            : t.deposit ? `${euro(t.deposit)}, bei der Übergabe an ${own ? 'dich' : esc(firstName(o.name))}` : 'keine'}</dd></div>
        </dl>
        ${t.locked ? `<p class="locked-note"><b>Gesperrt nach einer Meldung (Schaden oder Verlust).</b> ${own ? 'Gib es wieder frei, sobald es repariert oder zurück ist.' : 'Gerade nicht mietbar.'}</p>` : ''}
        ${t.deletedAt ? '<p class="locked-note"><b>Dieses Inserat wurde gelöscht.</b> Buchungen und Bewertungen dazu bleiben erhalten.</p>'
          : t.example ? '<p class="example-note"><b>Beispiel-Inserat des Toolloop-Teams.</b> So sieht ein Angebot aus. Mieten kannst du es nicht. Stell gern dein eigenes Werkzeug ein.</p>'
          : t.paused ? `<p class="locked-note"><b>Gerade nicht verfügbar.</b> ${own ? 'Das Inserat ist pausiert und erscheint nicht in der Suche.' : 'Schau später wieder vorbei oder merk es dir.'}</p>` : ''}
        ${own && !t.deletedAt && SRV() ? `<section class="avail-box"><h2>Verfügbarkeit</h2>
          <label class="switch-row"><input type="checkbox" id="pause" ${t.paused ? 'checked' : ''}><span>Pausieren<small>Erscheint nicht in der Suche, laufende Buchungen bleiben.</small></span></label>
          <a class="list-link" href="#sperren-${t.id}">${icon('cal', 20)}<span>Tage sperren</span><span class="meta">${(t.blockedDates || []).filter((d) => d >= iso(new Date())).length || 'keine'}</span>${icon('next', 18)}</a>
          <button class="btn btn-ghost btn-sm danger" id="del">Inserat löschen</button>
        </section>` : ''}
        <div class="actionbar">
          ${t.deletedAt ? '' : own ? (t.locked ? '<button class="btn btn-primary btn-block" id="unlock">Wieder freigeben</button>' : '<a class="btn btn-ghost btn-block" href="#buchungen-vermieten">Anfragen ansehen</a>')
            : t.example ? '<button class="btn btn-primary btn-block" disabled>Beispiel, nicht mietbar</button>'
            : `<a class="btn btn-ghost" href="#chat-${t.id}-${o.id}">${icon('chat', 20)}Nachricht</a>${t.locked ? '<button class="btn btn-primary" style="flex:1" disabled>Gesperrt</button>' : t.paused ? '<button class="btn btn-primary" style="flex:1" disabled>Gerade nicht verfügbar</button>' : `<a class="btn btn-primary" style="flex:1" href="#buchen-${t.id}">Mieten anfragen</a>`}`}
        </div>
        <a class="seller" href="#profil-${o.id}">
          <div class="avatar">${initials(o.name)}</div>
          <div class="seller-body"><b>${esc(o.name)}</b>
            <span class="meta">${rOwner.count ? `${star(13)} ${dec(rOwner.avg)} (${rOwner.count}) · ` : ''}dabei seit ${fmtDate(o.memberSince, { month: 'short', year: 'numeric' })}</span></div>
          ${icon('next', 20)}
        </a>
      </aside></div>`;

    document.getElementById('back').onclick = back('#suche');
    const $unlock = document.getElementById('unlock');
    if ($unlock) $unlock.onclick = () => { S.unlockTool(t.id); toast('Werkzeug ist wieder mietbar'); render(); };
    const $tdep = document.getElementById('tdep');
    if ($tdep) $tdep.onchange = async () => {
      const v = Math.round(+$tdep.value || 0);
      const err = await S.act('setDeposit', { toolId: t.id, deposit: v });
      toast(err || (v ? `Kaution: ${euro(v)} (gilt für neue Anfragen)` : 'Keine Kaution'));
    };
    const $pause = document.getElementById('pause');
    if ($pause) $pause.onchange = async () => {
      const err = await S.act('setPaused', { toolId: t.id, paused: $pause.checked });
      toast(err || ($pause.checked ? 'Pausiert: erscheint nicht mehr in der Suche' : 'Wieder verfügbar'));
      render();
    };
    const $del = document.getElementById('del');
    if ($del) $del.onclick = () => {
      const dlg = document.getElementById('dlg');
      dlg.innerHTML = `<form method="dialog">
        <div class="sheet-head"><h2>Inserat löschen?</h2><button class="icon-btn" value="close" aria-label="Schließen">${icon('x', 20)}</button></div>
        <p>„${esc(t.title)}“ verschwindet aus der Suche und aus deinem Profil. Abgeschlossene Buchungen, Verträge und Bewertungen bleiben erhalten. Das lässt sich nicht rückgängig machen.</p>
        <p class="hint">Nur kurz nicht verfügbar? Dann lieber pausieren.</p>
        <div class="booking-actions"><button class="btn btn-ghost" value="close">Abbrechen</button><button class="btn btn-primary danger" value="ok" id="delok">Löschen</button></div>
      </form>`;
      dlg.showModal();
      document.getElementById('delok').onclick = async (e) => {
        e.preventDefault(); dlg.close();
        const err = await S.act('deleteTool', { toolId: t.id });
        if (err) { toast(err); render(); return; }
        toast('Inserat gelöscht'); go('#profil');
      };
    };
    const $buf = document.getElementById('buf');
    if ($buf) $buf.onchange = () => { S.setBuffer(t.id, +$buf.value); toast('Puffer: ' + bufferText(+$buf.value)); };
    const gal = document.getElementById('gal');
    gal.querySelectorAll('img').forEach((img) => {
      const ok = () => { img.closest('.slide').classList.add('ok'); updateGallery(); };
      if (img.complete && img.naturalWidth) ok(); else img.addEventListener('load', ok);
    });
    gal.addEventListener('scroll', () => requestAnimationFrame(updateGallery), { passive: true });
    gal.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      gal.scrollBy({ left: (e.key === 'ArrowRight' ? 1 : -1) * gal.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });
  }

  function reviewHTML(r) {
    const from = S.user(r.fromId);
    return `<div class="review">
      <div class="review-head"><span><b>${esc(from.name)}</b> · ${r.role === 'mieter' ? 'als Mieter*in' : 'als Vermieter*in'}</span><span>${fmtDate(r.createdAt)}</span></div>
      <div role="img" aria-label="${r.stars} von 5 Sternen" class="review-stars">${Array.from({ length: 5 }, (_, i) => `<span class="${i < r.stars ? 'on' : ''}">${star(14)}</span>`).join('')}</div>
      ${r.text ? `<p>${esc(r.text)}</p>` : ''}
    </div>`;
  }

  function miniTool(t, extra) {
    return `<div class="mini-tool">${photoHTML(t, 'ph-sm')}<div class="mini-body"><b>${esc(t.title)}</b><span class="meta">${extra}</span></div></div>`;
  }

  // ---------- Standort (L1): ungefähr aus dem Browser, gespeichert nur im 0,5-km-Raster ----------
  function useMyLocation() {
    return new Promise((resolve) => {
      if (!navigator.geolocation) { toast('Dein Browser kann den Standort nicht ermitteln.'); return resolve(false); }
      toast('Standort wird ermittelt …');
      navigator.geolocation.getCurrentPosition(async (pos) => {
        const r3 = (v) => Math.round(v * 1000) / 1000; // ca. 100 m, der Server rundet weiter auf 0,5 km
        const err = await S.act('setLocation', { lat: r3(pos.coords.latitude), lon: r3(pos.coords.longitude) });
        if (err) { toast(err); return resolve(false); }
        const me = S.me();
        toast(Math.hypot(me.x, me.y) > 30 ? 'Gespeichert. Toolloop startet in Stuttgart, in deiner Nähe gibt es noch wenig.' : `Standort gespeichert: ${me.district} (ungefähr)`);
        resolve(true);
      }, (e) => {
        toast(e.code === 1 ? 'Standort nicht freigegeben. Du kannst weiter deinen Stadtteil nutzen.' : 'Standort ließ sich nicht ermitteln.');
        resolve(false);
      }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 });
    });
  }

  // ---------- Tage sperren (B5): Vermieter wählt Tage, an denen das Werkzeug nicht verfügbar ist ----------
  function screenBlockDays(id) {
    const t = S.tool(id);
    if (!t || t.ownerId !== S.me().id || t.deletedAt) return go('#tool-' + id);
    const todayISO = iso(new Date());
    const now = new Date();
    let month = new Date(now.getFullYear(), now.getMonth(), 1);
    const chosen = new Set((t.blockedDates || []).filter((d) => d >= todayISO));
    const busy = S.blockedDays(t.id);
    $app.innerHTML = `
      <div class="screen has-actionbar">
        <div class="backbar"><a class="icon-btn" href="#tool-${t.id}" aria-label="Zurück">${icon('back')}</a><h1>Tage sperren</h1></div>
        ${miniTool(t, 'Tippe Tage an, an denen du es nicht verleihen kannst.')}
        <div class="cal" id="cal"></div>
        <div class="legend"><span><i class="lg-blocked">12</i> gesperrt</span><span><s>12</s> vermietet</span></div>
        <p class="hint">Mieter sehen gesperrte Tage als „nicht verfügbar“. Ganz pausieren kannst du das Inserat auf seiner Seite.</p>
      </div>
      <div class="actionbar">
        <div class="sum" id="barsum"></div>
        <button class="btn btn-primary" id="save">Speichern</button>
      </div>`;
    const sum = () => { document.getElementById('barsum').innerHTML = `<b>${chosen.size}</b><small>${chosen.size === 1 ? 'Tag gesperrt' : 'Tage gesperrt'}</small>`; };
    function renderCal() {
      const y = month.getFullYear(), m = month.getMonth();
      const first = (new Date(y, m, 1).getDay() + 6) % 7;
      const daysIn = new Date(y, m + 1, 0).getDate();
      const isCurrent = y === now.getFullYear() && m === now.getMonth();
      let cells = '';
      for (let i = 0; i < first; i++) cells += '<span></span>';
      for (let d = 1; d <= daysIn; d++) {
        const key = iso(new Date(y, m, d));
        const past = key < todayISO, rented = busy.get(key) === 'belegt', on = chosen.has(key);
        const cls = ['day', rented && 'booked', on && 'blocked-own'].filter(Boolean).join(' ');
        const label = new Date(y, m, d).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }) + (rented ? ', vermietet' : on ? ', gesperrt' : '');
        cells += `<button class="${cls}" data-d="${key}" ${past || rented ? 'disabled' : ''} aria-label="${label}" aria-pressed="${on}">${d}</button>`;
      }
      document.getElementById('cal').innerHTML = `
        <div class="cal-head">
          <button class="icon-btn" id="prev" aria-label="Vorheriger Monat" ${isCurrent ? 'disabled' : ''}>${icon('back', 20)}</button>
          <h2>${month.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })}</h2>
          <button class="icon-btn" id="nxt" aria-label="Nächster Monat">${icon('next', 20)}</button>
        </div>
        <div class="cal-grid">${['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((d) => `<span class="cal-dow">${d}</span>`).join('')}${cells}</div>`;
      document.getElementById('prev').onclick = () => { if (!isCurrent) { month = new Date(y, m - 1, 1); renderCal(); } };
      document.getElementById('nxt').onclick = () => { month = new Date(y, m + 1, 1); renderCal(); };
      document.querySelectorAll('.day:not([disabled])').forEach((b) => { b.onclick = () => { const k = b.dataset.d; if (chosen.has(k)) chosen.delete(k); else chosen.add(k); renderCal(); sum(); }; });
    }
    renderCal(); sum();
    document.getElementById('save').onclick = async () => {
      const err = await S.act('setBlockedDates', { toolId: t.id, dates: [...chosen] });
      if (err) { toast(err); return; }
      toast(chosen.size ? `${plural(chosen.size, 'Tag', 'Tage')} gesperrt` : 'Keine Tage gesperrt');
      go('#tool-' + t.id);
    };
  }

  // ---------- Buchungsanfrage mit Kalender ----------
  function screenBook(id) {
    const t = S.tool(id);
    if (!t) return notFound();
    if (t.ownerId === S.me().id || t.locked || t.paused || t.example || t.deletedAt) return go('#tool-' + id);
    const o = S.user(t.ownerId);
    const blocked = S.blockedDays(t.id);
    const todayISO = iso(new Date());
    const now = new Date();
    let month = new Date(now.getFullYear(), now.getMonth(), 1);
    let start = null, end = null;

    $app.innerHTML = `
      <div class="screen has-actionbar">
        <div class="backbar"><a class="icon-btn" href="#tool-${t.id}" aria-label="Zurück">${icon('back')}</a><h1>Mieten anfragen</h1></div>
        ${verifyBanner()}
        ${miniTool(t, `${esc(o.name)} · ${euro(t.pricePerDay)} / Tag`)}
        <div class="cal" id="cal"></div>
        <div class="legend"><span><s>12</s> belegt oder nicht verfügbar</span><span><i class="lg-buffer">12</i> Puffertag (${bufferText(S.bufferOf(t))})</span><span>Erst Start-, dann Endtag antippen</span></div>
        <div class="summary" id="sum"></div>
        <fieldset class="field protect"><legend>${icon('shield', 18)} Schutz bei Schäden</legend>
          <div class="seg"><input type="radio" name="prot" id="prot-ohne" value="ohne"><label for="prot-ohne">Ohne Schutz</label>
            <input type="radio" name="prot" id="prot-mit" value="mit"><label for="prot-mit">Mit Schutz + ${euro(CFG.protectionFee)}</label></div>
          <p class="hint">Der Schutz soll Schäden am Werkzeug während der Miete abdecken. <b>In der Testphase gibt es ihn noch nicht, und es wird nichts berechnet.</b> Mit deiner Wahl hilfst du uns zu entscheiden, ob wir ihn anbieten. Bis dahin klärt ihr Schäden direkt miteinander.</p>
        </fieldset>
        <div class="field"><label for="msg">Nachricht an ${esc(o.name)} <span class="hint">(optional)</span></label>
          <textarea id="msg" maxlength="300" placeholder="Wofür brauchst du es? Wann passt dir die Abholung?"></textarea></div>
      </div>
      <div class="actionbar">
        <div class="sum" id="barsum"><b>–</b><small>Zeitraum wählen</small></div>
        <button class="btn btn-primary" id="send" disabled>Anfrage senden</button>
      </div>`;

    const rangeFree = (a, b) => {
      const d = new Date(a + 'T00:00'), e = new Date(b + 'T00:00');
      while (d <= e) { if (blocked.has(iso(d))) return false; d.setDate(d.getDate() + 1); }
      return true;
    };

    function renderCal() {
      const y = month.getFullYear(), m = month.getMonth();
      const first = (new Date(y, m, 1).getDay() + 6) % 7; // Montag = 0
      const daysIn = new Date(y, m + 1, 0).getDate();
      const isCurrent = y === now.getFullYear() && m === now.getMonth();
      let cells = '';
      for (let i = 0; i < first; i++) cells += '<span></span>';
      for (let d = 1; d <= daysIn; d++) {
        const key = iso(new Date(y, m, d));
        const past = key < todayISO, isBlocked = blocked.has(key), isBuffer = blocked.get(key) === 'puffer';
        const inRange = start && end && key >= start && key <= end;
        const isEdge = key === start || key === end;
        const cls = ['day', isBlocked && (isBuffer ? 'buffer' : 'booked'), inRange && 'in-range', isEdge && 'edge'].filter(Boolean).join(' ');
        const label = new Date(y, m, d).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }) + (isBlocked ? (isBuffer ? ', Puffertag' : blocked.get(key) === 'gesperrt' ? ', nicht verfügbar' : ', belegt') : '');
        cells += `<button class="${cls}" data-d="${key}" ${past || isBlocked ? 'disabled' : ''} aria-label="${label}" aria-pressed="${!!inRange || isEdge}">${d}</button>`;
      }
      document.getElementById('cal').innerHTML = `
        <div class="cal-head">
          <button class="icon-btn" id="prev" aria-label="Vorheriger Monat" ${isCurrent ? 'disabled' : ''}>${icon('back', 20)}</button>
          <h2>${month.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })}</h2>
          <button class="icon-btn" id="nxt" aria-label="Nächster Monat">${icon('next', 20)}</button>
        </div>
        <div class="cal-grid">${['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((d) => `<span class="cal-dow">${d}</span>`).join('')}${cells}</div>`;
      document.getElementById('prev').onclick = () => { if (!isCurrent) { month = new Date(y, m - 1, 1); renderCal(); } };
      document.getElementById('nxt').onclick = () => { month = new Date(y, m + 1, 1); renderCal(); };
      document.querySelectorAll('.day:not([disabled])').forEach((b) => { b.onclick = () => pick(b.dataset.d); });
    }

    function pick(d) {
      if (!start || (start && end)) { start = d; end = null; }
      else if (d < start) { start = d; }
      else if (!rangeFree(start, d)) { toast('Dazwischen ist das Werkzeug schon vergeben.'); start = d; end = null; }
      else { end = d; }
      renderCal();
      renderSum();
    }

    function renderSum() {
      const $s = document.getElementById('sum');
      const $b = document.getElementById('barsum');
      const $send = document.getElementById('send');
      if (!start) {
        $s.innerHTML = '<p class="hint">Wähle den ersten Miettag im Kalender.</p>';
        $b.innerHTML = '<b>–</b><small>Zeitraum wählen</small>';
        $send.disabled = true; return;
      }
      const last = end || start;
      const days = Math.round((new Date(last + 'T00:00') - new Date(start + 'T00:00')) / 864e5) + 1;
      const total = days * t.pricePerDay;
      $s.innerHTML = `
        <div class="summary-line"><span>${fmtDate(start, { weekday: 'short', day: 'numeric', month: 'short' })} – ${fmtDate(last, { weekday: 'short', day: 'numeric', month: 'short' })}</span><span>${plural(days, 'Tag', 'Tage')}</span></div>
        <div class="summary-line"><span>${days} × ${euro(t.pricePerDay)}</span><span>${euro(total)}</span></div>
        ${prot() === 'mit' ? `<div class="summary-line"><span>Schutz (Testphase: nicht berechnet)</span><span><s>${euro(CFG.protectionFee)}</s> 0 €</span></div>` : ''}
        <div class="summary-line summary-total"><span>Bei der Übergabe zu zahlen</span><span>${euro(total)}</span></div>
        ${t.deposit ? `<div class="summary-line"><span>Dazu Kaution, kommt nach der Rückgabe zurück</span><span>${euro(t.deposit)}</span></div>` : ''}
        <p class="hint">${icon('cash', 16)} Du zahlst erst bei der Übergabe direkt an ${esc(o.name)}, bar oder per PayPal${t.deposit ? ', und gibst die Kaution' : ''}. Toolloop nimmt in der Testphase keine Gebühr und hält kein Geld.</p>
        ${SRV() ? `<p class="hint">${icon('doc', 16)} Sagt ${esc(firstName(o.name))} zu, entsteht ein Mietvertrag zwischen euch. Du stimmst ihm bei der Übergabe zu.</p>` : ''}`;
      $b.innerHTML = `<b>${euro(total)}</b><small>${prot() ? plural(days, 'Tag', 'Tage') : 'Schutz wählen'}</small>`;
      $send.disabled = !prot();
    }

    const prot = () => (document.querySelector('input[name=prot]:checked') || {}).value || null;
    document.querySelectorAll('input[name=prot]').forEach((r) => { r.onchange = renderSum; });
    document.getElementById('send').onclick = () => {
      if (!start || !prot()) return;
      if (S.isReal() && !acct().verified) { toast('Bitte bestätige zuerst deine E-Mail-Adresse.'); window.scrollTo(0, 0); return; }
      S.requestBooking(t.id, start, end || start, document.getElementById('msg').value.trim(), prot());
      toast('Anfrage an ' + o.name + ' gesendet');
      go('#buchungen-mieten');
    };
    renderCal();
    renderSum();
  }

  // Fotos verkleinern, damit sie in den lokalen Speicher passen
  function resizeImage(file, max, done) {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      done(c.toDataURL('image/jpeg', 0.72));
    };
    img.onerror = () => { URL.revokeObjectURL(img.src); done(null); };
    img.src = URL.createObjectURL(file);
  }
  const bufferText = (n) => (n === 0 ? 'kein Puffer' : plural(n, 'Tag', 'Tage'));

  // ---------- Foto-Auswahl (F1) ----------
  // Handy und Tablet: „Foto aufnehmen“ (Kamera) und „Aus Galerie“. Rechner: Fotos hineinziehen oder klicken.
  // Ziehen und Ablegen geht überall, wo es das Gerät kann. Fotos werden vor dem Hochladen verkleinert.
  const isTouch = () => window.matchMedia('(pointer: coarse)').matches;
  function photoPicker(el, opts) {
    const { photos, max = 4, size = 900, alt = 'Foto', badge = false, onChange } = opts;
    const zone = el.closest('fieldset') || el;
    function add(files) {
      const all = [...(files || [])];
      const imgs = all.filter((f) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name));
      if (!imgs.length) { if (all.length) toast('Das ist kein Foto. Bitte JPG, PNG oder ein Handyfoto wählen.'); return; }
      const room = max - photos.length;
      if (imgs.length > room) toast(room ? `Höchstens ${max} Fotos: Die ersten ${room} sind übernommen.` : `Es sind schon ${max} Fotos da.`);
      imgs.slice(0, room).forEach((f) => resizeImage(f, size, (data) => {
        if (!data) { toast('Dieses Foto ließ sich nicht öffnen. Bitte ein anderes wählen.'); return; }
        if (photos.length < max) photos.push(data);
        paint(); if (onChange) onChange();
      }));
    }
    function paint() {
      const free = photos.length < max, touch = isTouch();
      const file = (extra) => `<input type="file" accept="image/*" ${extra} class="sr-only" data-pick>`;
      el.innerHTML = photos.map((src, i) => `<div class="pg-item"><img src="${src}" alt="${alt} ${i + 1}"><button type="button" class="pg-del" data-pdel="${i}" aria-label="${alt} ${i + 1} entfernen">${icon('x', 16)}</button>${badge && i === 0 ? '<span class="pg-badge">Titelbild</span>' : ''}</div>`).join('')
        + (!free ? '' : touch
          ? `<label class="pg-add">${icon('camera', 24)}<span>Foto aufnehmen</span>${file('capture="environment"')}</label>
             <label class="pg-add">${icon('image', 24)}<span>Aus Galerie</span>${file('multiple')}</label>`
          : `<label class="pg-add pg-drop">${icon('upload', 24)}<span>${photos.length ? 'Weitere Fotos' : 'Fotos hierher ziehen'}</span><small>oder klicken zum Auswählen</small>${file('multiple')}</label>`);
      el.querySelectorAll('[data-pdel]').forEach((b) => { b.onclick = () => { photos.splice(+b.dataset.pdel, 1); paint(); if (onChange) onChange(); }; });
      el.querySelectorAll('[data-pick]').forEach((inp) => { inp.onchange = (e) => { add(e.target.files); e.target.value = ''; }; });
      if (opts.hint !== false) {
        let h = zone.querySelector('.pg-hint');
        if (!h) { h = document.createElement('p'); h.className = 'pg-hint hint'; el.after(h); }
        h.textContent = free ? `${photos.length} von ${max} Fotos` + (touch ? '' : ' · Ziehen und Ablegen geht auch direkt hier') : `${max} von ${max} Fotos. Zum Tauschen eins entfernen.`;
      }
    }
    const hasFiles = (e) => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
    zone.addEventListener('dragenter', (e) => { if (hasFiles(e)) { e.preventDefault(); zone.classList.add('pg-dragging'); } });
    zone.addEventListener('dragover', (e) => { if (hasFiles(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; zone.classList.add('pg-dragging'); } });
    zone.addEventListener('dragleave', (e) => { if (!zone.contains(e.relatedTarget)) zone.classList.remove('pg-dragging'); });
    zone.addEventListener('drop', (e) => { if (!hasFiles(e)) return; e.preventDefault(); e.stopPropagation(); zone.classList.remove('pg-dragging'); add(e.dataTransfer.files); });
    paint();
    return { add };
  }
  // Ein danebengezogenes Foto soll nicht die Seite verlassen (sonst wären alle Eingaben weg)
  window.addEventListener('dragover', (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
  window.addEventListener('drop', (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault(); });

  // ---------- Werkzeug einstellen ----------
  function screenCreate() {
    const photos = [];
    $app.innerHTML = `
      <div class="screen">
        <div class="backbar"><h1>Werkzeug einstellen</h1></div>
        ${verifyBanner()}
        <form id="f" novalidate class="form">
          <fieldset class="field"><legend>Fotos <span class="hint">(bis zu 4, das erste ist das Titelbild)</span></legend>
            <div class="photo-grid" id="pg"></div></fieldset>
          <div class="field"><label for="title">Was verleihst du?</label>
            <input type="text" id="title" maxlength="60" placeholder="z. B. Akku-Bohrschrauber 18 V" aria-describedby="title-err"><span class="err" id="title-err"></span></div>
          <div class="field"><label for="cat">Kategorie</label>
            <select id="cat" aria-describedby="cat-err"><option value="">Bitte wählen</option>${CATEGORIES.map((c) => `<option>${esc(c)}</option>`).join('')}</select><span class="err" id="cat-err"></span></div>
          <fieldset class="field"><legend>Zustand</legend>
            <div class="seg">${CONDITIONS.map((c, i) => `<input type="radio" name="cond" id="c${i}" value="${esc(c)}" ${i === 1 ? 'checked' : ''}><label for="c${i}">${esc(c)}</label>`).join('')}</div></fieldset>
          <div class="field"><label for="price">Preis pro Tag</label>
            <div class="price-input"><input type="number" id="price" min="1" max="500" step="1" inputmode="numeric" placeholder="8" aria-describedby="price-err"><span>€ / Tag</span></div><span class="err" id="price-err"></span></div>
          <div class="field"><label for="dep">Kaution <span class="hint">(optional)</span></label>
            <div class="price-input"><input type="number" id="dep" min="0" max="${CFG.depositMax}" step="1" inputmode="numeric" placeholder="0" aria-describedby="dep-err dep-hint"><span>€</span></div><span class="err" id="dep-err"></span>
            <span class="hint" id="dep-hint">Der Mieter gibt sie dir bei der Übergabe, du zahlst sie nach der Rückgabe zurück. Bei einem Schaden oder Verlust kannst du sie einbehalten. Toolloop hält kein Geld.</span></div>
          <div class="field"><label for="desc">Beschreibung <span class="hint">(optional)</span></label>
            <textarea id="desc" maxlength="400" placeholder="Was ist dabei? Worauf sollte man achten?"></textarea></div>
          <fieldset class="field"><legend>Puffer zwischen zwei Mieten</legend>
            <div class="seg seg-3">${[0, 1, 2].map((n) => `<input type="radio" name="buf" id="bf${n}" value="${n}" ${n === 1 ? 'checked' : ''}><label for="bf${n}">${bufferText(n)}</label>`).join('')}</div>
            <span class="hint">Zeit zum Prüfen und Reinigen. Kommt ein Werkzeug zu spät zurück, fängt der Puffer die nächste Miete ab.</span></fieldset>
          <p class="hint">Mieter sehen nur deinen Stadtteil (${esc(S.me().district)}) und eine ungefähre Entfernung, nie deine Adresse.</p>
          <button class="btn btn-primary btn-block" type="submit">Inserat veröffentlichen</button>
        </form>
      </div>`;

    photoPicker(document.getElementById('pg'), { photos, size: 900, badge: true });

    document.getElementById('f').onsubmit = (e) => {
      e.preventDefault();
      const title = document.getElementById('title').value.trim();
      const category = document.getElementById('cat').value;
      const price = Math.round(+document.getElementById('price').value);
      const deposit = +(document.getElementById('dep').value || 0);
      const errs = {
        title: title.length < 3 ? 'Gib einen Namen mit mindestens 3 Zeichen ein.' : '',
        cat: !category ? 'Wähle eine Kategorie.' : '',
        price: !(price >= 1 && price <= 500) ? 'Gib einen Preis zwischen 1 und 500 € ein.' : '',
        dep: !(deposit >= 0 && deposit <= CFG.depositMax && Number.isInteger(deposit)) ? `Gib eine Kaution zwischen 0 und ${CFG.depositMax} € ein.` : '',
      };
      let firstBad = null;
      Object.entries(errs).forEach(([k, msg]) => {
        const input = document.getElementById(k);
        document.getElementById(k + '-err').textContent = msg;
        input.setAttribute('aria-invalid', msg ? 'true' : 'false');
        if (msg && !firstBad) firstBad = input;
      });
      if (firstBad) { firstBad.focus(); return; }
      if (S.isReal() && !acct().verified) { toast('Bitte bestätige zuerst deine E-Mail-Adresse.'); window.scrollTo(0, 0); return; }
      const t = S.addTool({
        title, category, pricePerDay: price, photos: photos.slice(), deposit,
        bufferDays: +document.querySelector('input[name=buf]:checked').value,
        condition: document.querySelector('input[name=cond]:checked').value,
        description: document.getElementById('desc').value.trim(),
      });
      toast(S.save() ? 'Inserat ist online' : 'Speicher voll: Fotos fehlen nach dem Neuladen.');
      go('#tool-' + t.id);
    };
  }

  // ---------- Nachrichten ----------
  function screenMessages() {
    const convs = S.conversations();
    $app.innerHTML = `
      <div class="screen">
        <div class="backbar"><h1>Nachrichten</h1></div>
        ${!convs.length ? `<div class="empty"><h2>Noch keine Nachrichten</h2><p>Frag bei einem Inserat nach, ob das Werkzeug frei ist oder was dabei ist.</p><a class="btn btn-dark btn-sm" href="#suche">Werkzeuge ansehen</a></div>`
          : `<ul class="convs">${convs.map((c) => {
            const t = S.tool(c.toolId), o = S.user(c.otherId);
            const mine = c.last.fromId === S.me().id;
            return `<li><a class="conv ${c.unread ? 'unread' : ''}" href="#chat-${t.id}-${o.id}">
              ${photoHTML(t, 'ph-sm')}
              <div class="conv-body">
                <div class="conv-top"><b>${esc(o.name)}</b><time>${fmtTime(c.last.ts)}</time></div>
                <div class="conv-tool">${esc(t.title)}</div>
                <div class="conv-last">${c.unread ? '<span class="dot" aria-label="ungelesen"></span>' : ''}${mine && c.last.kind !== 'system' ? 'Du: ' : ''}${esc(c.last.text)}</div>
              </div></a></li>`;
          }).join('')}</ul>`}
      </div>`;
  }

  function screenChat(toolId, otherId) {
    const t = S.tool(toolId), o = S.user(otherId);
    if (!t || !o || otherId === S.me().id) return notFound();
    const meId = S.me().id;
    const iAmOwner = t.ownerId === meId;

    function paint() {
      const msgs = S.thread(toolId, otherId);
      let lastDay = '';
      document.getElementById('msgs').innerHTML = !msgs.length
        ? `<p class="hint chat-empty">Schreib ${esc(firstName(o.name))} eine Frage, zum Beispiel was dabei ist oder wann die Abholung passt.</p>`
        : msgs.map((m) => {
          const day = new Date(m.ts).toDateString();
          const sep = day !== lastDay ? `<div class="chat-day">${fmtTime(m.ts).includes(':') ? 'Heute' : fmtTime(m.ts)}</div>` : '';
          lastDay = day;
          if (m.kind === 'system') return `${sep}<div class="chat-sys">${esc(m.text)}</div>`;
          const mine = m.fromId === meId;
          return `${sep}<div class="bubble ${mine ? 'mine' : 'theirs'}"><p>${esc(m.text)}</p><time>${new Date(m.ts).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}</time></div>`;
        }).join('');
      S.markRead(toolId, otherId);
      renderNav('nachrichten');
      window.scrollTo(0, document.body.scrollHeight);
    }

    $app.innerHTML = `
      <div class="chat-head">
        <a class="icon-btn" href="#nachrichten" aria-label="Zurück zu Nachrichten">${icon('back')}</a>
        <a class="chat-who" href="#profil-${o.id}"><div class="avatar sm">${initials(o.name)}</div><b>${esc(o.name)}</b></a>
      </div>
      <div class="chat-tool">
        <a href="#tool-${t.id}">${miniTool(t, `${euro(t.pricePerDay)} / Tag`)}</a>
        ${iAmOwner ? '' : `<a class="btn btn-primary btn-sm" href="#buchen-${t.id}">Anfragen</a>`}
      </div>
      <div class="screen chat" id="msgs" aria-live="polite"></div>
      <form class="composer" id="cf">
        <label for="ci" class="sr-only">Nachricht an ${esc(o.name)}</label>
        <input id="ci" type="text" maxlength="500" placeholder="Nachricht schreiben" autocomplete="off">
        <button class="send" aria-label="Senden">${icon('send', 20)}</button>
      </form>`;

    document.getElementById('cf').onsubmit = (e) => {
      e.preventDefault();
      const $i = document.getElementById('ci');
      const text = $i.value.trim();
      if (!text) return;
      S.sendMessage(toolId, otherId, text);
      $i.value = '';
      paint();
      $i.focus();
    };
    paint();
  }

  // ---------- Gemerkt ----------
  function screenFavorites() {
    const list = S.favorites();
    $app.innerHTML = `
      <div class="screen">
        <div class="backbar"><a class="icon-btn" href="#profil" aria-label="Zurück zum Profil">${icon('back')}</a><h1>Gemerkt</h1></div>
        ${list.length ? `<div class="grid">${list.map((t) => itemCard(t)).join('')}</div>`
          : `<div class="empty"><h2>Noch nichts gemerkt</h2><p>Tipp auf das Herz bei einem Inserat, dann findest du es hier wieder.</p><a class="btn btn-dark btn-sm" href="#suche">Werkzeuge ansehen</a></div>`}
      </div>`;
  }

  // ---------- Buchungen ----------
  function screenBookings(tab) {
    tab = tab === 'vermieten' ? 'vermieten' : 'mieten';
    const meId = S.me().id;
    const list = S.db.bookings
      .filter((b) => (tab === 'mieten' ? b.renterId : b.ownerId) === meId)
      .sort((a, b) => b.start.localeCompare(a.start));
    const isOpen = (b) => !['abgeschlossen', 'abgelehnt', 'storniert'].includes(b.status);
    const open = list.filter(isOpen), done = list.filter((b) => !isOpen(b));
    const pending = openRequests();

    $app.innerHTML = `
      <div class="screen">
        <div class="backbar"><h1>Buchungen</h1><a class="help-link" href="#hilfe-ablauf">${icon('help', 18)}Wie läuft eine Buchung ab?</a></div>
        <div class="tabs" role="tablist">
          <button class="tab" role="tab" aria-selected="${tab === 'mieten'}" data-t="mieten">Ich miete</button>
          <button class="tab" role="tab" aria-selected="${tab === 'vermieten'}" data-t="vermieten">Ich vermiete${pending ? ` (${pending})` : ''}</button>
        </div>
        ${!list.length ? `<div class="empty"><h2>${tab === 'mieten' ? 'Du hast noch nichts gemietet' : 'Noch keine Anfragen'}</h2>
          <p>${tab === 'mieten' ? 'Such dir ein Werkzeug in deiner Nähe.' : 'Stell ein Werkzeug ein, dann landen Anfragen hier.'}</p>
          <a class="btn btn-dark btn-sm" href="${tab === 'mieten' ? '#suche' : '#einstellen'}">${tab === 'mieten' ? 'Werkzeug suchen' : 'Werkzeug einstellen'}</a></div>` : ''}
        ${open.length ? `<h2 class="section-label">Aktuell</h2>${open.map((b) => bookingHTML(b, tab)).join('')}` : ''}
        ${done.length ? `<h2 class="section-label">Vergangen</h2>${done.map((b) => bookingHTML(b, tab)).join('')}` : ''}
      </div>`;

    document.querySelectorAll('.tab').forEach((b) => { b.onclick = () => go('#buchungen-' + b.dataset.t); });
    $app.querySelectorAll('[data-act]').forEach((btn) => {
      btn.onclick = () => {
        const { act, id } = btn.dataset;
        if (act === 'review') return openReview(id);
        if (act === 'doc-uebergabe' || act === 'doc-rueckgabe') return openHandover(id, act.slice(4));
        if (act === 'protokoll') return openProtocol(id);
        if (act === 'extend') return openExtend(id);
        if (act === 'damage') return openDamage(id);
        if (act === 'pay') return openPayment(id);
        if (act === 'dep-in' || act === 'dep-out' || act === 'dep-dispute') return openDeposit(id, act);
        if (act === 'loss') return openLoss(id);
        if (SRV() && (act === 'laeuft' || (act === 'bestaetigt' && S.booking(id).ownerId === S.me().id))) return openConsent(id, act);
        if (act === 'similar') { searchState.category = S.tool(S.booking(id).toolId).category; searchState.query = ''; return go('#suche'); }
        const wasDamage = S.booking(id).status === 'schaden' || S.booking(id).status === 'verlust';
        const msgs = { bestaetigt: 'Anfrage bestätigt', abgelehnt: 'Anfrage abgelehnt', storniert: 'Anfrage zurückgezogen', laeuft: 'Übergabe bestätigt. Die Miete läuft.', abgeschlossen: wasDamage ? 'Schadensfall abgeschlossen' : 'Rückgabe bestätigt. Jetzt könnt ihr euch bewerten.', streitfall: 'Streitfall eröffnet. Toolloop prüft Fotos und Chat.' };
        S.setBookingStatus(id, act);
        toast(msgs[act]);
        render();
      };
    });
  }

  // Buchungen, bei denen ich gerade dran bin (für das Badge in der Navigation)
  function todos() {
    const meId = S.me().id;
    const owner = S.db.bookings.filter((b) => b.ownerId === meId && (['angefragt', 'rueckgabe'].includes(b.status) || (b.status === 'schaden' && b.damage && b.damage.role === 'mieter'))).length;
    const renter = S.db.bookings.filter((b) => b.renterId === meId && b.status === 'uebergabe').length;
    return { owner, renter, all: owner + renter };
  }
  const openRequests = () => todos().owner;

  function bookingHTML(b, tab) {
    const t = S.tool(b.toolId);
    const other = S.user(tab === 'mieten' ? b.ownerId : b.renterId);
    const chat = `<a class="btn btn-ghost btn-sm" href="#chat-${t.id}-${other.id}">${icon('chat', 18)}Nachricht</a>`;
    const owner = tab === 'vermieten', late = S.isLate(b);
    const lockedCancel = b.status === 'storniert' && (b.history || []).some((h) => h.reason === 'werkzeug_gesperrt');
    const chatIcon = `<a class="btn btn-ghost btn-sm btn-icon" href="#chat-${t.id}-${other.id}" aria-label="Nachricht an ${esc(other.name)}">${icon('chat', 18)}</a>`;
    const btn = (act, label, cls) => `<button class="btn ${cls || 'btn-ghost'} btn-sm" data-act="${act}" data-id="${b.id}">${label}</button>`;
    let actions = '', next = '';
    switch (b.status) {
      case 'angefragt':
        actions = owner ? btn('bestaetigt', 'Bestätigen', 'btn-primary') + btn('abgelehnt', 'Ablehnen') : btn('storniert', 'Zurückziehen') + chatIcon;
        next = owner ? 'Du entscheidest über die Anfrage.' : `Wartet auf ${esc(firstName(other.name))}.`;
        break;
      case 'bestaetigt':
        actions = owner ? btn('doc-uebergabe', `${icon('camera', 18)}Übergabe mit Fotos`, 'btn-dark') + chatIcon : chat;
        next = owner ? 'Bei der Übergabe fotografierst du den Zustand.' : `${esc(firstName(other.name))} dokumentiert bei der Übergabe den Zustand mit Fotos.`;
        break;
      case 'uebergabe':
        actions = owner ? chat : btn('laeuft', 'Übergabe bestätigen', 'btn-primary') + btn('protokoll', 'Fotos ansehen');
        next = owner ? `Wartet auf die Bestätigung von ${esc(firstName(other.name))}.` : 'Prüf die Fotos und bestätige, dass du das Werkzeug so bekommen hast.';
        break;
      case 'laeuft':
        actions = owner ? btn('protokoll', 'Übergabe-Fotos') + (late && SRV() ? btn('loss', 'Nicht zurückgegeben') : '') + chatIcon
          : btn('doc-rueckgabe', `${icon('camera', 18)}Rückgabe mit Fotos`, 'btn-dark') + btn('extend', 'Verlängern') + btn('damage', 'Defekt melden') + (SRV() ? btn('loss', 'Verloren oder gestohlen') : '') + chatIcon;
        next = late
          ? (owner ? `Rückgabe war am ${fmtDate(b.end)} fällig. Der Puffertag hält die nächste Miete frei.` : `Rückgabe war am ${fmtDate(b.end)} fällig. Bitte bring es zurück oder schreib ${esc(firstName(other.name))}.`)
          : `Rückgabe am ${fmtDate(b.end, { weekday: 'long', day: 'numeric', month: 'long' })}.`;
        if (late) { const li = S.lateInfo(b); next += ` Verspätungsgebühr bisher ${euro(li.fee)} (${plural(li.days, 'Tag', 'Tage')} × ${dec(S.LATE_FEE_FACTOR)} × Tagespreis).`; }
        break;
      case 'rueckgabe':
        actions = owner ? btn('abgeschlossen', 'Rückgabe bestätigen', 'btn-primary') + btn('protokoll', 'Fotos vergleichen') + btn('damage', 'Schaden melden') : chat;
        next = owner ? 'Vergleich die Fotos mit der Übergabe und bestätige die Rückgabe.' : `Wartet auf die Bestätigung von ${esc(firstName(other.name))}.`;
        break;
      case 'schaden': {
        const d = b.damage || {}, byRenter = d.role === 'mieter', reporter = firstName(S.user(d.by || b.renterId).name);
        actions = owner ? btn('abgeschlossen', byRenter ? 'Defekt anerkennen' : 'Fall abschließen', 'btn-primary') + (byRenter ? btn('streitfall', 'Widersprechen') : '') + btn('protokoll', 'Fotos')
          : (byRenter ? '' : btn('streitfall', 'Widersprechen')) + btn('protokoll', 'Fotos') + chatIcon;
        next = byRenter
          ? (owner ? `${esc(reporter)} meldet einen Defekt ohne eigenes Verschulden. Erkennst du ihn an, gehen ${euro(d.refund || 0)} für die nicht genutzten Tage zurück.`
            : `Du hast einen Defekt gemeldet. Erkennt ${esc(firstName(other.name))} ihn an, bekommst du ${euro(d.refund || 0)} für die nicht genutzten Tage zurück.`)
          : (owner ? `Du hast ${euro(d.amount || 0)} Schaden gemeldet. ${b.deposit ? 'Du kannst ihn mit der Kaution verrechnen: Nenn den Einbehalt, wenn du die Kaution zurückgibst.' : 'Es ist keine Kaution vereinbart: Klärt den Ausgleich bitte direkt miteinander.'}`
            : `${esc(reporter)} meldet ${euro(d.amount || 0)} Schaden. ${b.deposit ? 'Er kann von deiner Kaution einbehalten werden.' : 'Klärt den Ausgleich bitte direkt miteinander.'} Widersprichst du, schaut sich das Toolloop-Team Fotos, Chat und Mietvertrag an.`);
        if (d.note) next = `„${esc(d.note)}“ ` + next;
        break;
      }
      case 'streitfall':
        actions = btn('protokoll', 'Fotos') + chat;
        next = 'Das Toolloop-Team prüft Fotos, Chat und Mietvertrag und meldet sich per Nachricht.';
        break;
      case 'verlust': {
        const l = b.loss || {}, byRenter = l.role === 'mieter', mine = (l.by || '') === S.me().id;
        const what = { gestohlen: 'gestohlen', verloren: 'verloren', nicht_zurueck: 'nicht zurückgegeben' }[l.kind] || 'verloren';
        next = `${mine ? 'Du hast gemeldet' : esc(firstName(other.name)) + ' meldet'}: Werkzeug ${what}. „${esc(l.note || '')}“${l.policeRef ? ` Anzeige: ${esc(l.policeRef)}.` : ''} `;
        next += owner ? 'Kommt es zurück oder habt ihr euch auf einen Ersatz geeinigt, schließ den Fall ab. Die Kaution kannst du dafür einbehalten. Das Toolloop-Team ist informiert.'
          : byRenter ? 'Klärt den Ersatz im Chat. Die Kaution kann dafür einbehalten werden. Das Toolloop-Team ist informiert.'
            : 'Bring das Werkzeug sofort zurück oder schreib im Chat. Bis der Fall geklärt ist, kannst du nichts Neues mieten. Das Toolloop-Team ist informiert.';
        actions = owner ? btn('abgeschlossen', 'Fall abschließen', 'btn-primary') + chatIcon : (byRenter ? '' : btn('streitfall', 'Widersprechen')) + chatIcon;
        break;
      }
      case 'storniert':
        if (lockedCancel) {
          next = 'Das Werkzeug wurde nach einem Schaden gesperrt. Deine Miete ist kostenlos storniert.';
          if (!owner) actions = btn('similar', 'Ähnliche in der Nähe');
        }
        break;
      case 'abgeschlossen':
        if (!S.hasReviewed(b.id)) actions = btn('review', `${esc(firstName(other.name))} bewerten`, 'btn-primary');
        if (b.handover) actions += btn('protokoll', 'Protokoll');
        break;
    }
    // MVP: Geld fließt bei der Übergabe von Hand, der Vermieter bestätigt den Eingang
    const payable = ['bestaetigt', 'uebergabe', 'laeuft', 'rueckgabe', 'abgeschlossen'].includes(b.status);
    let pay = '';
    if (b.paid) pay = `${icon('cash', 16)} Bezahlt: ${euro(b.paid.amount)} ${esc(CFG.payMethods[b.paid.method] || '')}, bestätigt am ${fmtDate(b.paid.at.slice(0, 10))}`;
    else if (payable && owner) { pay = `${icon('cash', 16)} Noch kein Geldeingang bestätigt (${euro(b.total)}, bar oder PayPal bei der Übergabe).`; actions += btn('pay', 'Geld erhalten', b.status === 'bestaetigt' ? 'btn-ghost' : 'btn-primary'); }
    else if (payable) pay = `${icon('cash', 16)} Bezahl ${euro(b.total)} bei der Übergabe direkt an ${esc(firstName(other.name))}, bar oder per PayPal.`;
    const protTag = b.protection === 'mit' ? `<span class="meta">${icon('shield', 14)} Schutz gewünscht (Testphase, nicht berechnet)</span>` : '';
    const settled = ['abgelehnt', 'storniert'].includes(b.status);
    let dep = '';
    if (SRV() && b.deposit && !settled) {
      const ds = b.depositState || {}, r = ds.returned;
      if (r) dep = `Kaution ${euro(b.deposit)}: ${r.kept ? `${euro(b.deposit - r.kept)} zurück, ${euro(r.kept)} einbehalten („${esc(r.reason || '')}“)` : 'vollständig zurückgegeben'}${ds.disputed ? (ds.resolved ? '. Widerspruch vom Toolloop-Team geprüft.' : '. Widerspruch eingelegt, Toolloop prüft.') : '.'}`;
      else if (ds.received) dep = `Kaution ${euro(b.deposit)} liegt bei ${owner ? 'dir' : esc(firstName(other.name))}. ${owner ? 'Zahl sie nach der Rückgabe zurück.' : 'Du bekommst sie nach der Rückgabe zurück.'}`;
      else dep = owner ? `Kaution ${euro(b.deposit)}: bei der Übergabe vom Mieter entgegennehmen.` : `Gib ${esc(firstName(other.name))} bei der Übergabe ${euro(b.deposit)} Kaution. Du bekommst sie nach der Rückgabe zurück.`;
      if (owner && !ds.received && ['bestaetigt', 'uebergabe', 'laeuft', 'rueckgabe'].includes(b.status)) actions += btn('dep-in', 'Kaution erhalten');
      // Nach der Rückgabe steht „Kaution zurückgeben“ vorn, damit sie nicht hinter „Bewerten“ vergessen wird
      if (owner && ds.received && !r && ['rueckgabe', 'abgeschlossen', 'schaden', 'streitfall', 'verlust'].includes(b.status)) {
        const depBtn = btn('dep-out', 'Kaution zurückgeben', b.status === 'abgeschlossen' ? 'btn-primary' : 'btn-ghost');
        actions = b.status === 'abgeschlossen' ? depBtn + actions : actions + depBtn;
      }
      if (!owner && r && r.kept && !ds.disputed) actions += btn('dep-dispute', 'Einbehalt widersprechen');
    }
    let ctr = '';
    if (SRV() && !settled) {
      const c = b.contract || {};
      const state = c.owner && c.renter ? 'beide haben zugestimmt' : c.owner ? (owner ? 'Mieter stimmt bei der Übergabe zu' : 'du stimmst bei der Übergabe zu') : b.status === 'angefragt' ? 'Entwurf ansehen' : 'noch ohne Zustimmung';
      ctr = `<a class="booking-contract" href="#vertrag-${b.id}">${icon('doc', 16)}Mietvertrag · ${state}</a>`;
    }
    return `<article class="booking">
      <a class="booking-top" href="#tool-${t.id}">
        ${photoHTML(t, 'ph-sm')}
        <div class="booking-body">
          <span class="status ${late ? 'verspaetet' : b.status}">${late ? 'Verspätet' : lockedCancel ? 'Storniert' : STATUS_LABEL[b.status]}</span>
          <b>${esc(t.title)}</b>
          <span class="meta">${fmtDate(b.start)} – ${fmtDate(b.end)} · ${plural(b.days, 'Tag', 'Tage')} · ${euro(b.total)}</span>
          <span class="meta">${tab === 'mieten' ? 'von' : 'an'} ${esc(other.name)}</span>
          ${protTag}
        </div>
      </a>
      ${b.message && b.status === 'angefragt' ? `<p class="booking-msg">„${esc(b.message)}“</p>` : ''}
      ${S.FLOW.includes(b.status) && b.status !== 'abgeschlossen' ? flowHTML(b.status, late) : ''}
      ${next ? `<p class="booking-next">${next}</p>` : ''}
      ${pay ? `<p class="booking-pay${b.paid ? ' paid' : ''}">${pay}</p>` : ''}
      ${dep ? `<p class="booking-pay${(b.depositState || {}).received ? ' paid' : ''}">${icon('shield', 16)} ${dep}</p>` : ''}
      ${ctr}
      ${actions ? `<div class="booking-actions">${actions}</div>` : ''}
    </article>`;
  }

  const STATUS_LABEL = { verlust: 'Verlust gemeldet', schaden: 'Schaden gemeldet', streitfall: 'Streitfall', angefragt: 'Angefragt', bestaetigt: 'Bestätigt', uebergabe: 'Übergabe', laeuft: 'Läuft', rueckgabe: 'Rückgabe', abgeschlossen: 'Abgeschlossen', abgelehnt: 'Abgelehnt', storniert: 'Zurückgezogen' };

  // Fortschritt im Ablauf als schmale Schrittleiste
  function flowHTML(status, late) {
    const i = S.FLOW.indexOf(status);
    return `<ol class="flow ${late ? 'is-late' : ''}" aria-label="Schritt ${i + 1} von ${S.FLOW.length}: ${STATUS_LABEL[status]}">${S.FLOW.map((st, k) =>
      `<li class="${k < i ? 'done' : k === i ? 'now' : ''}" title="${STATUS_LABEL[st]}"></li>`).join('')}</ol>`;
  }

  // Übergabe oder Rückgabe mit Pflichtfotos dokumentieren
  function openHandover(bookingId, kind) {
    const b = S.booking(bookingId);
    const t = S.tool(b.toolId);
    const other = S.user(S.me().id === b.ownerId ? b.renterId : b.ownerId);
    const photos = [];
    const isOut = kind === 'uebergabe';
    const dlg = document.getElementById('dlg');
    dlg.innerHTML = `<form method="dialog" id="hf">
      <h2>${isOut ? 'Übergabe dokumentieren' : 'Rückgabe dokumentieren'}</h2>
      <p class="hint">${esc(t.title)} · ${isOut ? 'an' : 'zurück an'} ${esc(other.name)}</p>
      <fieldset class="field"><legend>Zustandsfotos <span class="hint">(mindestens 1)</span></legend>
        <div class="photo-grid" id="hpg"></div><span class="err" id="hpg-err"></span></fieldset>
      <div class="field"><label for="hn">Zustand und Zubehör <span class="hint">(optional)</span></label>
        <textarea id="hn" maxlength="300" placeholder="${isOut ? 'Was ist dabei? Kratzer, Akkustand?' : 'Alles vollständig? Auffälligkeiten?'}"></textarea></div>
      <p class="hint">${esc(firstName(other.name))} bestätigt danach in der App. ${isOut ? 'Erst dann läuft die Miete.' : 'Erst dann ist die Rückgabe abgeschlossen.'}</p>
      <div class="row-btns"><button class="btn btn-ghost" value="cancel" formnovalidate>Abbrechen</button><button class="btn btn-primary" style="flex:1" id="hsave" value="ok">Speichern und senden</button></div>
    </form>`;
    photoPicker(document.getElementById('hpg'), { photos, size: 720, alt: 'Zustandsfoto', onChange: () => { document.getElementById('hpg-err').textContent = ''; } });
    document.getElementById('hsave').onclick = (e) => {
      if (!photos.length) { e.preventDefault(); document.getElementById('hpg-err').textContent = 'Ohne Foto geht es nicht: Die Fotos klären später, ob ein Schaden schon da war.'; return; }
      S.documentHandover(b.id, kind, photos.slice(), document.getElementById('hn').value.trim());
      toast(S.save() ? (isOut ? 'Übergabe gesendet' : 'Rückgabe gesendet') : 'Speicher voll: Fotos fehlen nach dem Neuladen.');
    };
    dlg.onclose = () => render();
    dlg.showModal();
  }

  // Verlängern, nur bis zur nächsten Miete (inkl. Puffer)
  function openExtend(bookingId) {
    const b = S.booking(bookingId), t = S.tool(b.toolId), o = S.user(b.ownerId);
    const max = S.maxExtensionEnd(b), li = S.lateInfo(b);
    const options = [];
    if (max) {
      for (let d = new Date(b.end + 'T00:00'); ;) {
        d.setDate(d.getDate() + 1);
        const v = iso(d);
        if (v > max) break;
        if (v < iso(new Date())) continue;
        const add = Math.round((d - new Date(b.end + 'T00:00')) / 864e5);
        options.push(`<option value="${v}">bis ${fmtDate(v, { weekday: 'short', day: 'numeric', month: 'short' })} · +${plural(add, 'Tag', 'Tage')} · +${euro(add * t.pricePerDay)}</option>`);
      }
    }
    const dlg = document.getElementById('dlg');
    dlg.innerHTML = `<form method="dialog">
      <h2>Miete verlängern</h2>
      <p class="hint">${esc(t.title)} · bisher bis ${fmtDate(b.end)} · ${euro(t.pricePerDay)} / Tag</p>
      ${options.length ? `<div class="field"><label for="xe">Neues Rückgabedatum</label><select id="xe">${options.join('')}</select></div>
        <p class="hint">Verlängern geht bis zur nächsten Miete inklusive Puffertag, höchstens 14 Tage. ${li ? `Die überfälligen ${plural(li.days, 'Tag', 'Tage')} zahlst du dann zum normalen Tagespreis statt mit Verspätungsgebühr.` : ''}</p>
        <div class="row-btns"><button class="btn btn-ghost" value="cancel">Abbrechen</button><button class="btn btn-primary" style="flex:1" value="ok" id="xok">Verlängern</button></div>`
      : `<p>Direkt danach ist das Werkzeug schon vergeben. Verlängern geht nicht, schreib ${esc(firstName(o.name))} oder bring es pünktlich zurück.</p>
        <div class="row-btns"><a class="btn btn-ghost" href="#chat-${t.id}-${o.id}">Nachricht</a><button class="btn btn-dark" style="flex:1">Schließen</button></div>`}
    </form>`;
    const ok = document.getElementById('xok');
    if (ok) ok.onclick = () => {
      const v = document.getElementById('xe').value;
      S.extendBooking(b.id, v);
      toast('Verlängert bis ' + fmtDate(v));
    };
    dlg.onclose = () => render();
    dlg.showModal();
  }

  // Schaden melden: Mieter (Defekt während der Miete) oder Vermieter (Schaden bei der Rückgabe)
  function openDamage(bookingId) {
    const b = S.booking(bookingId), t = S.tool(b.toolId);
    const isOwner = S.me().id === b.ownerId;
    const other = S.user(isOwner ? b.renterId : b.ownerId);
    const photos = [];
    const dlg = document.getElementById('dlg');
    dlg.innerHTML = `<form method="dialog">
      <h2>${isOwner ? 'Schaden melden' : 'Defekt melden'}</h2>
      <p class="hint">${esc(t.title)} · ${isOwner ? 'Rückgabe von' : 'gemietet von'} ${esc(other.name)}</p>
      <fieldset class="field"><legend>Fotos vom Schaden <span class="hint">(mindestens 1)</span></legend>
        <div class="photo-grid" id="dpg"></div><span class="err" id="dpg-err"></span></fieldset>
      <div class="field"><label for="dn">Was ist kaputt?</label>
        <textarea id="dn" maxlength="500" placeholder="${isOwner ? 'Was fehlt oder ist beschädigt? Was kostet die Reparatur?' : 'Was ist passiert? Seit wann geht es nicht mehr?'}"></textarea><span class="err" id="dn-err"></span></div>
      ${isOwner ? `<div class="field"><label for="da">Schaden in Euro</label><input type="number" id="da" min="1" max="5000" inputmode="numeric" placeholder="z. B. 40"><span class="err" id="da-err"></span></div>` : ''}
      <p class="hint">${isOwner ? `${b.deposit ? 'Den Betrag kannst du mit der Kaution verrechnen.' : 'Es ist keine Kaution vereinbart.'} Widerspricht ${esc(firstName(other.name))}, prüft das Toolloop-Team Fotos, Chat und Mietvertrag.`
        : `Ohne eigenes Verschulden bekommst du die nicht genutzten Tage zurück (jetzt ${euro(S.refundFor(b))}). Bring das Werkzeug zurück.`}
        Das Werkzeug wird gesperrt, spätere Mieten werden kostenlos storniert.</p>
      <div class="row-btns"><button class="btn btn-ghost" value="cancel" formnovalidate>Abbrechen</button><button class="btn btn-primary" style="flex:1" value="ok" id="dok">Melden</button></div>
    </form>`;
    photoPicker(document.getElementById('dpg'), { photos, size: 720, alt: 'Schadensfoto', onChange: () => { document.getElementById('dpg-err').textContent = ''; } });
    document.getElementById('dok').onclick = (e) => {
      const note = document.getElementById('dn').value.trim();
      const amount = isOwner ? Math.round(+document.getElementById('da').value) : null;
      let bad = false;
      document.getElementById('dpg-err').textContent = photos.length ? '' : (bad = true, 'Bitte mindestens ein Foto vom Schaden.');
      document.getElementById('dn-err').textContent = note.length >= 5 ? '' : (bad = true, 'Beschreib kurz, was kaputt ist.');
      if (isOwner) document.getElementById('da-err').textContent = amount >= 1 && amount <= 5000 ? '' : (bad = true, 'Bitte einen Betrag von 1 bis 5000 €.');
      if (bad) { e.preventDefault(); return; }
      S.reportDamage(b.id, photos.slice(), note, amount);
      toast(S.save() ? 'Gemeldet. Das Werkzeug ist gesperrt.' : 'Speicher voll: Fotos fehlen nach dem Neuladen.');
    };
    dlg.onclose = () => render();
    dlg.showModal();
  }

  // Zustandsprotokoll ansehen: Fotos von Übergabe und Rückgabe nebeneinander
  function openProtocol(bookingId) {
    const b = S.booking(bookingId);
    const part = (p, label) => p ? `<section class="proto"><h3>${label} <span class="hint">${fmtDate(p.at.slice(0, 10))} · ${esc(S.user(p.by).name)}</span></h3>
      <div class="proto-photos">${p.photos.map((src, i) => `<img src="${esc(src)}" alt="${label}, Foto ${i + 1}">`).join('')}</div>
      ${p.note ? `<p>${esc(p.note)}</p>` : ''}</section>` : '';
    const dlg = document.getElementById('dlg');
    dlg.innerHTML = `<form method="dialog">
      <h2>Zustandsprotokoll</h2>
      <p class="hint">${esc(S.tool(b.toolId).title)} · ${fmtDate(b.start)} – ${fmtDate(b.end)}</p>
      ${part(b.handover, 'Übergabe')}${part(b.returned, 'Rückgabe')}${part(b.damage, b.damage && b.damage.role === 'mieter' ? 'Defekt' : 'Schaden')}
      <div class="row-btns"><button class="btn btn-dark" style="flex:1">Schließen</button></div></form>`;
    dlg.onclose = null;
    dlg.showModal();
  }

  function openPayment(bookingId) {
    const b = S.booking(bookingId);
    const other = S.user(b.renterId);
    const dlg = document.getElementById('dlg');
    dlg.setAttribute('aria-label', 'Geldeingang bestätigen');
    dlg.innerHTML = `<form method="dialog">
      <h2>Geld von ${esc(other.name)} erhalten?</h2>
      <p class="hint">${esc(S.tool(b.toolId).title)} · ${fmtDate(b.start)} – ${fmtDate(b.end)} · vereinbart ${euro(b.total)}</p>
      <div class="field"><label for="pa">Erhaltener Betrag in Euro</label><input type="number" id="pa" min="0" max="10000" step="1" inputmode="numeric" value="${b.total}"><span class="err" id="pa-err"></span></div>
      <fieldset class="field"><legend>Wie?</legend><div class="seg seg-3">${Object.entries(CFG.payMethods).map(([k, label], i) =>
        `<input type="radio" name="pm" id="pm-${k}" value="${k}" ${i === 0 ? 'checked' : ''}><label for="pm-${k}">${k === 'bar' ? 'Bar' : k === 'paypal' ? 'PayPal' : 'Anders'}</label>`).join('')}</div></fieldset>
      <p class="hint">Toolloop zieht kein Geld ein. Du bestätigst nur, dass du es bekommen hast.</p>
      <div class="row-btns"><button class="btn btn-ghost" value="cancel" formnovalidate>Abbrechen</button><button class="btn btn-primary" style="flex:1" value="ok" id="pok">Eingang bestätigen</button></div>
    </form>`;
    document.getElementById('pok').onclick = (e) => {
      const amount = Number(document.getElementById('pa').value);
      if (!Number.isInteger(amount) || amount < 0 || amount > 10000) { e.preventDefault(); document.getElementById('pa-err').textContent = 'Bitte einen Betrag in ganzen Euro angeben.'; return; }
      S.confirmPayment(bookingId, amount, dlg.querySelector('input[name=pm]:checked').value);
      toast('Zahlung bestätigt');
      setTimeout(render, 0);
    };
    dlg.showModal();
  }

  // Zustimmung zum Mietvertrag: Vermieter beim Bestätigen, Mieter bei der Übergabe (E16)
  function openConsent(id, status) {
    const b = S.booking(id), t = S.tool(b.toolId), asOwner = status === 'bestaetigt';
    const other = S.user(asOwner ? b.renterId : b.ownerId);
    const dlg = document.getElementById('dlg');
    dlg.setAttribute('aria-label', 'Mietvertrag zustimmen');
    dlg.innerHTML = `<form method="dialog">
      <h2>${asOwner ? 'Anfrage bestätigen' : 'Übergabe bestätigen'}</h2>
      <p class="hint">${esc(t.title)} · ${fmtDate(b.start)} – ${fmtDate(b.end)} · ${euro(b.total)}${b.deposit ? ' · Kaution ' + euro(b.deposit) : ''}</p>
      <p>${asOwner ? `Mit der Zusage schließt du einen Mietvertrag mit ${esc(other.name.replace(/\.$/, ''))}. ${esc(firstName(other.name))} stimmt ihm bei der Übergabe zu.`
        : `Du hast die Fotos geprüft und das Werkzeug in diesem Zustand bekommen. Damit stimmst du dem Mietvertrag mit ${esc(other.name)} zu.`}</p>
      <p><a href="#vertrag-${b.id}" target="_blank" rel="noopener">${icon('doc', 16)} Mietvertrag lesen</a> <span class="hint">(neuer Tab)</span></p>
      <label class="check"><input type="checkbox" id="cacc"> <span>Ich habe den Mietvertrag gelesen und stimme ihm zu.</span></label>
      <p class="err" id="cerr" role="alert"></p>
      <div class="row-btns"><button class="btn btn-ghost" value="cancel" formnovalidate>Abbrechen</button><button class="btn btn-primary" style="flex:1" value="ok" id="cok">Zustimmen und bestätigen</button></div>
    </form>`;
    const $ok = document.getElementById('cok');
    $ok.onclick = async (e) => {
      e.preventDefault();
      if (!document.getElementById('cacc').checked) { document.getElementById('cerr').textContent = 'Bitte stimme dem Mietvertrag zu.'; return; }
      $ok.disabled = true;
      const err = await S.act('setBookingStatus', { id, status, contractAccepted: true });
      if (err) { document.getElementById('cerr').textContent = err; $ok.disabled = false; return; }
      dlg.close();
      toast(asOwner ? 'Anfrage bestätigt, der Mietvertrag ist angelegt' : 'Übergabe bestätigt. Die Miete läuft.');
      render();
    };
    dlg.showModal();
  }

  // Kaution von Hand (S2, E15): erhalten, zurückgeben, widersprechen
  function openDeposit(id, act) {
    const b = S.booking(id), t = S.tool(b.toolId);
    const other = S.user(act === 'dep-dispute' ? b.ownerId : b.renterId);
    const dlg = document.getElementById('dlg');
    const head = `<p class="hint">${esc(t.title)} · ${fmtDate(b.start)} – ${fmtDate(b.end)} · Kaution ${euro(b.deposit)}</p>`;
    let body = '', step = '';
    if (act === 'dep-in') {
      step = 'erhalten';
      body = `<h2>Kaution von ${esc(other.name)} erhalten?</h2>${head}<p class="hint">Toolloop zieht kein Geld ein. Du bestätigst nur, dass ${esc(firstName(other.name))} dir ${euro(b.deposit)} gegeben hat. Nach der Rückgabe zahlst du sie zurück.</p>`;
    } else if (act === 'dep-out') {
      step = 'zurueck';
      body = `<h2>Kaution zurückgeben</h2>${head}
        <div class="field"><label for="dk">Davon einbehalten (Euro)</label><input type="number" id="dk" min="0" max="${b.deposit}" step="1" inputmode="numeric" value="0"></div>
        <div class="field" id="dr-wrap" hidden><label for="dr">Grund für den Einbehalt</label><textarea id="dr" maxlength="300" placeholder="z. B. Akku defekt, Ersatz kostet 30 €"></textarea></div>
        <p class="hint" id="dsum">${esc(firstName(other.name))} bekommt ${euro(b.deposit)} zurück.</p>
        <p class="hint">Einbehalten darfst du nur für einen Schaden, einen Verlust oder eine Verspätung, die ${esc(firstName(other.name))} zu vertreten hat (Mietvertrag, Punkt 5). ${esc(firstName(other.name))} kann widersprechen; dann prüft das Toolloop-Team.</p>`;
    } else {
      step = 'widerspruch';
      const r = (b.depositState || {}).returned || {};
      body = `<h2>Einbehalt widersprechen</h2>${head}<p>${esc(other.name)} hat ${euro(r.kept || 0)} einbehalten: „${esc(r.reason || '')}“</p>
        <div class="field"><label for="dn">Warum bist du nicht einverstanden?</label><textarea id="dn" maxlength="300"></textarea></div>
        <p class="hint">Das Toolloop-Team sieht sich Fotos, Chat und Mietvertrag an und schreibt euch beiden. Die Empfehlung ist nicht bindend.</p>`;
    }
    dlg.innerHTML = `<form method="dialog">${body}<p class="err" id="derr" role="alert"></p>
      <div class="row-btns"><button class="btn btn-ghost" value="cancel" formnovalidate>Abbrechen</button><button class="btn btn-primary" style="flex:1" value="ok" id="dok2">${act === 'dep-in' ? 'Erhalt bestätigen' : act === 'dep-out' ? 'Rückgabe bestätigen' : 'Widersprechen'}</button></div></form>`;
    const $k = document.getElementById('dk');
    if ($k) $k.oninput = () => {
      const k = Math.max(0, Math.min(b.deposit, Math.round(+$k.value || 0)));
      document.getElementById('dr-wrap').hidden = !k;
      document.getElementById('dsum').textContent = `${firstName(other.name)} bekommt ${euro(b.deposit - k)} zurück${k ? `, ${euro(k)} behältst du ein` : ''}.`;
    };
    const $ok = document.getElementById('dok2');
    $ok.onclick = async (e) => {
      e.preventDefault();
      const payload = { id, step };
      if ($k) { payload.kept = Math.round(+$k.value || 0); payload.reason = document.getElementById('dr').value.trim(); }
      if (step === 'widerspruch') payload.note = document.getElementById('dn').value.trim();
      $ok.disabled = true;
      const err = await S.act('deposit', payload);
      if (err) { document.getElementById('derr').textContent = err; $ok.disabled = false; return; }
      dlg.close();
      toast({ erhalten: 'Kaution als erhalten vermerkt', zurueck: 'Rückgabe der Kaution vermerkt', widerspruch: 'Widerspruch ist beim Toolloop-Team' }[step]);
      render();
    };
    dlg.showModal();
  }

  // Verlust, Diebstahl, Nichtrückgabe melden (S3, E15)
  function openLoss(id) {
    const b = S.booking(id), t = S.tool(b.toolId), asOwner = b.ownerId === S.me().id;
    const other = S.user(asOwner ? b.renterId : b.ownerId);
    const dlg = document.getElementById('dlg');
    dlg.setAttribute('aria-label', asOwner ? 'Nichtrückgabe melden' : 'Verlust oder Diebstahl melden');
    dlg.innerHTML = `<form method="dialog">
      <h2>${asOwner ? 'Werkzeug kommt nicht zurück' : 'Verloren oder gestohlen'}</h2>
      <p class="hint">${esc(t.title)} · Rückgabe ${S.isLate(b) ? 'war' : 'ist'} am ${fmtDate(b.end)}</p>
      ${asOwner ? `<p>Schreib ${esc(firstName(other.name))} zuerst im Chat. Kommt keine Antwort, melde es hier.</p>`
        : `<fieldset class="field"><legend>Was ist passiert?</legend><div class="seg"><input type="radio" name="lk" id="lk-g" value="gestohlen" checked><label for="lk-g">Gestohlen</label><input type="radio" name="lk" id="lk-v" value="verloren"><label for="lk-v">Verloren</label></div></fieldset>`}
      <div class="field"><label for="ln">${asOwner ? 'Was ist bisher passiert?' : 'Wann und wo?'}</label><textarea id="ln" maxlength="500" placeholder="${asOwner ? 'z. B. seit drei Tagen keine Antwort im Chat' : 'z. B. aus dem Auto in der Tiefgarage, gestern Abend'}"></textarea></div>
      <div class="field"><label for="lp">Aktenzeichen der Polizei <span class="hint">(${asOwner ? 'falls du Anzeige erstattet hast' : 'bei Diebstahl bitte anzeigen'})</span></label><input type="text" id="lp" maxlength="40"></div>
      <p class="hint">${asOwner
        ? `Danach ist das Werkzeug gesperrt, spätere Mieten werden kostenlos storniert. ${esc(firstName(other.name))} kann nichts Neues mieten, bis der Fall geklärt ist. Das Toolloop-Team prüft und kann das Konto sperren. ${b.deposit ? 'Die Kaution kannst du einbehalten.' : ''}`
        : `Danach ist das Werkzeug gesperrt, spätere Mieten werden kostenlos storniert. Nach dem Mietvertrag haftest du bis zum Zeitwert, soweit du den Verlust zu vertreten hast. ${b.deposit ? 'Die Kaution kann dafür einbehalten werden.' : ''} Eine Versicherung gibt es in der Testphase nicht.`}</p>
      <p class="err" id="lerr2" role="alert"></p>
      <div class="row-btns"><button class="btn btn-ghost" value="cancel" formnovalidate>Abbrechen</button><button class="btn btn-dark" style="flex:1" value="ok" id="lok">Melden</button></div>
    </form>`;
    const $ok = document.getElementById('lok');
    $ok.onclick = async (e) => {
      e.preventDefault();
      const kind = asOwner ? 'nicht_zurueck' : dlg.querySelector('input[name=lk]:checked').value;
      const note = document.getElementById('ln').value.trim();
      if (note.length < 5) { document.getElementById('lerr2').textContent = 'Beschreib kurz, was passiert ist.'; return; }
      $ok.disabled = true;
      const err = await S.act('reportLoss', { id, kind, note, policeRef: document.getElementById('lp').value.trim() });
      if (err) { document.getElementById('lerr2').textContent = err; $ok.disabled = false; return; }
      dlg.close();
      toast('Gemeldet. Das Werkzeug ist gesperrt, das Toolloop-Team ist informiert.');
      render();
    };
    dlg.showModal();
  }

  function openReview(bookingId) {
    const b = S.booking(bookingId);
    const isRenter = b.renterId === S.me().id;
    const other = S.user(isRenter ? b.ownerId : b.renterId);
    const t = S.tool(b.toolId);
    const dlg = document.getElementById('dlg');
    dlg.innerHTML = `<form method="dialog">
      <h2>Wie lief es mit ${esc(other.name)}?</h2>
      <p class="hint">${esc(t.title)} · ${fmtDate(b.start)} – ${fmtDate(b.end)}</p>
      <fieldset class="field"><legend>Sterne</legend>
        <div class="star-input">${[1, 2, 3, 4, 5].map((n) => `<input type="radio" name="st" id="st${n}" value="${n}"><label for="st${n}" aria-label="${n} von 5 Sternen">${star(34)}</label>`).join('')}</div>
        <span class="err" id="st-err"></span></fieldset>
      <div class="field"><label for="rt">Kurzer Kommentar <span class="hint">(optional)</span></label>
        <textarea id="rt" maxlength="300" placeholder="${isRenter ? 'Zustand, Übergabe, Kontakt' : 'Pünktlich, sorgfältig?'}"></textarea></div>
      <div class="row-btns"><button class="btn btn-ghost" value="cancel" formnovalidate>Abbrechen</button><button class="btn btn-primary" style="flex:1" value="ok" id="rok">Bewertung abgeben</button></div>
    </form>`;
    const paintStars = () => {
      const v = +(dlg.querySelector('input[name=st]:checked') || {}).value || 0;
      dlg.querySelectorAll('.star-input label').forEach((l, i) => l.classList.toggle('on', i < v));
    };
    dlg.querySelectorAll('input[name=st]').forEach((r) => { r.onchange = paintStars; });
    document.getElementById('rok').onclick = (e) => {
      const sel = dlg.querySelector('input[name=st]:checked');
      if (!sel) { e.preventDefault(); document.getElementById('st-err').textContent = 'Bitte wähle 1 bis 5 Sterne.'; return; }
      S.addReview(bookingId, +sel.value, document.getElementById('rt').value.trim());
      toast('Danke für deine Bewertung');
      setTimeout(render, 0);
    };
    dlg.showModal();
  }

  // ---------- Profil ----------
  function screenProfile(id) {
    const meId = S.me().id;
    const u = S.user(id || meId);
    if (!u) return notFound();
    const own = u.id === meId;
    const r = S.ratingFor(u.id);
    const tools = S.db.tools.filter((t) => t.ownerId === u.id && !t.deletedAt && (own || !t.paused));
    const rentals = S.db.bookings.filter((b) => b.ownerId === u.id && b.status === 'abgeschlossen').length;
    const favs = own ? S.favorites().length : 0;

    $app.innerHTML = `
      <div class="screen">
        ${own ? '' : `<div class="backbar"><button class="icon-btn" id="back" aria-label="Zurück">${icon('back')}</button></div>`}
        <div class="profile-head">
          <div class="avatar lg">${initials(u.name)}</div>
          <div><h1>${esc(u.name)}</h1>
            <div class="meta">${esc(u.district)} · dabei seit ${fmtDate(u.memberSince, { month: 'long', year: 'numeric' })}</div></div>
        </div>
        <dl class="profile-stats">
          <div><dt>${r.count ? plural(r.count, 'Bewertung', 'Bewertungen') : 'Bewertungen'}</dt><dd>${r.count ? `${star(16)}${dec(r.avg)}` : '–'}</dd></div>
          <div><dt>${tools.length === 1 ? 'Inserat' : 'Inserate'}</dt><dd>${tools.length}</dd></div>
          <div><dt>vermietet</dt><dd>${rentals}×</dd></div>
        </dl>
        ${own ? `<a class="list-link" href="#gemerkt">${icon('heart', 20)}<span>Gemerkt</span><span class="meta">${favs}</span>${icon('next', 18)}</a>
        <a class="list-link" href="#hilfe">${icon('help', 20)}<span>So funktioniert Toolloop</span>${icon('next', 18)}</a>` : ''}
        <section class="ad-section"><h2>${own ? 'Deine Inserate' : 'Inserate von ' + esc(firstName(u.name))}</h2>
        ${tools.length ? `<div class="grid">${tools.map((t) => itemCard(t)).join('')}</div>`
          : `<div class="empty"><p>${own ? 'Du hast noch nichts eingestellt.' : 'Keine Inserate.'}</p>${own ? '<a class="btn btn-dark btn-sm" href="#einstellen">Werkzeug einstellen</a>' : ''}</div>`}</section>
        <section class="ad-section"><h2>Bewertungen</h2>
          ${r.count ? r.list.slice().reverse().slice(0, 8).map(reviewHTML).join('') : '<p class="hint">Noch keine Bewertungen.</p>'}</section>
        ${own && S.isReal() ? `
        <section class="ad-section">
          <dl class="account-box">
            <div><dt>E-Mail</dt><dd>${esc(acct().email || '')} · ${acct().emailConfirmed ? 'bestätigt' : (acct().verified ? 'nicht bestätigt (Testbetrieb ohne Mailversand)' : '<b>noch nicht bestätigt</b>')}</dd></div>
            <div><dt>Name im Mietvertrag</dt><dd>${esc(acct().fullName || '–')}</dd></div>
            <div><dt>Standort</dt><dd>${esc(u.district)} · ${u.locSource === 'gps' ? 'ungefähr, aus deinem Browser' : 'gewählter Stadtteil'} <button class="link" id="locprof">${u.locSource === 'gps' ? 'aktualisieren' : 'Standort verwenden'}</button></dd></div>
          </dl>
          ${verifyBanner()}
          <a class="list-link" href="#passwort">${icon('key', 20)}<span>Passwort ändern</span>${icon('next', 18)}</a>
          <p class="hint">Toolloop ist in der Testphase. <a href="#rechtliches">Nutzungsbedingungen, Datenschutz, Impressum</a></p>
          <div class="booking-actions"><button class="btn btn-ghost btn-sm" id="out">Abmelden</button></div>
        </section>` : own ? `
        <section class="demo-box">
          <h2>Prototyp</h2>
          <p class="hint">Alle Personen, Inserate, Nachrichten, Buchungen und Bewertungen sind Testdaten aus dem Generator. ${S.mode === 'server' ? 'Gespeichert wird auf dem Server, alle sehen denselben Stand.' : 'Gespeichert wird nur in diesem Browser.'}</p>
          <div class="field"><label for="who">Ansehen als</label>
            <select id="who">${S.db.users.map((x) => `<option value="${x.id}" ${x.id === meId ? 'selected' : ''}>${esc(x.name)} · ${esc(x.district)}</option>`).join('')}</select></div>
          <p class="hint">${S.mode === 'server' ? 'Der Server zeichnet alle App-Ereignisse auf (Suche, Aufrufe, Merken, Nachrichten, Anfragen, Statuswechsel, Bewertungen).' : `Bisher ${S.db.events.length} App-Ereignisse aufgezeichnet (Suche, Aufrufe, Merken, Nachrichten, Anfragen, Bewertungen).`}</p>
          <div class="booking-actions">
            ${S.mode === 'server' ? '<a class="btn btn-dark btn-sm" href="/api/export" target="_blank" rel="noopener">Gesamtexport (JSON)</a>' : '<button class="btn btn-dark btn-sm" id="exp">Daten als JSON kopieren</button>'}
            <button class="btn btn-ghost btn-sm" id="rst">Testdaten zurücksetzen</button>
            ${S.mode === 'server' ? '<button class="btn btn-ghost btn-sm" id="out">Abmelden</button>' : ''}
          </div>
        </section>` : ''}
      </div>`;

    const b = document.getElementById('back');
    if (b) b.onclick = back('#suche');
    if (!own) return;
    const $out0 = document.getElementById('out');
    const $lp = document.getElementById('locprof');
    if ($lp) $lp.onclick = async () => { if (await useMyLocation()) render(); };
    if (S.isReal()) { if ($out0) $out0.onclick = () => { S.logout(); go('#start'); }; return; }
    document.getElementById('who').onchange = (e) => {
      S.setCurrentUser(e.target.value);
      toast('Du siehst die App jetzt als ' + S.me().name);
      render();
    };
    const $out = document.getElementById('out');
    if ($out) $out.onclick = () => { S.logout(); go('#start'); };
    const $exp = document.getElementById('exp');
    if ($exp) $exp.onclick = async () => {
      const json = S.exportJSON();
      try {
        await navigator.clipboard.writeText(json);
        toast('JSON kopiert (' + Math.round(json.length / 1024) + ' KB). In eine .json-Datei einfügen.');
      } catch (e) {
        toast('Kopieren nicht erlaubt. Bitte im Browser die Zwischenablage freigeben.');
      }
    };
    document.getElementById('rst').onclick = () => {
      const dlg = document.getElementById('dlg');
      dlg.innerHTML = `<form method="dialog">
        <h2>Testdaten zurücksetzen?</h2>
        <p>${S.mode === 'server' ? 'Alle Änderungen auf dem Server gehen verloren, auch die der anderen. Die Ausgangsdaten werden neu erzeugt.' : 'Deine Anfragen, Inserate, Nachrichten und Bewertungen in diesem Browser gehen verloren. Die Ausgangsdaten werden neu erzeugt.'}</p>
        <div class="row-btns"><button class="btn btn-ghost" value="cancel">Abbrechen</button><button class="btn btn-dark" style="flex:1" value="ok" id="rstok">Zurücksetzen</button></div>
      </form>`;
      document.getElementById('rstok').onclick = () => {
        S.reset();
        toast('Testdaten zurückgesetzt');
        setTimeout(render, 0);
      };
      dlg.showModal();
    };
  }

  // ---------- Konto: E-Mail bestätigen, Passwort vergessen (M3, M4) ----------
  function verifyBanner() {
    if (!S.isReal() || acct().verified) return '';
    const sim = acct().mailMode === 'simuliert';
    return `<div class="verify-banner" role="status">${icon('mail', 22)}<div>
      <b>Bitte bestätige deine E-Mail-Adresse.</b>
      <span>Wir haben einen Link an ${esc(acct().email)} geschickt. Erst danach kannst du anfragen, einstellen und Nachrichten schreiben.${sim ? ' <i>Testbetrieb: Der Mailversand ist noch nicht eingerichtet. Die Mail steht im Entwicklerbereich unter /admin.</i>' : ''}</span>
      <button class="btn btn-ghost btn-sm" data-resend>Link noch einmal senden</button></div></div>`;
  }
  $app.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-resend]');
    if (!b) return;
    b.disabled = true;
    const r = await S.account('resend');
    toast(r.error || 'Link ist unterwegs. Schau auch im Spam-Ordner nach.');
    setTimeout(() => { b.disabled = false; }, 60000);
  });

  async function screenVerify(token) {
    $app.innerHTML = `<div class="screen login"><div class="backbar"><h1>E-Mail bestätigen</h1></div><p class="hint">Einen Moment …</p></div>`;
    const r = await S.account('verify', { token: token || '' });
    const loggedIn = S.mode === 'server';
    $app.innerHTML = `<div class="screen login">
      <div class="backbar"><h1>${r.error ? 'Das hat nicht geklappt' : 'E-Mail bestätigt'}</h1></div>
      <div class="result-box ${r.error ? 'bad' : 'good'}">${icon(r.error ? 'alert' : 'mail', 28)}<p>${r.error ? esc(r.error) : `Danke, ${esc(r.data.name)}! Deine Adresse ist bestätigt. Du kannst jetzt Werkzeug anfragen, einstellen und Nachrichten schreiben.`}</p></div>
      <a class="btn btn-primary btn-block" href="${loggedIn ? '#start' : '#anmelden'}">${loggedIn ? 'Zur Startseite' : 'Anmelden'}</a></div>`;
    if (!r.error) S.log('app_opened', { mode: 'verified' });
  }

  function screenPassword(token) {
    const loggedIn = S.mode === 'server';
    if (!token) {
      $app.innerHTML = `<div class="screen login">
        <div class="backbar"><a class="icon-btn" href="${loggedIn ? '#profil' : '#anmelden'}" aria-label="Zurück">${icon('back')}</a><h1>${loggedIn ? 'Passwort ändern' : 'Passwort vergessen'}</h1></div>
        <p class="hint">Wir schicken dir einen Link, mit dem du ein neues Passwort festlegst. Er gilt zwei Stunden.</p>
        <form class="auth-form" id="pf" novalidate>
          ${authField('pe', 'E-Mail', 'email', `autocomplete="email" value="${esc(acct().email || '')}"`)}
          <p class="err" id="perr" role="alert"></p>
          <button class="btn btn-primary btn-block" id="pbtn">Link schicken</button>
        </form></div>`;
      document.getElementById('pf').onsubmit = async (e) => {
        e.preventDefault();
        const email = document.getElementById('pe').value.trim();
        if (!/^\S+@\S+\.\S+$/.test(email)) { document.getElementById('perr').textContent = 'Bitte gib deine E-Mail-Adresse an.'; return; }
        document.getElementById('pbtn').disabled = true;
        const r = await S.account('forgot', { email });
        if (r.error) { document.getElementById('perr').textContent = r.error; document.getElementById('pbtn').disabled = false; return; }
        $app.querySelector('.auth-form').outerHTML = `<div class="result-box good">${icon('mail', 28)}<p>Wenn es zu ${esc(email)} ein Konto gibt, ist der Link unterwegs. Schau auch im Spam-Ordner nach.</p></div>`;
      };
      return;
    }
    $app.innerHTML = `<div class="screen login">
      <div class="backbar"><h1>Neues Passwort</h1></div>
      <form class="auth-form" id="nf" novalidate>
        ${authField('np', 'Neues Passwort <span class="hint">(mindestens 8 Zeichen)</span>', 'password', 'autocomplete="new-password" minlength="8"')}
        ${authField('np2', 'Noch einmal', 'password', 'autocomplete="new-password"')}
        <p class="err" id="nerr" role="alert"></p>
        <button class="btn btn-primary btn-block" id="nbtn">Passwort speichern</button>
      </form></div>`;
    document.getElementById('nf').onsubmit = async (e) => {
      e.preventDefault();
      const pw = document.getElementById('np').value, $err = document.getElementById('nerr');
      if (pw.length < 8) { $err.textContent = 'Das Passwort braucht mindestens 8 Zeichen.'; return; }
      if (pw !== document.getElementById('np2').value) { $err.textContent = 'Die beiden Passwörter sind nicht gleich.'; return; }
      document.getElementById('nbtn').disabled = true;
      const r = await S.account('reset', { token, password: pw });
      if (r.error) { $err.textContent = r.error; document.getElementById('nbtn').disabled = false; return; }
      toast('Neues Passwort gespeichert. Du bist angemeldet.');
      go('#start');
    };
  }

  // ---------- Mietvertrag (V4, E16) ----------
  async function screenContract(id) {
    const b = S.booking(id);
    $app.innerHTML = `<div class="screen contract"><div class="backbar"><a class="icon-btn" href="#buchungen-${b && b.ownerId === S.me().id ? 'vermieten' : 'mieten'}" aria-label="Zurück">${icon('back')}</a><h1>Mietvertrag</h1></div><p class="hint">Lade den Vertrag …</p></div>`;
    const r = await S.contract(id);
    if (currentRoute !== 'vertrag') return;
    if (r.error) { $app.querySelector('.hint').textContent = r.error; return; }
    const c = r.data;
    const when = (x) => (x ? new Date(x.at).toLocaleString('de-DE', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : null);
    const blocks = c.text.split('\n\n');
    $app.querySelector('.contract').innerHTML = `
      <div class="backbar no-print"><a class="icon-btn" href="#buchungen-${b && b.ownerId === S.me().id ? 'vermieten' : 'mieten'}" aria-label="Zurück">${icon('back')}</a><h1>Mietvertrag</h1>
        <button class="btn btn-ghost btn-sm" id="print">Drucken oder als PDF</button></div>
      ${c.draft ? '<p class="draft no-print">Noch nicht zugestimmt: So sieht der Vertrag aus, wenn der Vermieter die Anfrage bestätigt.</p>' : ''}
      <article class="contract-doc">
        <h2>${esc(blocks[0])}</h2>
        <p class="contract-sub">${esc(blocks[1]).replace(/\n/g, '<br>')}</p>
        ${blocks.slice(2).map((p) => { const [h, ...rest] = p.split('\n'); return `<section><h3>${esc(h)}</h3><p>${esc(rest.join('\n')).replace(/\n/g, '<br>')}</p></section>`; }).join('')}
        ${c.addenda.length ? `<section><h3>Nachträge</h3>${c.addenda.map((a) => `<p>${esc(a.text)} (${when(a)})</p>`).join('')}</section>` : ''}
        <section class="contract-sign"><h3>Zustimmung in der App</h3>
          <dl><div><dt>Vermieter</dt><dd>${c.owner ? 'zugestimmt am ' + when(c.owner) : 'noch nicht zugestimmt'}</dd></div>
          <div><dt>Mieter</dt><dd>${c.renter ? 'zugestimmt am ' + when(c.renter) : 'noch nicht zugestimmt'}</dd></div></dl>
          <p class="hint">Prüfsumme dieser Fassung: <code>${esc(c.hash.slice(0, 16))}</code></p></section>
      </article>`;
    document.getElementById('print').onclick = () => window.print();
  }

  // ---------- Startseite nach der Anmeldung (I4) ----------
  const ACTIVE = ['angefragt', 'bestaetigt', 'uebergabe', 'laeuft', 'rueckgabe', 'schaden', 'streitfall'];
  function screenHome() {
    const me = S.me();
    const td = todos();
    const mine = S.db.bookings.filter((b) => (b.renterId === me.id || b.ownerId === me.id) && ACTIVE.includes(b.status))
      .sort((a, b) => a.start.localeCompare(b.start));
    const everBooked = S.db.bookings.some((b) => b.renterId === me.id || b.ownerId === me.id);
    const ownTools = S.db.tools.filter((t) => t.ownerId === me.id && !t.deletedAt).length;
    const near = S.search({ query: '', category: '', radius: 5 }).filter(({ tool: t }) => t.ownerId !== me.id).slice(0, 8);
    const hour = new Date().getHours();
    const hello = hour < 11 ? 'Guten Morgen' : hour < 18 ? 'Hallo' : 'Guten Abend';

    const todoText = [
      td.owner ? `${plural(td.owner, 'Anfrage oder Rückgabe', 'Anfragen oder Rückgaben')} als Vermieter` : '',
      td.renter ? `${plural(td.renter, 'Übergabe', 'Übergaben')} zu bestätigen` : '',
    ].filter(Boolean).join(' · ');

    const bookingRow = (b) => {
      const t = S.tool(b.toolId), asOwner = b.ownerId === me.id, late = S.isLate(b);
      const other = S.user(asOwner ? b.renterId : b.ownerId);
      return `<a class="home-booking" href="#buchungen-${asOwner ? 'vermieten' : 'mieten'}">
        ${photoHTML(t, 'thumb')}
        <span class="hb-text"><b>${esc(t.title)}</b>
          <span class="meta">${asOwner ? 'an' : 'von'} ${esc(firstName(other.name))} · ${fmtDate(b.start)} – ${fmtDate(b.end)}</span></span>
        <span class="status ${late ? 'verspaetet' : b.status}">${late ? 'Verspätet' : STATUS_LABEL[b.status]}</span></a>`;
    };

    $app.innerHTML = `
      <div class="feed-head home-head">
        <div class="topbar">
          <a class="brand" href="#start">${LOGO}<span class="brand-word">Tool<span>loop</span></span></a>
          <a class="pill-loc" href="#profil">${icon('pin', 18)}${esc(me.district)}</a>
        </div>
      </div>
      <div class="screen home">
        <section class="home-hero">
          <h1>${hello}, ${esc(firstName(me.name))}.</h1>
          <p>Was brauchst du heute?</p>
          <form class="searchfield" role="search" id="hsf">
            ${icon('search')}
            <input type="search" id="hq" placeholder="Bohrmaschine, Leiter, Hochdruckreiniger …" aria-label="Werkzeug suchen" autocomplete="off">
          </form>
        </section>

        ${verifyBanner()}
        ${td.all ? `<a class="home-todo" href="#buchungen-${td.owner || !td.renter ? 'vermieten' : 'mieten'}">
          <span class="ht-no">${td.all}</span><span><b>${td.all === 1 ? 'Eine Sache wartet auf dich' : td.all + ' Dinge warten auf dich'}</b><span class="meta">${todoText}</span></span>${icon('next', 18)}</a>` : ''}

        <div class="home-actions">
          <a class="home-action" href="#suche">${icon('search', 26)}<b>Werkzeug finden</b><span>Im Umkreis mieten, ab ein paar Euro am Tag</span></a>
          <a class="home-action dark" href="#einstellen">${icon('plus', 26)}<b>Werkzeug anbieten</b><span>${ownTools ? `Du hast ${plural(ownTools, 'Inserat', 'Inserate')}. Noch eins?` : 'Verdien mit dem, was im Keller liegt'}</span></a>
        </div>

        <section class="ad-section"><h2>Kategorien</h2>
          <div class="home-cats">${CATEGORIES.map((c) => `<button class="home-cat" data-hcat="${esc(c)}">${catIcon(c, 26)}<span>${esc(c)}</span></button>`).join('')}</div>
        </section>

        ${mine.length ? `<section class="ad-section"><div class="sec-head"><h2>Deine laufenden Buchungen</h2><a href="#buchungen-${td.owner || !mine.some((b) => b.renterId === me.id) ? 'vermieten' : 'mieten'}">Alle</a></div>
          <div class="home-bookings">${mine.slice(0, 4).map(bookingRow).join('')}</div></section>` : ''}

        ${near.length ? `<section class="ad-section"><div class="sec-head"><h2>In deiner Nähe</h2><a href="#suche">Alle ansehen</a></div>
          <div class="hscroll">${near.map(({ tool: t, dist }) => itemCard(t, dist)).join('')}</div></section>` : ''}

        ${everBooked ? `<a class="list-link" href="#hilfe">${icon('help', 20)}<span>So funktioniert Toolloop</span>${icon('next', 18)}</a>`
          : `<section class="home-first">
          <h2>Neu hier? So geht's</h2>
          <ol class="mini-steps">
            <li><b>Finden.</b> Such im Umkreis und schau dir Zustand, Preis und Bewertungen an.</li>
            <li><b>Anfragen.</b> Wähl die Tage. Der Vermieter sagt zu, ihr klärt den Rest im Chat.</li>
            <li><b>Abholen.</b> Fotos vom Zustand machen, vor Ort bezahlen, pünktlich zurückbringen.</li>
          </ol>
          <a class="btn btn-dark btn-sm" href="#hilfe">Ganze Anleitung lesen</a>
        </section>`}
        <p class="home-foot">Toolloop ist in der Testphase: keine Gebühr und keine Versicherung. Eine Kaution geht direkt an den Vermieter. <a href="#hilfe-fragen">Häufige Fragen</a> · <a href="#rechtliches">Rechtliches</a></p>
      </div>`;

    document.getElementById('hsf').onsubmit = (e) => {
      e.preventDefault();
      searchState.query = document.getElementById('hq').value.trim();
      searchState.category = '';
      go('#suche');
    };
    $app.querySelectorAll('[data-hcat]').forEach((b) => {
      b.onclick = () => { searchState.category = b.dataset.hcat; searchState.query = ''; go('#suche'); };
    });
  }

  // ---------- Anleitung: So funktioniert Toolloop (I5) ----------
  function screenHelp(section) {
    const loggedOut = S.mode === 'login';
    (loggedOut ? S.track : S.log)('help_viewed', { section: section || '' });
    const fee = euro(CFG.protectionFee);
    const late = dec(S.LATE_FEE_FACTOR || 1.5).replace(',0', '');
    const steps = (list) => `<ol class="guide-steps">${list.map(([h, p]) => `<li><b>${h}</b><p>${p}</p></li>`).join('')}</ol>`;
    const faq = (q, a) => `<details class="faq"><summary>${q}</summary><p>${a}</p></details>`;
    const flow = [
      ['Angefragt', 'Der Mieter hat Tage gewählt und angefragt.', 'Vermieter: bestätigen und dem Mietvertrag zustimmen, oder ablehnen. Mieter: kann die Anfrage zurückziehen.'],
      ['Bestätigt', 'Die Miete steht. Ihr verabredet die Übergabe im Chat.', 'Vermieter: bei der Übergabe den Zustand fotografieren.'],
      ['Übergabe', 'Die Übergabe-Fotos liegen vor.', 'Mieter: Fotos prüfen, dem Mietvertrag zustimmen und die Übergabe bestätigen. Geld und Kaution gehen direkt an den Vermieter.'],
      ['Läuft', 'Das Werkzeug ist beim Mieter.', 'Mieter: zurückbringen und den Zustand fotografieren, bei Bedarf verlängern oder einen Defekt melden.'],
      ['Rückgabe', 'Die Rückgabe-Fotos liegen vor.', 'Vermieter: mit der Übergabe vergleichen und bestätigen oder einen Schaden melden.'],
      ['Abgeschlossen', 'Die Miete ist vorbei.', 'Vermieter: Kaution zurückgeben. Beide: sich gegenseitig bewerten.'],
    ];

    $app.innerHTML = `<div class="screen guide">
      <div class="backbar"><a class="icon-btn" href="#start" aria-label="Zurück zur Startseite">${icon('back')}</a><h1>So funktioniert Toolloop</h1></div>
      <p class="guide-lead">Toolloop bringt Nachbarn zusammen: Wer ein Werkzeug nur kurz braucht, mietet es von jemandem aus dem Stadtteil, statt es zu kaufen. Wer eins im Keller hat, verdient damit ein paar Euro.</p>
      <nav class="guide-toc" aria-label="Inhalt">
        <a href="#hilfe-mieten">Mieten</a><a href="#hilfe-vermieten">Vermieten</a><a href="#hilfe-ablauf">Ablauf</a><a href="#hilfe-probleme">Wenn etwas schiefgeht</a><a href="#hilfe-vertrauen">Vertrauen</a><a href="#hilfe-fragen">Fragen</a>
      </nav>

      <section id="g-mieten" class="guide-sec"><h2>${icon('search', 20)} Werkzeug mieten</h2>
        ${steps([
          ['Suchen', 'Gib ein, was du brauchst, oder wähl eine Kategorie. Den Umkreis stellst du zwischen 1 und 15 km ein; über das Kartensymbol siehst du die Treffer auf der Karte.'],
          ['Inserat ansehen', 'Fotos, Zustand, Preis pro Tag und die Bewertungen des Vermieters. Mit dem Herz merkst du dir ein Werkzeug für später.'],
          ['Mieten anfragen', 'Tipp erst den Start-, dann den Endtag an. Durchgestrichene Tage sind belegt, markierte Tage sind Puffer zwischen zwei Mieten. Dann wählst du, ob du Schutz bei Schäden möchtest (siehe Fragen), und schickst die Anfrage ab.'],
          ['Auf die Zusage warten', 'Der Vermieter bestätigt oder lehnt ab. Fragen klärt ihr im Chat, zum Beispiel wann und wo ihr euch trefft.'],
          ['Abholen und bezahlen', 'Bei der Übergabe fotografiert der Vermieter den Zustand. Du prüfst die Fotos in der App, stimmst dem Mietvertrag zu und bestätigst. Bezahlt wird direkt an den Vermieter, bar oder per PayPal. Hat er eine Kaution festgelegt, gibst du sie ihm dabei.'],
          ['Zurückbringen', 'Am letzten Tag bringst du das Werkzeug zurück und fotografierst den Zustand. Der Vermieter bestätigt die Rückgabe und gibt dir die Kaution zurück. Danach bewertet ihr euch gegenseitig.'],
        ])}
      </section>

      <section id="g-vermieten" class="guide-sec"><h2>${icon('plus', 20)} Werkzeug vermieten</h2>
        ${steps([
          ['Einstellen', 'Tipp auf „Einstellen“: bis zu vier Fotos, Titel, Kategorie, Zustand, Preis pro Tag und eine kurze Beschreibung. Leg fest, wie viele Tage Puffer du zwischen zwei Mieten brauchst (0 bis 3, Standard 1), und ob du eine Kaution willst.'],
          ['Anfragen beantworten', 'Neue Anfragen siehst du unter „Buchungen“ im Reiter „Ich vermiete“ und als Zahl in der Menüleiste; mit bestätigter E-Mail bekommst du auch eine Mail. Mit der Zusage stimmst du dem Mietvertrag zu.'],
          ['Übergeben', 'Fotografier bei der Übergabe den Zustand. Ohne Foto geht es nicht, denn die Fotos klären später, ob ein Schaden schon da war.'],
          ['Geld und Kaution bestätigen', 'Hast du das Geld bekommen, tipp auf „Geld erhalten“ und wähl bar, PayPal oder anders. Die Kaution vermerkst du mit „Kaution erhalten“.'],
          ['Rückgabe prüfen', 'Vergleich die Rückgabe-Fotos mit denen der Übergabe. Passt alles, bestätigst du die Rückgabe und gibst die Kaution zurück. Sonst meldest du einen Schaden und behältst bei Bedarf einen Teil der Kaution ein, mit Grund.'],
        ])}
      </section>

      <section id="g-ablauf" class="guide-sec"><h2>${icon('cal', 20)} Ablauf einer Buchung</h2>
        <p class="hint">Unter „Buchungen“ zeigt jede Buchung ihren Schritt und wer gerade dran ist.</p>
        <ol class="guide-flow">${flow.map(([st, what, who], i) => `<li><span class="gf-no">${i + 1}</span><div><b>${st}</b><p>${what}</p><p class="gf-who">${who}</p></div></li>`).join('')}</ol>
      </section>

      <section id="g-probleme" class="guide-sec"><h2>${icon('shield', 20)} Wenn etwas schiefgeht</h2>
        <div class="guide-cards">
          <div><h3>Du brauchst es länger</h3><p>Tipp bei der laufenden Miete auf „Verlängern“. Das geht bis zur nächsten Miete inklusive Puffertag, höchstens 14 Tage.</p></div>
          <div><h3>Es kommt zu spät zurück</h3><p>Die Buchung wird als „Verspätet“ markiert. Die App zeigt eine Verspätungsgebühr von ${late} × Tagespreis je Tag an. Der Puffertag hält die nächste Miete frei.</p></div>
          <div><h3>Es geht kaputt, ohne dass du etwas dafür kannst</h3><p>Tipp als Mieter auf „Defekt melden“ und mach ein Foto. Erkennt der Vermieter den Defekt an, bekommst du die nicht genutzten Tage zurück.</p></div>
          <div><h3>Es kommt beschädigt zurück</h3><p>Tipp als Vermieter auf „Schaden melden“, mach Fotos und nenn den Betrag. Der Mieter kann widersprechen; dann sieht sich das Toolloop-Team Fotos und Chat an.</p></div>
          <div><h3>Es wurde gestohlen oder ist verloren</h3><p>Tipp als Mieter auf „Verloren oder gestohlen“. Zeig einen Diebstahl bei der Polizei an und trag das Aktenzeichen ein. Nach dem Mietvertrag haftest du bis zum Zeitwert, soweit du den Verlust zu vertreten hast; die Kaution kann dafür einbehalten werden.</p></div>
          <div><h3>Es kommt einfach nicht zurück</h3><p>Ist die Rückgabe überfällig und es kommt keine Antwort im Chat, tipp als Vermieter auf „Nicht zurückgegeben“. Der Mieter kann dann nichts Neues mieten, das Toolloop-Team prüft und kann sein Konto sperren.</p></div>
          <div><h3>Die Kaution wird einbehalten</h3><p>Der Vermieter muss einen Grund nennen. Bist du nicht einverstanden, tipp auf „Einbehalt widersprechen“. Das Toolloop-Team sieht sich Fotos, Chat und Mietvertrag an und schreibt euch.</p></div>
          <div><h3>Das Werkzeug wird gesperrt</h3><p>Nach einer Schadensmeldung ist das Werkzeug gesperrt, bis der Vermieter es wieder freigibt. Spätere Mieten werden kostenlos storniert, und die App schlägt ähnliche Werkzeuge in der Nähe vor.</p></div>
        </div>
        <p class="guide-note"><b>Testphase:</b> Es gibt noch keine Versicherung. Einen Schaden, Verlust oder eine Verspätungsgebühr klärt ihr nach dem Mietvertrag miteinander, auch über die Kaution. Toolloop hält kein Geld.</p>
      </section>

      <section id="g-vertrauen" class="guide-sec"><h2>${icon('user', 20)} Vertrauen und Sicherheit</h2>
        <ul class="guide-list">
          <li><b>Fotos bei Übergabe und Rückgabe</b> halten den Zustand fest. Beide Seiten bestätigen.</li>
          <li><b>Bewertungen</b> nach jeder Miete zeigen, auf wen Verlass ist.</li>
          <li><b>Deine Adresse bleibt privat.</b> Andere sehen nur deinen Stadtteil und eine auf einen halben Kilometer gerundete Entfernung. Auf der Karte ist die Lage verschoben.</li>
          <li><b>Der Chat</b> läuft in der App, pro Werkzeug und Person. Telefonnummern musst du nicht herausgeben.</li>
          <li><b>Bestätigte E-Mail:</b> Anfragen, Inserate und Nachrichten gehen erst nach der Bestätigung. So sind hinter den Konten echte Menschen.</li>
          <li><b>Mietvertrag:</b> Für jede Miete gibt es einen Vertrag zwischen euch beiden, dem ihr in der App zustimmt. Ihr könnt ihn jederzeit ansehen und als PDF speichern.</li>
          <li><b>Kaution:</b> Der Vermieter kann eine festlegen. Sie geht bei der Übergabe direkt an ihn und kommt nach der Rückgabe zurück.</li>
        </ul>
      </section>

      <section id="g-fragen" class="guide-sec"><h2>${icon('help', 20)} Häufige Fragen</h2>
        ${faq('Was kostet Toolloop?', 'In der Testphase nichts. Du zahlst nur den Mietpreis, den der Vermieter festlegt, und zwar direkt an ihn. Toolloop nimmt keine Gebühr.')}
        ${faq('Wie bezahle ich?', 'Bei der Übergabe direkt an den Vermieter, bar oder per PayPal. Die App zeigt dir den Betrag. Der Vermieter bestätigt in der App, dass das Geld angekommen ist.')}
        ${faq('Was ist die Kaution?', 'Ein Betrag, den der Vermieter je Werkzeug festlegen kann. Du gibst ihn bei der Übergabe direkt dem Vermieter, bar oder per PayPal, und bekommst ihn nach der Rückgabe zurück. Einbehalten darf er nur für einen Schaden, einen Verlust oder eine Verspätung, mit Grund. Toolloop hält das Geld nicht.')}
        ${faq('Gibt es einen Mietvertrag?', 'Ja. Für jede Miete erzeugt Toolloop einen Vertrag zwischen dir und deinem Gegenüber: Werkzeug, Zeitraum, Preis, Kaution, Pflichten, Haftung. Der Vermieter stimmt beim Bestätigen zu, der Mieter bei der Übergabe. Du findest ihn bei der Buchung unter „Mietvertrag“ und kannst ihn als PDF speichern. Der Text ist ein Entwurf für die Testphase.')}
        ${faq('Was passiert bei Diebstahl?', 'Melde ihn sofort in der App und bei der Polizei. Das Werkzeug wird gesperrt, spätere Mieten werden storniert. Wie viel Ersatz fällig ist, regelt der Mietvertrag: höchstens der Zeitwert, und nur, soweit der Mieter den Verlust zu vertreten hat. Eine Versicherung gibt es in der Testphase nicht.')}
        ${faq('Warum muss ich meine E-Mail bestätigen?', 'Damit hinter jedem Konto ein echter Mensch steht. Nach der Registrierung schicken wir dir einen Link. Bis du ihn geöffnet hast, kannst du dich umsehen, aber nichts anfragen, einstellen oder schreiben. Keine Mail bekommen? Schau im Spam-Ordner nach oder fordere auf der Startseite einen neuen Link an.')}
        ${faq('Ich habe mein Passwort vergessen.', 'Tipp bei der Anmeldung auf „Passwort vergessen?“. Wir schicken dir einen Link, der zwei Stunden gilt.')}
        ${faq('Was ist der „Schutz bei Schäden“?', `Bei der Anfrage wählst du „Ohne Schutz“ oder „Mit Schutz + ${fee}“. Der Schutz soll später Schäden am Werkzeug während der Miete abdecken. In der Testphase gibt es ihn noch nicht, und es wird nichts berechnet. Mit deiner Wahl hilfst du uns zu entscheiden, ob wir ihn anbieten.`)}
        ${faq('Kann ich eine Anfrage zurückziehen?', 'Ja, solange der Vermieter sie noch nicht bestätigt hat: unter „Buchungen“ auf „Zurückziehen“ tippen. Danach schreibst du dem Vermieter im Chat.')}
        ${faq('Was ist ein Puffertag?', 'Ein freier Tag zwischen zwei Mieten. Der Vermieter prüft und reinigt das Werkzeug, und kommt es einmal zu spät zurück, ist der nächste Mieter nicht betroffen. Im Kalender sind Puffertage markiert und nicht wählbar.')}
        ${faq('Warum muss ich Fotos machen?', 'Die Fotos bei Übergabe und Rückgabe zeigen, in welchem Zustand das Werkzeug war. Das schützt beide Seiten, wenn es später Streit über einen Schaden gibt.')}
        ${faq('Wer sieht meine Daten?', 'Andere sehen deinen Namen, wie du ihn angegeben hast, deinen Stadtteil, deine Inserate und Bewertungen. Deinen Vor- und Nachnamen sieht nur dein Gegenüber im Mietvertrag. E-Mail und Adresse sieht niemand. Mehr unter <a href="#rechtliches">Datenschutz</a>.')}
        ${faq('Was darf ich anbieten?', 'Werkzeug, das dir gehört und sicher funktioniert. Gibt es eine Bedienungsanleitung, leg sie bei.')}
        ${faq('Wie lösche ich mein Konto?', 'Schreib uns, dann löschen wir es. Nach dem Ende der Testphase löschen wir alle Konten. Kontakt im <a href="#rechtliches">Impressum</a>.')}
      </section>

      ${CFG.demoLogin && !S.isReal() ? `<section class="demo-box"><h2>Demo im Seminar</h2>
        <p class="hint">Alle Personen und Inserate sind Testdaten. Öffne die App in einem zweiten Fenster und melde dich dort als andere Person an. So siehst du Anfrage, Zusage, Übergabe und Nachrichten von beiden Seiten.</p>
        ${loggedOut ? '<div class="booking-actions"><a class="btn btn-dark btn-sm" href="#demo">Demo mit Testpersonen</a></div>' : ''}</section>` : ''}

      <div class="guide-end">
        ${loggedOut ? `<a class="btn btn-primary" href="#registrieren-mieten">Werkzeug finden</a><a class="btn btn-dark" href="#registrieren-vermieten">Werkzeug anbieten</a>`
          : `<a class="btn btn-primary" href="#suche">Werkzeug finden</a><a class="btn btn-dark" href="#einstellen">Werkzeug anbieten</a>`}
      </div>
    </div>`;

    if (section) {
      const el = document.getElementById('g-' + section);
      if (el) requestAnimationFrame(() => {
        const top = el.getBoundingClientRect().top + window.scrollY - (window.innerWidth >= 1024 ? 80 : 12);
        window.scrollTo(0, top);
        if (section === 'fragen') { const f = el.querySelector('details'); if (f) f.open = true; }
      });
    }
  }

  // ---------- Startseite (I1, MVP) ----------
  function screenStart() {
    S.track('landing_viewed', { ref: (document.referrer || '').split('/')[2] || '' });
    $app.innerHTML = `<div class="screen landing">
      <header class="landing-top"><span class="brand">${LOGO}<span class="brand-word">Tool<span>loop</span></span></span><a class="btn btn-ghost btn-sm" href="#anmelden">Anmelden</a></header>
      <section class="hero">
        <h1>Besorg's Dir beim Nachbarn.</h1>
        <p>Werkzeug für ein paar Euro am Tag mieten statt kaufen, von Leuten aus deinem Stadtteil. Oder das eigene vermieten, das sonst im Keller liegt.</p>
        <div class="hero-ctas">
          <a class="btn btn-primary" href="#registrieren-mieten" data-cta="mieten">Werkzeug finden</a>
          <a class="btn btn-dark" href="#registrieren-vermieten" data-cta="vermieten">Werkzeug anbieten</a>
        </div>
      </section>
      <section class="steps" aria-label="So funktioniert's">
        <div><span class="step-no">1</span><h2>Finden</h2><p>Such im Umkreis nach Bohrmaschine, Leiter oder Hochdruckreiniger und sieh Zustand, Preis und Bewertungen.</p></div>
        <div><span class="step-no">2</span><h2>Anfragen</h2><p>Wähl die Tage und schick eine Anfrage. Der Vermieter sagt zu oder ab, ihr schreibt im Chat.</p></div>
        <div><span class="step-no">3</span><h2>Abholen und zahlen</h2><p>Bei der Übergabe fotografiert ihr den Zustand. Bezahlt wird direkt vor Ort, bar oder per PayPal.</p></div>
      </section>
      <a class="list-link" href="#hilfe">${icon('help', 20)}<span>So funktioniert Toolloop</span>${icon('next', 18)}</a>
      <section class="landing-note">
        <h2>Testphase</h2>
        <p>Toolloop ist ein Projekt von Studierenden der DHBW Stuttgart und startet gerade im Testbetrieb. Es gibt noch keine Versicherung, und Toolloop nimmt keine Gebühr. Für jede Miete gibt es einen digitalen Mietvertrag; eine Kaution gibst du direkt dem Vermieter. Wir wollen herausfinden, ob Mieten beim Nachbarn für dich funktioniert.</p>
      </section>
      <footer class="landing-foot"><a href="#hilfe">Anleitung</a> · <a href="#rechtliches">Nutzungsbedingungen · Datenschutz · Impressum</a>${CFG.demoLogin ? ' · <a href="#demo">Demo mit Testpersonen</a>' : ''}</footer>
    </div>`;
    $app.querySelectorAll('[data-cta]').forEach((a) => { a.onclick = () => S.track('landing_cta', { cta: a.dataset.cta }); });
  }

  function authField(id, label, type, attrs) {
    return `<div class="field"><label for="${id}">${label}</label><input type="${type}" id="${id}" ${attrs || ''}></div>`;
  }

  function screenRegister(intent) {
    intent = intent === 'vermieten' ? 'vermieten' : 'mieten';
    S.track('signup_started', { intent });
    $app.innerHTML = `<div class="screen login">
      <div class="backbar"><a class="icon-btn" href="#start" aria-label="Zurück">${icon('back')}</a><h1>Konto anlegen</h1></div>
      <p class="hint">${intent === 'vermieten' ? 'Danach stellst du gleich dein erstes Werkzeug ein.' : 'Danach siehst du, was es in deiner Nähe gibt.'} Kostenlos, Toolloop nimmt in der Testphase keine Gebühr.</p>
      <form class="auth-form" id="rf" novalidate>
        ${authField('rn', 'Name, wie andere ihn sehen', 'text', 'autocomplete="nickname" maxlength="40" placeholder="z. B. Vorname und erster Buchstabe"')}
        ${authField('rfull', 'Vor- und Nachname <span class="hint">(steht nur im Mietvertrag)</span>', 'text', 'autocomplete="name" maxlength="80"')}
        ${authField('re', 'E-Mail', 'email', 'autocomplete="email" maxlength="120"')}
        ${authField('rp', 'Passwort <span class="hint">(mindestens 8 Zeichen)</span>', 'password', 'autocomplete="new-password" minlength="8"')}
        <div class="field"><label for="rd">Stadtteil</label><select id="rd"><option value="">Bitte wählen</option>${CFG.districts.map((d) => `<option>${esc(d)}</option>`).join('')}</select>
          <span class="hint">Andere sehen nur den Stadtteil und eine ungefähre Entfernung, nie deine Adresse.</span></div>
        <label class="check"><input type="checkbox" id="rt"> <span>Ich habe die <a href="#rechtliches" target="_blank">Nutzungsbedingungen und den Datenschutzhinweis</a> gelesen und bin einverstanden.</span></label>
        <label class="check"><input type="checkbox" id="ra"> <span>Ich bin mindestens 18 Jahre alt.</span></label>
        <p class="err" id="rerr" role="alert"></p>
        <button class="btn btn-primary btn-block" id="rbtn">Konto anlegen</button>
        <p class="hint">Schon ein Konto? <a href="#anmelden">Anmelden</a></p>
      </form></div>`;
    document.getElementById('rf').onsubmit = async (e) => {
      e.preventDefault();
      const v = (id) => document.getElementById(id).value.trim();
      const $err = document.getElementById('rerr'), $btn = document.getElementById('rbtn');
      $err.textContent = '';
      const full = v('rfull').split(/\s+/).filter(Boolean);
      if (full.length < 2 || v('rfull').length < 5) {
        $err.textContent = 'Bitte gib Vor- und Nachnamen an, z. B. „Lina Schmidt“. Er steht nur im Mietvertrag.';
        document.getElementById('rfull').focus();
        return;
      }
      $btn.disabled = true;
      const err = await S.register({ name: v('rn'), fullName: v('rfull'), email: v('re'), password: document.getElementById('rp').value, district: v('rd'),
        terms: document.getElementById('rt').checked, adult: document.getElementById('ra').checked, intent });
      $btn.disabled = false;
      if (err) { $err.textContent = err; return; }
      toast('Willkommen, ' + firstName(S.me().name) + '! Bitte bestätige noch deine E-Mail.');
      go('#start');
    };
  }

  function screenSignin() {
    $app.innerHTML = `<div class="screen login">
      <div class="backbar"><a class="icon-btn" href="#start" aria-label="Zurück">${icon('back')}</a><h1>Anmelden</h1></div>
      <form class="auth-form" id="lf" novalidate>
        ${authField('le', 'E-Mail', 'email', 'autocomplete="email"')}
        ${authField('lp', 'Passwort', 'password', 'autocomplete="current-password"')}
        <p class="err" id="lerr" role="alert"></p>
        <button class="btn btn-primary btn-block" id="lbtn">Anmelden</button>
        <p class="hint">Noch kein Konto? <a href="#registrieren-mieten">Konto anlegen</a>. <a href="#passwort">Passwort vergessen?</a></p>
      </form></div>`;
    document.getElementById('lf').onsubmit = async (e) => {
      e.preventDefault();
      const $err = document.getElementById('lerr'), $btn = document.getElementById('lbtn');
      $btn.disabled = true; $err.textContent = '';
      const err = await S.signin(document.getElementById('le').value.trim(), document.getElementById('lp').value);
      $btn.disabled = false;
      if (err) { $err.textContent = err; return; }
      toast('Angemeldet als ' + S.me().name);
      go('#start');
    };
  }

  // Entwurf: vom Team zu prüfen und zu ergänzen, keine Rechtsberatung
  function screenLegal() {
    if (S.mode === 'login') S.track('legal_viewed', {});
    const loggedOut = S.mode === 'login';
    $app.innerHTML = `<div class="screen legal">
      <div class="backbar"><a class="icon-btn" href="${loggedOut ? '#start' : '#profil'}" aria-label="Zurück">${icon('back')}</a><h1>Rechtliches</h1></div>
      <p class="draft">Entwurf für die Testphase, vom Team zu prüfen. Keine Rechtsberatung.</p>
      <section><h2>Nutzungsbedingungen</h2><ol>
        <li>Toolloop vermittelt Mieten von Werkzeug zwischen Privatpersonen. Der Mietvertrag kommt nur zwischen Mieter und Vermieter zustande; Toolloop ist nicht Vertragspartei.</li>
        <li>Bezahlt wird bei der Übergabe direkt an den Vermieter, bar oder per PayPal. Toolloop zieht kein Geld ein und nimmt in der Testphase keine Gebühr.</li>
        <li>Für jede Miete erzeugt Toolloop einen Mietvertrag zwischen Mieter und Vermieter, dem beide in der App zustimmen. Legt der Vermieter eine Kaution fest, gibt der Mieter sie ihm bei der Übergabe direkt; Toolloop hält kein Geld.</li>
        <li>In der Testphase gibt es keine Versicherung. Schäden, Verlust und Diebstahl klären Mieter und Vermieter nach dem Mietvertrag miteinander; die Fotos bei Übergabe und Rückgabe helfen dabei. Auf Wunsch prüft das Toolloop-Team und gibt eine Empfehlung.</li>
        <li>Ein Konto ist erst nach der Bestätigung der E-Mail-Adresse voll nutzbar. Wer ein Werkzeug nicht zurückgibt oder gegen diese Bedingungen verstößt, kann gesperrt werden.</li>
        <li>Vermieter bieten nur Werkzeug an, das ihnen gehört und sicher funktioniert, und legen die Bedienungsanleitung bei, wenn es eine gibt.</li>
        <li>Mieter gehen sorgfältig mit dem Werkzeug um und bringen es pünktlich und sauber zurück.</li>
        <li>Mitmachen darf, wer mindestens 18 Jahre alt ist. Pro Person ein Konto.</li>
        <li>Die Testphase kann jederzeit enden. Wir sagen vorher Bescheid.</li>
      </ol></section>
      <section><h2>Datenschutz</h2>
        <p>Wir speichern, was du angibst: Name, Vor- und Nachname (nur für den Mietvertrag mit deinem Gegenüber), E-Mail, Stadtteil, Inserate mit Fotos, Buchungen, Nachrichten und Bewertungen. Dein Passwort speichern wir nur verschlüsselt (als Hash). Deine Lage speichern wir nur ungefähr; andere sehen den Stadtteil und eine gerundete Entfernung. Wenn du „Meinen Standort verwenden“ wählst, fragt dein Browser um Erlaubnis; wir speichern daraus nur einen auf etwa 500 m gerundeten Punkt, keine genauen Koordinaten. Ohne Freigabe zählt der Stadtteil, den du gewählt hast.</p>
        <p>Wir zeichnen auf, was in der App passiert (zum Beispiel Suchen, Anfragen, Schutz-Wahl, bestätigte Zahlungen), um im Seminar auszuwerten, ob Toolloop funktioniert. Ausgewertet wird nur in Summen, nicht pro Person. Es gibt keine Werbung und keine Weitergabe an Dritte.</p>
        <p>Gespeichert wird bei: Render (App, Rechenzentrum Frankfurt am Main), Neon (Datenbank, Rechenzentrum Frankfurt am Main) und Brevo (Versand der E-Mails). Schriften lädt die Seite von Google Fonts. Die Kartenansicht lädt Kartenbilder von OpenStreetMap (OpenStreetMap Foundation); dabei erfährt deren Server deine IP-Adresse.</p>
        <p>Du kannst jederzeit Auskunft oder die Löschung deines Kontos verlangen: <span class="todo">[Kontakt-E-Mail, vom Team zu ergänzen]</span>. Nach dem Ende der Testphase löschen wir alle Konten.</p>
      </section>
      <section><h2>Impressum</h2>
        <p>Studentisches Projekt im Integrationsseminar „40Days2Biz“ der DHBW Stuttgart.</p>
        <p>Verantwortlich: <span class="todo">[Namen und Anschrift, vom Team zu ergänzen]</span><br>Kontakt: <span class="todo">[E-Mail, vom Team zu ergänzen]</span></p>
      </section>
    </div>`;
  }

  // ---------- Demo-Login (nur mit Server) ----------
  async function screenLogin() {
    $app.innerHTML = `<div class="screen login">
      <div class="login-head"><a class="icon-btn" href="#start" aria-label="Zurück zur Startseite">${icon('back')}</a><span class="brand-word">Tool<span>loop</span></span>
        <h1>Als wer möchtest du die Demo testen?</h1>
        <p class="hint">Alle Personen sind Testdaten. Du brauchst kein Passwort. Öffne die App in einem zweiten Fenster als andere Person, dann siehst du Anfragen und Nachrichten von beiden Seiten.</p></div>
      <ul class="login-list" id="ll"><li class="hint">Lade Testpersonen …</li></ul></div>`;
    const list = await S.users();
    document.getElementById('ll').innerHTML = list.map((u) => `<li><button class="login-btn" data-id="${esc(u.id)}">
      <span class="avatar">${initials(u.name)}</span><span><b>${esc(u.name)}</b><span class="meta">${esc(u.district)}</span></span>${icon('next', 18)}</button></li>`).join('')
      || '<li class="hint">Der Server liefert keine Testpersonen.</li>';
    document.querySelectorAll('.login-btn').forEach((b) => {
      b.onclick = async () => { b.disabled = true; await S.login(b.dataset.id); go('#start'); toast('Angemeldet als ' + S.me().name); };
    });
  }

  function notFound() {
    $app.innerHTML = `<div class="screen"><div class="empty"><h1>Nicht gefunden</h1><p>Diese Seite gibt es nicht (mehr).</p><a class="btn btn-dark btn-sm" href="#suche">Zur Suche</a></div></div>`;
  }

  // ---------- Navigation ----------
  function renderNav(active) {
    const td = todos(), req = td.all, unread = S.unreadCount();
    const badge = (n, label) => (n ? `<span class="badge" aria-label="${label}">${n}</span>` : '');
    const items = [
      ['start', 'Start', icon('home', 24)],
      ['suche', 'Suchen', icon('search', 24)],
      ['nachrichten', 'Nachrichten', icon('chat', 24) + badge(unread, unread === 1 ? 'eine ungelesene Unterhaltung' : unread + ' ungelesene Unterhaltungen')],
      ['einstellen', 'Einstellen', `<span class="plus">${icon('plus', 22)}</span>`],
      ['buchungen', 'Buchungen', icon('cal', 24) + badge(req, req === 1 ? 'eine Buchung wartet auf dich' : req + ' Buchungen warten auf dich')],
      ['profil', 'Profil', icon('user', 24)],
    ];
    $nav.innerHTML = `<a class="nav-brand" href="#start" aria-label="Toolloop Startseite">${LOGO}<span class="brand-word">Tool<span>loop</span></span></a>` + items.map(([k, label, ic]) =>
      `<a href="#${k}${k === 'buchungen' ? (td.owner || !td.renter ? '-vermieten' : '-mieten') : ''}" ${active === k ? 'aria-current="page"' : ''}><span class="nav-ic">${ic}</span><span>${label}</span></a>`).join('');
  }

  let currentRoute = null;
  function render() {
    let [route, a, b] = (location.hash.replace(/^#/, '') || 'start').split('-');
    const PUBLIC = ['start', 'registrieren', 'anmelden', 'demo', 'login', 'rechtliches', 'hilfe', 'bestaetigen', 'passwort'];
    if (S.mode === 'login') { if (!PUBLIC.includes(route)) route = 'start'; if (route === 'login') route = CFG.demoLogin ? 'demo' : 'start'; }
    else if (PUBLIC.includes(route) && !['rechtliches', 'hilfe', 'start', 'bestaetigen', 'passwort'].includes(route)) route = 'start';
    document.body.dataset.auth = S.mode === 'login' ? 'out' : 'in';
    currentRoute = route;
    const navKey = { tool: 'suche', buchen: 'suche', chat: 'nachrichten', gemerkt: 'profil', hilfe: 'start', rechtliches: 'profil', vertrag: 'buchungen', passwort: 'profil', bestaetigen: 'start', sperren: 'profil' }[route] || route;
    document.body.dataset.route = route;
    renderNav(navKey);
    switch (route) {
      case 'start': if (S.mode === 'login') screenStart(); else screenHome(); break;
      case 'hilfe': screenHelp(a); break;
      case 'bestaetigen': screenVerify(a); break;
      case 'passwort': screenPassword(a); break;
      case 'vertrag': screenContract(a); break;
      case 'registrieren': screenRegister(a); break;
      case 'anmelden': screenSignin(); break;
      case 'demo': if (CFG.demoLogin) screenLogin(); else screenStart(); break;
      case 'rechtliches': screenLegal(); break;
      case 'suche': screenSearch(); break;
      case 'tool': screenTool(a); break;
      case 'buchen': screenBook(a); break;
      case 'sperren': screenBlockDays(a); break;
      case 'einstellen': screenCreate(); break;
      case 'nachrichten': screenMessages(); break;
      case 'chat': screenChat(a, b); break;
      case 'gemerkt': screenFavorites(); break;
      case 'buchungen': screenBookings(a); break;
      case 'profil': screenProfile(a); break;
      default: notFound();
    }
  }

  let lastRoute = null;
  // Kopfbereich bekommt beim Scrollen einen feinen Schatten (E24)
  window.addEventListener('scroll', () => {
    const h = document.querySelector('.feed-head');
    if (h) h.classList.toggle('scrolled', window.scrollY > 4);
  }, { passive: true });

  window.addEventListener('hashchange', () => {
    render();
    const r = location.hash.replace(/^#/, '').split('-')[0];
    if (r !== lastRoute && r !== 'chat') window.scrollTo(0, 0);
    lastRoute = r;
  });
  // Neue Daten vom Server (andere haben etwas geändert): neu zeichnen, ohne Eingaben zu verlieren
  window.addEventListener('store:changed', () => {
    if (document.getElementById('dlg').open) return;
    if (['einstellen', 'buchen', 'registrieren', 'anmelden', 'passwort', 'bestaetigen', 'vertrag'].includes(currentRoute)) { renderNav(currentRoute === 'buchen' ? 'suche' : currentRoute); return; }
    const el = document.activeElement;
    const keep = el && el.id && 'value' in el ? { id: el.id, value: el.value, pos: el.selectionStart } : null;
    const y = window.scrollY;
    render();
    if (currentRoute !== 'chat') window.scrollTo(0, y);
    if (keep) {
      const again = document.getElementById(keep.id);
      if (again) { again.value = keep.value; again.focus(); try { again.setSelectionRange(keep.pos, keep.pos); } catch (e) { /* kein Textfeld */ } }
    }
  });
  window.addEventListener('store:error', (e) => toast(e.detail));

  // Neue Version auf dem Server: Hinweis „Neu laden“, damit niemand mit einer veralteten Seite weiterarbeitet
  async function checkVersion() {
    if (S.mode === 'local' || !CFG.appVersion || document.getElementById('update-bar')) return;
    const c = await S.config(true).catch(() => null);
    if (!c || !c.appVersion || c.appVersion === CFG.appVersion) return;
    document.body.insertAdjacentHTML('afterbegin', `<div id="update-bar" class="update-bar" role="status">Es gibt eine neue Version von Toolloop. <button class="btn btn-sm btn-primary" onclick="location.reload()">Neu laden</button></div>`);
  }
  setInterval(checkVersion, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkVersion(); });

  S.ready.then(async () => {
    if (S.mode !== 'local') CFG = await S.config();
    if (S.mode !== 'login') S.log('app_opened', { mode: S.mode });
    render();
  });
})();

