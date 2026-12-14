// Datenhaltung des Prototyps: alles im Browser (localStorage).
// Tabellen wie im geplanten Datenmodell: users, tools, bookings, reviews, messages, favorites, events.
// Die events sind die "App-Ereignisse" aus der Architektur und lassen sich als JSON exportieren.
//
// Zwei Betriebsarten:
//  - lokal: ohne Server (z. B. im claude.ai-Link), alles im localStorage
//  - server: mit backend/ (FastAPI). Der Store hält eine Kopie der Serverdaten, zeigt Änderungen sofort an
//    und schickt sie an den Server. Der Server prüft die Regeln, speichert und protokolliert die Events.
(function () {
  'use strict';
  const KEY = 'toolloop.v4';
  const { generate, iso } = window.ToolloopSeed;

  let db = null;

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) { db = JSON.parse(raw); return; }
    } catch (e) { /* privater Modus o. Ä.: dann nur im Speicher */ }
    db = generate(new Date());
    save();
  }

  function save() {
    if (remote) return true;
    try { localStorage.setItem(KEY, JSON.stringify(db)); return true; }
    catch (e) { return false; }
  }

  function reset() {
    if (remote) { push('reset', {}); return; }
    db = generate(new Date());
    save();
  }

  let seq = Date.now();
  const newId = (p) => p + (++seq).toString(36);

  const CLIENT_EVENTS = ['app_opened', 'search', 'tool_viewed', 'user_switched'];
  function log(type, payload) {
    if (remote) { if (CLIENT_EVENTS.includes(type)) push('log', { type, payload: payload || {} }, true); return; }
    db.events.push({ id: newId('e'), ts: new Date().toISOString(), userId: db.currentUserId, type, payload: payload || {} });
    if (db.events.length > 2000) db.events.splice(0, db.events.length - 2000);
    save();
  }

  // ---- Lesen ----
  const me = () => user(db.currentUserId);
  const user = (id) => db.users.find((u) => u.id === id);
  const tool = (id) => db.tools.find((t) => t.id === id);
  const booking = (id) => db.bookings.find((b) => b.id === id);

  function distanceKm(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
  function toolDistance(t) { return distanceKm(me(), user(t.ownerId)); }

  function summary(rs) {
    if (!rs.length) return { avg: null, count: 0, list: rs };
    return { avg: rs.reduce((s, r) => s + r.stars, 0) / rs.length, count: rs.length, list: rs };
  }
  const ratingFor = (userId) => summary(db.reviews.filter((r) => r.toId === userId));
  const ratingForTool = (toolId) => summary(db.reviews.filter((r) => r.toolId === toolId && r.role === 'mieter'));

  function search({ query, category, radius }) {
    const q = (query || '').trim().toLowerCase();
    return db.tools
      .filter((t) => t.ownerId !== db.currentUserId)
      .map((t) => ({ tool: t, dist: toolDistance(t) }))
      .filter((r) => r.dist <= radius)
      .filter((r) => !category || r.tool.category === category)
      .filter((r) => !q || (r.tool.title + ' ' + r.tool.category + ' ' + r.tool.description).toLowerCase().includes(q))
      .sort((a, b) => a.dist - b.dist);
  }

  // ---- Buchungsstatus ----
  // Ablauf laut CLAUDE.md: Angefragt, Bestätigt, Übergabe, Läuft, Rückgabe, Abgeschlossen.
  // Übergabe und Rückgabe werden mit Fotos dokumentiert und von der Gegenseite bestätigt.
  // "Verspätet" wird aus dem Datum abgeleitet; Schaden und Streitfall folgen in Sprint 3.
  const FLOW = ['angefragt', 'bestaetigt', 'uebergabe', 'laeuft', 'rueckgabe', 'abgeschlossen'];
  const ACTIVE = ['bestaetigt', 'uebergabe', 'laeuft', 'rueckgabe'];
  const todayISO = () => iso(new Date());
  const isLate = (b) => (b.status === 'laeuft' || b.status === 'uebergabe') && b.end < todayISO();

  // Puffertag(e) zwischen Buchungen, vom Vermieter je Werkzeug einstellbar
  const bufferOf = (t) => (t && Number.isInteger(t.bufferDays) ? t.bufferDays : 1);
  function setBuffer(toolId, days) {
    const t = tool(toolId);
    const from = bufferOf(t);
    t.bufferDays = days;
    log('tool_buffer_changed', { toolId, from, to: days });
    push('setBuffer', { toolId, days });
  }

  // Tage, an denen ein Werkzeug nicht verfügbar ist: Map Datum -> 'belegt' | 'puffer'.
  // Eine verspätete Rückgabe blockiert bis heute.
  function blockedDays(toolId) {
    const map = new Map();
    const buf = bufferOf(tool(toolId));
    const add = (dt, kind) => { const k = iso(dt); if (map.get(k) !== 'belegt') map.set(k, kind); };
    db.bookings
      .filter((b) => b.toolId === toolId && ACTIVE.includes(b.status))
      .forEach((b) => {
        const d = new Date(b.start + 'T00:00');
        const lastISO = isLate(b) ? todayISO() : b.end;
        const end = new Date(lastISO + 'T00:00');
        while (d <= end) { add(d, 'belegt'); d.setDate(d.getDate() + 1); }
        for (let i = 1; i <= buf; i++) {
          const after = new Date(end); after.setDate(after.getDate() + i); add(after, 'puffer');
          const before = new Date(b.start + 'T00:00'); before.setDate(before.getDate() - i); add(before, 'puffer');
        }
      });
    return map;
  }

  // ---- Merken ----
  const isFav = (toolId) => db.favorites.some((f) => f.userId === db.currentUserId && f.toolId === toolId);
  function toggleFav(toolId) {
    const i = db.favorites.findIndex((f) => f.userId === db.currentUserId && f.toolId === toolId);
    if (i >= 0) db.favorites.splice(i, 1);
    else db.favorites.push({ userId: db.currentUserId, toolId, ts: new Date().toISOString() });
    log(i >= 0 ? 'favorite_removed' : 'favorite_added', { toolId });
    if (db.favCounts) db.favCounts[toolId] = Math.max(0, (db.favCounts[toolId] || 0) + (i < 0 ? 1 : -1));
    push('toggleFav', { toolId });
    return i < 0;
  }
  const favorites = () => db.favorites.filter((f) => f.userId === db.currentUserId).map((f) => tool(f.toolId)).filter(Boolean);
  const favCount = (toolId) => (db.favCounts ? db.favCounts[toolId] || 0 : db.favorites.filter((f) => f.toolId === toolId).length);

  // ---- Nachrichten ----
  // Eine Unterhaltung gehört zu einem Werkzeug und einer interessierten Person (nicht Eigentümer*in).
  function convKey(toolId, otherId) {
    const t = tool(toolId);
    const seeker = t.ownerId === db.currentUserId ? otherId : db.currentUserId;
    return toolId + ':' + seeker;
  }
  function thread(toolId, otherId) {
    const t = tool(toolId);
    const seeker = t.ownerId === db.currentUserId ? otherId : db.currentUserId;
    return db.messages
      .filter((m) => m.toolId === toolId && (m.fromId === seeker || m.toId === seeker))
      .sort((a, b) => a.ts.localeCompare(b.ts));
  }
  function conversations() {
    const meId = db.currentUserId;
    const map = new Map();
    db.messages
      .filter((m) => m.fromId === meId || m.toId === meId)
      .forEach((m) => {
        const otherId = m.fromId === meId ? m.toId : m.fromId;
        const key = m.toolId + ':' + otherId;
        const cur = map.get(key);
        if (!cur || m.ts > cur.last.ts) map.set(key, { toolId: m.toolId, otherId, last: m });
      });
    return [...map.values()]
      .map((c) => Object.assign(c, { unread: isUnread(c.toolId, c.otherId) }))
      .sort((a, b) => b.last.ts.localeCompare(a.last.ts));
  }
  function isUnread(toolId, otherId) {
    const reads = (db.reads[db.currentUserId] || {});
    const seen = reads[convKey(toolId, otherId)] || '';
    return thread(toolId, otherId).some((m) => m.toId === db.currentUserId && m.ts > seen);
  }
  const unreadCount = () => conversations().filter((c) => c.unread).length;
  function markRead(toolId, otherId) {
    if (!isUnread(toolId, otherId)) return;
    db.reads[db.currentUserId] = db.reads[db.currentUserId] || {};
    db.reads[db.currentUserId][convKey(toolId, otherId)] = new Date().toISOString();
    save();
    push('markRead', { toolId, otherId }, true);
  }
  let muteMessages = false;
  function sendMessage(toolId, toId, text, kind) {
    const mm = { id: newId('m'), toolId, fromId: db.currentUserId, toId, text, ts: new Date().toISOString(), kind: kind || 'text' };
    db.messages.push(mm);
    if (kind !== 'system') { log('message_sent', { toolId, length: text.length }); if (!muteMessages) push('sendMessage', { id: mm.id, toolId, toId, text }); }
    else save();
    return mm;
  }

  // ---- Schreiben ----
  function setCurrentUser(id) {
    if (remote) { remote.user = id; try { localStorage.setItem(USER_KEY, id); } catch (e) { /* egal */ } }
    db.currentUserId = id; log('user_switched', { to: id });
    if (remote) pull(true);
  }

  function addTool(data) {
    const t = Object.assign({ id: newId('t'), ownerId: db.currentUserId, createdAt: iso(new Date()), photos: [] }, data);
    db.tools.push(t);
    log('tool_created', { toolId: t.id, category: t.category, pricePerDay: t.pricePerDay, condition: t.condition, photos: t.photos.length });
    push('addTool', { id: t.id, title: t.title, category: t.category, condition: t.condition, pricePerDay: t.pricePerDay, description: t.description, photos: t.photos, bufferDays: t.bufferDays });
    return t;
  }

  const fmt = (s) => new Date(s + 'T00:00').toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });

  function requestBooking(toolId, start, end, message) {
    const t = tool(toolId);
    const days = Math.round((new Date(end + 'T00:00') - new Date(start + 'T00:00')) / 864e5) + 1;
    const b = {
      id: newId('b'), toolId, renterId: db.currentUserId, ownerId: t.ownerId,
      start, end, days, total: days * t.pricePerDay, status: 'angefragt', message: message || '', createdAt: iso(new Date()),
    };
    db.bookings.push(b);
    // Anfrage erscheint auch im Chat
    sendMessage(toolId, t.ownerId, `Mietanfrage: ${fmt(start)} – ${fmt(end)}, ${days} ${days === 1 ? 'Tag' : 'Tage'}, ${b.total} €`, 'system');
    muteMessages = true; // der Server legt die Nachricht zur Anfrage selbst an
    if (message) sendMessage(toolId, t.ownerId, message);
    muteMessages = false;
    log('booking_requested', { bookingId: b.id, toolId, days, total: b.total });
    push('requestBooking', { id: b.id, toolId, start, end, message: message || '' });
    return b;
  }

  const STATUS_TEXT = {
    bestaetigt: 'Anfrage bestätigt', abgelehnt: 'Anfrage abgelehnt', storniert: 'Anfrage zurückgezogen',
    uebergabe: 'Übergabe dokumentiert, bitte bestätigen', laeuft: 'Übergabe bestätigt, Miete läuft',
    rueckgabe: 'Rückgabe dokumentiert, bitte bestätigen', abgeschlossen: 'Rückgabe bestätigt, Miete abgeschlossen',
  };

  function setBookingStatus(id, status, extra) {
    if (remote && !extra) push('setBookingStatus', { id, status });
    const b = booking(id);
    const from = b.status;
    b.status = status;
    b.history = b.history || [];
    b.history.push({ status, at: new Date().toISOString(), by: db.currentUserId });
    const to = db.currentUserId === b.ownerId ? b.renterId : b.ownerId;
    if (STATUS_TEXT[status]) sendMessage(b.toolId, to, `${STATUS_TEXT[status]}: ${fmt(b.start)} – ${fmt(b.end)}`, 'system');
    log('booking_status_changed', Object.assign({ bookingId: id, from, to: status, late: from === 'laeuft' && b.end < todayISO() }, extra || {}));
  }

  // Zustandsprotokoll: Pflichtfotos bei Übergabe (Vermieter) und Rückgabe (Mieter)
  function documentHandover(id, kind, photos, note) {
    const b = booking(id);
    b[kind === 'uebergabe' ? 'handover' : 'returned'] = { photos, note: note || '', by: db.currentUserId, at: new Date().toISOString() };
    log('handover_documented', { bookingId: id, kind, photos: photos.length });
    push('documentHandover', { id, kind, photos, note: note || '' });
    setBookingStatus(id, kind, { kind });
  }

  function addReview(bookingId, stars, text) {
    const b = booking(bookingId);
    const role = b.renterId === db.currentUserId ? 'mieter' : 'vermieter';
    const r = {
      id: newId('r'), bookingId, fromId: db.currentUserId, toId: role === 'mieter' ? b.ownerId : b.renterId,
      toolId: b.toolId, role, stars, text, createdAt: iso(new Date()),
    };
    db.reviews.push(r);
    log('review_created', { reviewId: r.id, bookingId, role, stars });
    push('addReview', { id: r.id, bookingId, stars, text });
    return r;
  }

  const hasReviewed = (bookingId) => db.reviews.some((r) => r.bookingId === bookingId && r.fromId === db.currentUserId);

  function exportJSON() {
    const { users, tools, bookings, reviews, messages, favorites: favs, events } = db;
    return JSON.stringify({
      exportedAt: new Date().toISOString(),
      note: 'Testdaten aus dem Toolloop-Prototyp, keine echten Nutzerdaten.',
      users, tools: tools.map((t) => Object.assign({}, t, { photos: (t.photos || []).length })),
      bookings: bookings.map((b) => Object.assign({}, b,
        b.handover ? { handover: Object.assign({}, b.handover, { photos: b.handover.photos.length }) } : {},
        b.returned ? { returned: Object.assign({}, b.returned, { photos: b.returned.photos.length }) } : {})),
      reviews, messages, favorites: favs, events,
    }, null, 2);
  }

  // ---- Server-Modus ----
  const USER_KEY = 'toolloop.demoUser';
  let remote = null; // { user, rev }
  let queue = Promise.resolve();

  function api(path, opts) {
    const headers = Object.assign({ 'Content-Type': 'application/json' }, remote && remote.user ? { 'X-Demo-User': remote.user } : {});
    return fetch(path, Object.assign({ cache: 'no-store' }, opts, { headers }));
  }
  const emit = (name, detail) => window.dispatchEvent(new CustomEvent(name, { detail }));

  // Aktuellen Stand vom Server holen; true, wenn sich etwas geändert hat
  async function pull(force) {
    if (!remote || !remote.user) return false;
    const res = await api('/api/state' + (!force && remote.rev ? '?since=' + remote.rev : ''));
    if (res.status === 401) { logout(); emit('store:changed'); return false; }
    if (!res.ok) return false;
    const data = await res.json();
    if (data.unchanged) return false;
    remote.rev = data.rev;
    db = data;
    emit('store:changed');
    return true;
  }

  // Änderung an den Server schicken (in Reihenfolge). quiet: Ergebnis nicht neu laden.
  function push(action, payload, quiet) {
    if (!remote) return;
    queue = queue.then(async () => {
      try {
        const res = await api('/api/actions/' + action, { method: 'POST', body: JSON.stringify(payload) });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          emit('store:error', err.detail || 'Der Server hat die Änderung abgelehnt.');
          await pull(true);
          return;
        }
        if (!quiet) await pull(true);
      } catch (e) {
        emit('store:error', 'Keine Verbindung zum Server. Die Änderung ist nicht gespeichert.');
      }
    });
  }

  async function users() { const r = await api('/api/users'); return r.ok ? r.json() : []; }
  async function login(id) {
    remote.user = id;
    try { localStorage.setItem(USER_KEY, id); } catch (e) { /* egal */ }
    await pull(true);
    log('user_switched', { to: id });
  }
  function logout() {
    if (!remote) return;
    remote.user = null; remote.rev = null;
    try { localStorage.removeItem(USER_KEY); } catch (e) { /* egal */ }
  }

  // Start: Server erreichbar? Dann Servermodus, sonst lokal.
  async function boot() {
    try {
      const h = await fetch('/api/health', { cache: 'no-store' });
      if (!h.ok || !(h.headers.get('content-type') || '').includes('json')) throw new Error('kein Server');
      const info = await h.json();
      if (!info || info.ok !== true || !info.db) throw new Error('kein Toolloop-Server');
    } catch (e) { return 'local'; }
    let saved = null;
    try { saved = localStorage.getItem(USER_KEY); } catch (e) { /* egal */ }
    remote = { user: saved, rev: null };
    if (saved && await pull(true)) {
      setInterval(() => { if (!document.hidden) pull(false); }, 8000);
      return 'server';
    }
    remote.user = null;
    setInterval(() => { if (!document.hidden && remote.user) pull(false); }, 8000);
    return 'login';
  }

  load();
  const ready = boot();

  window.Store = {
    get db() { return db; }, save, reset, log,
    ready, users, login, logout, pull, get mode() { return remote ? (remote.user ? 'server' : 'login') : 'local'; },
    me, user, tool, booking, toolDistance, ratingFor, ratingForTool, search, blockedDays,
    FLOW, isLate, bufferOf, setBuffer, documentHandover,
    isFav, toggleFav, favorites, favCount,
    thread, conversations, unreadCount, markRead, sendMessage,
    setCurrentUser, addTool, requestBooking, setBookingStatus, addReview, hasReviewed, exportJSON,
  };
})();
