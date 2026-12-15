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
    heart: '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0112 7.4 4.3 4.3 0 0119.5 10c0 5.4-7.5 10-7.5 10z"/>',
    send: '<path d="M4 12l16-8-6 16-2.5-6.5z"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
    map: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
    shield: '<path d="M12 3l8 3v6c0 4.5-3.4 8.2-8 9-4.6-.8-8-4.5-8-9V6z"/>',
    cash: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M7 9v.01M17 15v.01"/>',
  };
  // Einstellungen vom Server (Schutzpreis, Stadtteile, Demo-Login), beim Start geladen
  let CFG = { demoLogin: true, protectionFee: 3, districts: [], payMethods: { bar: 'bar', paypal: 'per PayPal', andere: 'anders' } };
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
          <a class="brand" href="#suche">${LOGO}<span class="brand-word">Tool<span>loop</span></span></a>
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
      document.getElementById('map').innerHTML = searchState.view === 'karte' ? `<div class="map">${mapSVG(res, searchState.radius)}</div>` : '';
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
        <p class="hint">Gezählt ab ${esc(S.me().district)}. Angezeigt wird nur die ungefähre Entfernung.</p>
        <div class="radius"><input type="range" id="rad" min="1" max="15" step="1" value="${searchState.radius}" aria-label="Umkreis in Kilometern"><output for="rad" id="rado">${searchState.radius} km</output></div>
        <button class="btn btn-primary btn-block" value="ok" id="radok">${plural(S.search(searchState).length, 'Treffer', 'Treffer')} anzeigen</button>
      </form>`;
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

  // Schematische Karte: eigener Standort in der Mitte, Umkreis als Kreis, ein Pin pro Anbieter*in
  // an verschobener, ungefährer Lage (keine Adresse ablesbar).
  function mapSVG(res, radius) {
    const W = 360, H = 220, cx = W / 2, cy = H / 2;
    const scale = (H / 2 - 14) / Math.max(radius, 1);
    const me = S.me();
    const byOwner = new Map();
    res.forEach(({ tool: t }) => {
      if (!byOwner.has(t.ownerId)) byOwner.set(t.ownerId, []);
      byOwner.get(t.ownerId).push(t);
    });
    const placed = [];
    const pins = [...byOwner.entries()].map(([ownerId, ts]) => {
      const o = S.user(ownerId);
      const h = [...ownerId].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 997, 7);
      const jx = ((h % 13) / 13 - 0.5) * 0.8, jy = ((h % 7) / 7 - 0.5) * 0.8;
      const min = Math.min(...ts.map((t) => t.pricePerDay));
      const label = ts.length > 1 ? `ab ${euro(min)}` : euro(min);
      const w = 14 + label.length * 7;
      const x = Math.max(w / 2 + 2, Math.min(W - w / 2 - 2, cx + (o.x - me.x + jx) * scale));
      let y = Math.max(14, Math.min(H - 14, cy - (o.y - me.y + jy) * scale));
      for (let tries = 0; tries < 8 && placed.some((p) => Math.abs(p.x - x) < (p.w + w) / 2 + 2 && Math.abs(p.y - y) < 24); tries++) {
        y += (tries % 2 ? -1 : 1) * 24 * (tries + 1);
        y = Math.max(14, Math.min(H - 14, y));
      }
      placed.push({ x, y, w });
      return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})">
        <rect x="${-w / 2}" y="-11" width="${w}" height="22" rx="11" fill="#FFC21A" stroke="#1F2326" stroke-width="2"/>
        <text text-anchor="middle" y="4.5" font-family="Space Grotesk, sans-serif" font-size="12" font-weight="700" fill="#1F2326">${label}</text></g>`;
    }).join('');
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Karte mit ${res.length} Werkzeugen im Umkreis von ${radius} km">
      <rect width="${W}" height="${H}" fill="#E4DED0"/>
      <path d="M-10 160 L120 122 L230 132 L370 66" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round"/>
      <path d="M95 -10 L112 120 L102 230" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round"/>
      <path d="M262 -10 L245 130 L280 230" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/>
      <path d="M-10 70 C60 48 140 80 210 48 S320 38 370 26" fill="none" stroke="#C9D4D6" stroke-width="10" stroke-linecap="round"/>
      <circle cx="${cx}" cy="${cy}" r="${(radius * scale).toFixed(1)}" fill="rgba(255,194,26,.12)" stroke="#1F2326" stroke-width="1.5" stroke-dasharray="5 5"/>
      ${pins}
      <circle cx="${cx}" cy="${cy}" r="7" fill="#1F2326" stroke="#fff" stroke-width="3"/>
    </svg><span class="map-note">Ungefähre Lage, keine Adressen</span>`;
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
    const more = S.db.tools.filter((x) => x.ownerId === o.id && x.id !== t.id);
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
        </dl>
        ${t.locked ? `<p class="locked-note"><b>Gesperrt nach Schadensmeldung.</b> ${own ? 'Gib es wieder frei, sobald es repariert ist.' : 'Gerade nicht mietbar.'}</p>` : ''}
        <div class="actionbar">
          ${own ? (t.locked ? '<button class="btn btn-primary btn-block" id="unlock">Wieder freigeben</button>' : '<a class="btn btn-ghost btn-block" href="#buchungen-vermieten">Anfragen ansehen</a>')
            : `<a class="btn btn-ghost" href="#chat-${t.id}-${o.id}">${icon('chat', 20)}Nachricht</a>${t.locked ? '<button class="btn btn-primary" style="flex:1" disabled>Gesperrt</button>' : `<a class="btn btn-primary" style="flex:1" href="#buchen-${t.id}">Mieten anfragen</a>`}`}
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

  // ---------- Buchungsanfrage mit Kalender ----------
  function screenBook(id) {
    const t = S.tool(id);
    if (!t) return notFound();
    if (t.ownerId === S.me().id || t.locked) return go('#tool-' + id);
    const o = S.user(t.ownerId);
    const blocked = S.blockedDays(t.id);
    const todayISO = iso(new Date());
    const now = new Date();
    let month = new Date(now.getFullYear(), now.getMonth(), 1);
    let start = null, end = null;

    $app.innerHTML = `
      <div class="screen has-actionbar">
        <div class="backbar"><a class="icon-btn" href="#tool-${t.id}" aria-label="Zurück">${icon('back')}</a><h1>Mieten anfragen</h1></div>
        ${miniTool(t, `${esc(o.name)} · ${euro(t.pricePerDay)} / Tag`)}
        <div class="cal" id="cal"></div>
        <div class="legend"><span><s>12</s> belegt</span><span><i class="lg-buffer">12</i> Puffertag (${bufferText(S.bufferOf(t))})</span><span>Erst Start-, dann Endtag antippen</span></div>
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
        const label = new Date(y, m, d).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }) + (isBlocked ? (isBuffer ? ', Puffertag' : ', belegt') : '');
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
        <p class="hint">${icon('cash', 16)} Du zahlst erst bei der Übergabe direkt an ${esc(o.name)}, bar oder per PayPal. Toolloop nimmt in der Testphase keine Gebühr.</p>`;
      $b.innerHTML = `<b>${euro(total)}</b><small>${prot() ? plural(days, 'Tag', 'Tage') : 'Schutz wählen'}</small>`;
      $send.disabled = !prot();
    }

    const prot = () => (document.querySelector('input[name=prot]:checked') || {}).value || null;
    document.querySelectorAll('input[name=prot]').forEach((r) => { r.onchange = renderSum; });
    document.getElementById('send').onclick = () => {
      if (!start || !prot()) return;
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
    img.src = URL.createObjectURL(file);
  }
  const bufferText = (n) => (n === 0 ? 'kein Puffer' : plural(n, 'Tag', 'Tage'));

  // ---------- Werkzeug einstellen ----------
  function screenCreate() {
    const photos = [];
    $app.innerHTML = `
      <div class="screen">
        <div class="backbar"><h1>Werkzeug einstellen</h1></div>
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
          <div class="field"><label for="desc">Beschreibung <span class="hint">(optional)</span></label>
            <textarea id="desc" maxlength="400" placeholder="Was ist dabei? Worauf sollte man achten?"></textarea></div>
          <fieldset class="field"><legend>Puffer zwischen zwei Mieten</legend>
            <div class="seg seg-3">${[0, 1, 2].map((n) => `<input type="radio" name="buf" id="bf${n}" value="${n}" ${n === 1 ? 'checked' : ''}><label for="bf${n}">${bufferText(n)}</label>`).join('')}</div>
            <span class="hint">Zeit zum Prüfen und Reinigen. Kommt ein Werkzeug zu spät zurück, fängt der Puffer die nächste Miete ab.</span></fieldset>
          <p class="hint">Mieter sehen nur deinen Stadtteil (${esc(S.me().district)}) und eine ungefähre Entfernung, nie deine Adresse.</p>
          <button class="btn btn-primary btn-block" type="submit">Inserat veröffentlichen</button>
        </form>
      </div>`;

    function renderPhotos() {
      document.getElementById('pg').innerHTML =
        photos.map((src, i) => `<div class="pg-item"><img src="${src}" alt="Foto ${i + 1}"><button type="button" class="pg-del" data-del="${i}" aria-label="Foto ${i + 1} entfernen">${icon('x', 16)}</button>${i === 0 ? '<span class="pg-badge">Titelbild</span>' : ''}</div>`).join('') +
        (photos.length < 4 ? `<label class="pg-add">${icon('camera', 24)}<span>${photos.length ? 'Weiteres Foto' : 'Foto hinzufügen'}</span><input type="file" id="photo" accept="image/*" multiple class="sr-only"></label>` : '');
      document.querySelectorAll('[data-del]').forEach((b) => { b.onclick = () => { photos.splice(+b.dataset.del, 1); renderPhotos(); }; });
      const input = document.getElementById('photo');
      if (input) input.onchange = (e) => [...e.target.files].slice(0, 4 - photos.length).forEach(addFile);
    }

    function addFile(file) {
      resizeImage(file, 900, (data) => { if (photos.length < 4) photos.push(data); renderPhotos(); });
    }
    renderPhotos();

    document.getElementById('f').onsubmit = (e) => {
      e.preventDefault();
      const title = document.getElementById('title').value.trim();
      const category = document.getElementById('cat').value;
      const price = Math.round(+document.getElementById('price').value);
      const errs = {
        title: title.length < 3 ? 'Gib einen Namen mit mindestens 3 Zeichen ein.' : '',
        cat: !category ? 'Wähle eine Kategorie.' : '',
        price: !(price >= 1 && price <= 500) ? 'Gib einen Preis zwischen 1 und 500 € ein.' : '',
      };
      let firstBad = null;
      Object.entries(errs).forEach(([k, msg]) => {
        const input = document.getElementById(k);
        document.getElementById(k + '-err').textContent = msg;
        input.setAttribute('aria-invalid', msg ? 'true' : 'false');
        if (msg && !firstBad) firstBad = input;
      });
      if (firstBad) { firstBad.focus(); return; }
      const t = S.addTool({
        title, category, pricePerDay: price, photos: photos.slice(),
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
        <div class="backbar"><h1>Buchungen</h1></div>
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
        if (act === 'similar') { searchState.category = S.tool(S.booking(id).toolId).category; searchState.query = ''; return go('#suche'); }
        const wasDamage = S.booking(id).status === 'schaden';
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
        actions = owner ? btn('protokoll', 'Übergabe-Fotos') + chatIcon : btn('doc-rueckgabe', `${icon('camera', 18)}Rückgabe mit Fotos`, 'btn-dark') + btn('extend', 'Verlängern') + btn('damage', 'Defekt melden') + chatIcon;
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
          : (owner ? `Du hast ${euro(d.amount || 0)} Schaden gemeldet. In der Testphase gibt es keine Kaution und keinen Schutz: Klärt den Ausgleich bitte direkt miteinander.`
            : `${esc(reporter)} meldet ${euro(d.amount || 0)} Schaden. In der Testphase gibt es keine Kaution und keinen Schutz: Klärt den Ausgleich bitte direkt miteinander. Widersprichst du, schaut sich das Toolloop-Team Fotos und Chat an.`);
        if (d.note) next = `„${esc(d.note)}“ ` + next;
        break;
      }
      case 'streitfall':
        actions = btn('protokoll', 'Fotos') + chat;
        next = 'Toolloop prüft die Fotos von Übergabe, Rückgabe und Schaden sowie den Chat. Die Prüfung durch einen Admin ist noch nicht gebaut.';
        break;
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
      ${actions ? `<div class="booking-actions">${actions}</div>` : ''}
    </article>`;
  }

  const STATUS_LABEL = { schaden: 'Schaden gemeldet', streitfall: 'Streitfall', angefragt: 'Angefragt', bestaetigt: 'Bestätigt', uebergabe: 'Übergabe', laeuft: 'Läuft', rueckgabe: 'Rückgabe', abgeschlossen: 'Abgeschlossen', abgelehnt: 'Abgelehnt', storniert: 'Zurückgezogen' };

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
    function renderHP() {
      document.getElementById('hpg').innerHTML =
        photos.map((src, i) => `<div class="pg-item"><img src="${src}" alt="Zustandsfoto ${i + 1}"><button type="button" class="pg-del" data-hdel="${i}" aria-label="Foto ${i + 1} entfernen">${icon('x', 16)}</button></div>`).join('') +
        (photos.length < 4 ? `<label class="pg-add">${icon('camera', 24)}<span>${photos.length ? 'Weiteres Foto' : 'Foto aufnehmen'}</span><input type="file" id="hphoto" accept="image/*" capture="environment" multiple class="sr-only"></label>` : '');
      dlg.querySelectorAll('[data-hdel]').forEach((x) => { x.onclick = () => { photos.splice(+x.dataset.hdel, 1); renderHP(); }; });
      const input = document.getElementById('hphoto');
      if (input) input.onchange = (e) => [...e.target.files].slice(0, 4 - photos.length).forEach((file) =>
        resizeImage(file, 720, (data) => { if (photos.length < 4) photos.push(data); document.getElementById('hpg-err').textContent = ''; renderHP(); }));
    }
    renderHP();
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
      <p class="hint">${isOwner ? `Die Kaution deckt den Schaden, der Rest geht an ${esc(firstName(other.name))} zurück. Widerspricht ${esc(firstName(other.name))}, prüft Toolloop Fotos und Chat.`
        : `Ohne eigenes Verschulden bekommst du die nicht genutzten Tage zurück (jetzt ${euro(S.refundFor(b))}). Bring das Werkzeug zurück.`}
        Das Werkzeug wird gesperrt, spätere Mieten werden kostenlos storniert.</p>
      <div class="row-btns"><button class="btn btn-ghost" value="cancel" formnovalidate>Abbrechen</button><button class="btn btn-primary" style="flex:1" value="ok" id="dok">Melden</button></div>
    </form>`;
    function renderDP() {
      document.getElementById('dpg').innerHTML =
        photos.map((src, i) => `<div class="pg-item"><img src="${src}" alt="Schadensfoto ${i + 1}"><button type="button" class="pg-del" data-ddel="${i}" aria-label="Foto ${i + 1} entfernen">${icon('x', 16)}</button></div>`).join('') +
        (photos.length < 4 ? `<label class="pg-add">${icon('camera', 24)}<span>${photos.length ? 'Weiteres Foto' : 'Foto aufnehmen'}</span><input type="file" id="dphoto" accept="image/*" capture="environment" multiple class="sr-only"></label>` : '');
      dlg.querySelectorAll('[data-ddel]').forEach((x) => { x.onclick = () => { photos.splice(+x.dataset.ddel, 1); renderDP(); }; });
      const input = document.getElementById('dphoto');
      if (input) input.onchange = (e) => [...e.target.files].slice(0, 4 - photos.length).forEach((file) =>
        resizeImage(file, 720, (data) => { if (photos.length < 4) photos.push(data); document.getElementById('dpg-err').textContent = ''; renderDP(); }));
    }
    renderDP();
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
    const tools = S.db.tools.filter((t) => t.ownerId === u.id);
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
        ${own ? `<a class="list-link" href="#gemerkt">${icon('heart', 20)}<span>Gemerkt</span><span class="meta">${favs}</span>${icon('next', 18)}</a>` : ''}
        <section class="ad-section"><h2>${own ? 'Deine Inserate' : 'Inserate von ' + esc(firstName(u.name))}</h2>
        ${tools.length ? `<div class="grid">${tools.map((t) => itemCard(t)).join('')}</div>`
          : `<div class="empty"><p>${own ? 'Du hast noch nichts eingestellt.' : 'Keine Inserate.'}</p>${own ? '<a class="btn btn-dark btn-sm" href="#einstellen">Werkzeug einstellen</a>' : ''}</div>`}</section>
        <section class="ad-section"><h2>Bewertungen</h2>
          ${r.count ? r.list.slice().reverse().slice(0, 8).map(reviewHTML).join('') : '<p class="hint">Noch keine Bewertungen.</p>'}</section>
        ${own && S.isReal() ? `
        <section class="ad-section">
          <p class="hint">Angemeldet mit deiner E-Mail-Adresse. Toolloop ist in der Testphase. <a href="#rechtliches">Nutzungsbedingungen, Datenschutz, Impressum</a></p>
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
      <section class="landing-note">
        <h2>Testphase</h2>
        <p>Toolloop ist ein Projekt von Studierenden der DHBW Stuttgart und startet gerade im Testbetrieb. Es gibt noch keine Versicherung und keine Kaution, und Toolloop nimmt keine Gebühr. Wir wollen herausfinden, ob Mieten beim Nachbarn für dich funktioniert.</p>
      </section>
      <footer class="landing-foot"><a href="#rechtliches">Nutzungsbedingungen · Datenschutz · Impressum</a>${CFG.demoLogin ? ' · <a href="#demo">Demo mit Testpersonen</a>' : ''}</footer>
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
      $btn.disabled = true; $err.textContent = '';
      const err = await S.register({ name: v('rn'), email: v('re'), password: document.getElementById('rp').value, district: v('rd'),
        terms: document.getElementById('rt').checked, adult: document.getElementById('ra').checked, intent });
      $btn.disabled = false;
      if (err) { $err.textContent = err; return; }
      toast('Willkommen bei Toolloop, ' + firstName(S.me().name) + '!');
      go(intent === 'vermieten' ? '#einstellen' : '#suche');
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
        <p class="hint">Noch kein Konto? <a href="#registrieren-mieten">Konto anlegen</a>. Passwort vergessen? Schreib uns (Kontakt im <a href="#rechtliches">Impressum</a>).</p>
      </form></div>`;
    document.getElementById('lf').onsubmit = async (e) => {
      e.preventDefault();
      const $err = document.getElementById('lerr'), $btn = document.getElementById('lbtn');
      $btn.disabled = true; $err.textContent = '';
      const err = await S.signin(document.getElementById('le').value.trim(), document.getElementById('lp').value);
      $btn.disabled = false;
      if (err) { $err.textContent = err; return; }
      toast('Angemeldet als ' + S.me().name);
      go('#suche');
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
        <li>In der Testphase gibt es keine Versicherung, keinen Schutz und keine Kaution. Schäden klären Mieter und Vermieter direkt miteinander. Die Fotos bei Übergabe und Rückgabe helfen dabei.</li>
        <li>Vermieter bieten nur Werkzeug an, das ihnen gehört und sicher funktioniert, und legen die Bedienungsanleitung bei, wenn es eine gibt.</li>
        <li>Mieter gehen sorgfältig mit dem Werkzeug um und bringen es pünktlich und sauber zurück.</li>
        <li>Mitmachen darf, wer mindestens 18 Jahre alt ist. Pro Person ein Konto.</li>
        <li>Die Testphase kann jederzeit enden. Wir sagen vorher Bescheid.</li>
      </ol></section>
      <section><h2>Datenschutz</h2>
        <p>Wir speichern, was du angibst: Name, E-Mail, Stadtteil, Inserate mit Fotos, Buchungen, Nachrichten und Bewertungen. Dein Passwort speichern wir nur verschlüsselt (als Hash). Deine Lage speichern wir nur ungefähr; andere sehen den Stadtteil und eine gerundete Entfernung.</p>
        <p>Wir zeichnen auf, was in der App passiert (zum Beispiel Suchen, Anfragen, Schutz-Wahl, bestätigte Zahlungen), um im Seminar auszuwerten, ob Toolloop funktioniert. Ausgewertet wird nur in Summen, nicht pro Person. Es gibt keine Werbung und keine Weitergabe an Dritte.</p>
        <p>Gespeichert wird bei: <span class="todo">[Hosting-Anbieter und Serverstandort, vom Team zu ergänzen]</span>. Schriften lädt die Seite von Google Fonts.</p>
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
      b.onclick = async () => { b.disabled = true; await S.login(b.dataset.id); go('#suche'); toast('Angemeldet als ' + S.me().name); };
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
      ['suche', 'Suchen', icon('search', 24)],
      ['nachrichten', 'Nachrichten', icon('chat', 24) + badge(unread, unread === 1 ? 'eine ungelesene Unterhaltung' : unread + ' ungelesene Unterhaltungen')],
      ['einstellen', 'Einstellen', `<span class="plus">${icon('plus', 22)}</span>`],
      ['buchungen', 'Buchungen', icon('cal', 24) + badge(req, req === 1 ? 'eine Buchung wartet auf dich' : req + ' Buchungen warten auf dich')],
      ['profil', 'Profil', icon('user', 24)],
    ];
    $nav.innerHTML = `<a class="nav-brand" href="#suche" aria-label="Toolloop Startseite">${LOGO}<span class="brand-word">Tool<span>loop</span></span></a>` + items.map(([k, label, ic]) =>
      `<a href="#${k}${k === 'buchungen' ? (td.owner || !td.renter ? '-vermieten' : '-mieten') : ''}" ${active === k ? 'aria-current="page"' : ''}><span class="nav-ic">${ic}</span><span>${label}</span></a>`).join('');
  }

  let currentRoute = null;
  function render() {
    let [route, a, b] = (location.hash.replace(/^#/, '') || (S.mode === 'login' ? 'start' : 'suche')).split('-');
    const PUBLIC = ['start', 'registrieren', 'anmelden', 'demo', 'login', 'rechtliches'];
    if (S.mode === 'login') { if (!PUBLIC.includes(route)) route = 'start'; if (route === 'login') route = CFG.demoLogin ? 'demo' : 'start'; }
    else if (PUBLIC.includes(route) && route !== 'rechtliches') route = 'suche';
    document.body.dataset.auth = S.mode === 'login' ? 'out' : 'in';
    currentRoute = route;
    const navKey = { tool: 'suche', buchen: 'suche', chat: 'nachrichten', gemerkt: 'profil' }[route] || route;
    document.body.dataset.route = route;
    renderNav(navKey);
    switch (route) {
      case 'start': screenStart(); break;
      case 'registrieren': screenRegister(a); break;
      case 'anmelden': screenSignin(); break;
      case 'demo': if (CFG.demoLogin) screenLogin(); else screenStart(); break;
      case 'rechtliches': screenLegal(); break;
      case 'suche': screenSearch(); break;
      case 'tool': screenTool(a); break;
      case 'buchen': screenBook(a); break;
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
  window.addEventListener('hashchange', () => {
    render();
    const r = location.hash.replace(/^#/, '').split('-')[0];
    if (r !== lastRoute && r !== 'chat') window.scrollTo(0, 0);
    lastRoute = r;
  });
  // Neue Daten vom Server (andere haben etwas geändert): neu zeichnen, ohne Eingaben zu verlieren
  window.addEventListener('store:changed', () => {
    if (document.getElementById('dlg').open) return;
    if (['einstellen', 'buchen', 'registrieren', 'anmelden'].includes(currentRoute)) { renderNav(currentRoute === 'buchen' ? 'suche' : currentRoute); return; }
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

  S.ready.then(async () => {
    if (S.mode !== 'local') CFG = await S.config();
    if (S.mode !== 'login') S.log('app_opened', { mode: S.mode });
    render();
  });
})();

