// Toolloop Entwicklerbereich (A7, E18): Nutzer, Fälle, Buchungen, Kennzahlen, Mails.
// Schlüssel (ADMIN_TOKEN) liegt nur in diesem Browser-Tab (sessionStorage).
(function () {
  'use strict';
  const $main = document.getElementById('main');
  const KEY = 'toolloop.adminToken';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const euro = (n) => (n == null ? '–' : Number(n).toLocaleString('de-DE') + ' €');
  const when = (s) => (s ? new Date(s.length === 10 ? s + 'T00:00' : s).toLocaleString('de-DE', s.length === 10 ? { day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '–');
  const STATUS = { angefragt: 'Angefragt', bestaetigt: 'Bestätigt', uebergabe: 'Übergabe', laeuft: 'Läuft', rueckgabe: 'Rückgabe', abgeschlossen: 'Abgeschlossen', abgelehnt: 'Abgelehnt', storniert: 'Storniert', schaden: 'Schaden', streitfall: 'Streitfall', verlust: 'Verlust' };
  const LOSS = { gestohlen: 'gestohlen', verloren: 'verloren', nicht_zurueck: 'nicht zurückgegeben' };
  let tab = 'uebersicht', scope = 'real';

  function toast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 3000);
  }

  async function api(path, body) {
    const headers = { 'Content-Type': 'application/json' };
    const k = sessionStorage.getItem(KEY);
    if (k) headers['X-Admin-Token'] = k;
    const res = await fetch('/api/admin/' + path, { method: body ? 'POST' : 'GET', headers, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    if (res.status === 403) { askKey(data.detail); throw new Error('403'); }
    if (!res.ok) throw new Error(data.detail || 'Fehler ' + res.status);
    return data;
  }

  function askKey(msg) {
    $main.innerHTML = `<section class="card narrow"><h1>Schlüssel eingeben</h1>
      <p class="muted">${esc(msg || '')} Den Schlüssel (ADMIN_TOKEN) legt ihr beim Hosting-Anbieter als Umgebungsvariable fest. Er bleibt nur in diesem Tab gespeichert.</p>
      <form id="kf"><input type="password" id="k" autocomplete="off" placeholder="ADMIN_TOKEN"><button class="btn">Öffnen</button></form></section>`;
    document.getElementById('kf').onsubmit = (e) => { e.preventDefault(); sessionStorage.setItem(KEY, document.getElementById('k').value.trim()); show(); };
  }

  // ---------- Übersicht ----------
  async function overview() {
    const d = await api('overview?scope=' + scope);
    const s = d.stats, f = s.funnel, a = s.absicherung;
    const row = (k, v) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`;
    $main.innerHTML = `
      <div class="head"><h1>Übersicht</h1>
        <label class="inline">Zählen: <select id="scope"><option value="real" ${scope === 'real' ? 'selected' : ''}>nur echte Konten</option><option value="all" ${scope === 'all' ? 'selected' : ''}>alle, auch Testpersonen</option></select></label></div>
      ${d.mailMode === 'simuliert' ? '<p class="warn">Mailversand ist nicht eingerichtet (BREVO_API_KEY und MAIL_FROM fehlen). Mails werden nur unter „Mails“ gespeichert, nicht verschickt. Die Bestätigung der E-Mail ist deshalb ausgesetzt.</p>' : ''}
      ${!d.config.adminToken ? '<p class="warn">Kein ADMIN_TOKEN gesetzt: Dieser Bereich ist nur offen, weil der Server lokal läuft (ALLOW_EXPORT an). Online unbedingt ADMIN_TOKEN setzen.</p>' : ''}
      <div class="tiles">
        <button class="tile" data-go="nutzer"><b>${s.konten}</b><span>Konten (${s.konten_bestaetigt} bestätigt)</span></button>
        <button class="tile ${d.openCases ? 'alert' : ''}" data-go="faelle"><b>${d.openCases}</b><span>offene Fälle</span></button>
        <div class="tile"><b>${s.inserate}</b><span>Inserate</span></div>
        <button class="tile ${d.mailErrors ? 'alert' : ''}" data-go="mails"><b>${d.mailErrors}</b><span>Mails mit Fehler · Modus: ${esc(d.mailMode)}</span></button>
      </div>
      <div class="cols">
        <section class="card"><h2>Trichter</h2><table>
          ${row('Startseite aufgerufen', f.startseite_aufrufe)}${row('Registrierung begonnen', f.registrierung_begonnen)}${row('Konten angelegt', f.konten_angelegt)}
          ${row('Suchen', f.suchen)}${row('Suchen ohne Treffer', f.suchen_ohne_treffer)}${row('Inserate angesehen', f.inserate_angesehen)}
          ${row('Anfragen', f.anfragen)}${row('Bestätigt', f.bestaetigt)}${row('Übergabe bestätigt', f.uebergabe_bestaetigt)}${row('Abgeschlossen', f.abgeschlossen)}
          ${row('Zahlung bestätigt', f.zahlung_bestaetigt)}${row('Bewertungen', f.bewertungen)}${row('Inserate eingestellt', f.inserate_eingestellt)}</table></section>
        <section class="card"><h2>Absicherung</h2><table>
          ${row('Kaution vereinbart', a.kaution_vereinbart)}${row('Kaution erhalten', a.kaution_erhalten)}${row('Kaution einbehalten', a.kaution_einbehalten)}
          ${row('Vertrag von beiden', a.vertrag_beide_zugestimmt)}${row('Schäden gemeldet', a.schaeden)}${row('Verluste gemeldet', a.verluste)}${row('Anleitung aufgerufen', a.hilfe_aufrufe)}</table>
          <h2>Schutz-Wunsch</h2><table>${row('Mit Schutz', s.schutz.mit)}${row('Ohne Schutz', s.schutz.ohne)}${row('Angezeigter Preis', euro(s.schutz.angezeigter_preis_eur))}</table>
          <h2>Zahlungen</h2><table>${row('Anzahl', s.zahlungen.anzahl)}${row('Summe', euro(s.zahlungen.summe_eur))}${row('wie vereinbart', s.zahlungen.wie_vereinbart)}</table></section>
        <section class="card"><h2>Suchen ohne Treffer</h2>${s.suchen_ohne_treffer_top.length ? `<table>${s.suchen_ohne_treffer_top.map(([q, n]) => row(q, n)).join('')}</table>` : '<p class="muted">Noch keine.</p>'}
          <h2>Beispiel-Inserate</h2><p class="muted">${d.examples ? `${d.examples} Beispiel-Inserate sind sichtbar (markiert, nicht mietbar, nicht in den Kennzahlen).` : 'Keine Beispiel-Inserate. Sie füllen die Suche, solange es wenig echte Angebote gibt.'}</p>
          <p><button class="btn" id="ex">${d.examples ? 'Beispiel-Inserate entfernen' : 'Beispiel-Inserate anlegen'}</button></p>
          <h2>Server</h2><table>${row('Datenbank', d.config.db)}${row('Demo-Login', d.config.demoLogin ? 'an' : 'aus')}${row('Testdaten', d.config.demoData ? 'an' : 'aus')}${row('APP_URL', d.config.appUrl || 'nicht gesetzt')}</table></section>
      </div>`;
    document.getElementById('scope').onchange = (e) => { scope = e.target.value; show(); };
    document.getElementById('ex').onclick = async () => {
      const add = !d.examples;
      if (!confirm(add ? 'Zwölf Beispiel-Inserate in sechs Stadtteilen anlegen?' : 'Alle Beispiel-Inserate und ihre Beispiel-Konten entfernen?')) return;
      try { await api('examples', { action: add ? 'add' : 'remove' }); show(); } catch (e) { if (e.message !== '403') alert(e.message); }
    };
    $main.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => setTab(b.dataset.go); });
  }

  // ---------- Listen: Suche, Filter mit Zählern, Seiten zu je 25 ----------
  // Jede Liste merkt sich Suche, Filter und Seite, auch beim Wechsel zwischen den Bereichen.
  const state = {
    faelle: { q: '', filter: 'faelle', page: 1 },
    buchungen: { q: '', filter: 'laufend', page: 1 },
    nutzer: { q: '', filter: 'echt', page: 1 },
    mails: { q: '', filter: 'alle', kind: '', page: 1 },
  };
  const FILTERS = {
    buchungen: [['laufend', 'Laufend'], ['anfragen', 'Anfragen'], ['verspaetet', 'Verspätet'], ['faelle', 'Fälle'], ['abgeschlossen', 'Abgeschlossen'], ['abgebrochen', 'Abgebrochen'], ['alle', 'Alle']],
    nutzer: [['echt', 'Echte Konten'], ['unbestaetigt', 'Unbestätigt'], ['gesperrt', 'Gesperrt'], ['fall', 'Offener Verlust'], ['test', 'Testpersonen'], ['alle', 'Alle']],
    mails: [['alle', 'Alle'], ['fehler', 'Fehler'], ['simuliert', 'Nur gespeichert'], ['gesendet', 'Gesendet']],
  };
  const ALERT = ['verspaetet', 'faelle', 'fall', 'fehler'];
  const KIND = { bestaetigung: 'Bestätigung', passwort: 'Passwort', anfrage: 'Anfrage', bestaetigt: 'Zusage', kaution: 'Kaution', verlust: 'Verlust', schaden: 'Schaden', team: 'Team' };
  const qs = (o) => Object.entries(o).filter(([, v]) => v !== '' && v != null).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&');

  function toolbar(key, data, placeholder, extra) {
    const st = state[key];
    return `<div class="toolbar"><input type="search" id="q" placeholder="${placeholder}" value="${esc(st.q)}" aria-label="Suchen">${extra || ''}</div>
      ${FILTERS[key] ? `<div class="chips" role="group" aria-label="Filter">${FILTERS[key].map(([k, l]) => {
        const n = data.counts[k] || 0;
        return `<button class="chip${st.filter === k ? ' on' : ''}${ALERT.includes(k) && n ? ' warn' : ''}" data-f="${k}" aria-pressed="${st.filter === k}">${l} <b>${n}</b></button>`;
      }).join('')}</div>` : ''}`;
  }
  function pager(data) {
    if (!data.total) return '';
    const from = (data.page - 1) * data.size + 1, to = Math.min(data.total, data.page * data.size);
    return `<div class="pager"><span>${from}–${to} von ${data.total}</span>${data.pages > 1 ? `
      <button data-p="${data.page - 1}" ${data.page <= 1 ? 'disabled' : ''}>‹ Zurück</button><span>Seite ${data.page} von ${data.pages}</span>
      <button data-p="${data.page + 1}" ${data.page >= data.pages ? 'disabled' : ''}>Weiter ›</button>` : ''}</div>`;
  }
  function bindList(key) {
    const st = state[key], $q = document.getElementById('q');
    if ($q) $q.oninput = () => { clearTimeout(bindList.t); bindList.t = setTimeout(() => { st.q = $q.value; st.page = 1; show(); }, 300); };
    $main.querySelectorAll('[data-f]').forEach((b) => { b.onclick = () => { st.filter = b.dataset.f; st.page = 1; show(); }; });
    $main.querySelectorAll('[data-p]').forEach((b) => { b.onclick = () => { st.page = +b.dataset.p; show(); window.scrollTo(0, 0); }; });
    $main.querySelectorAll('tr[data-b]').forEach((tr) => rowOpen(tr, () => openBooking(tr.dataset.b)));
    $main.querySelectorAll('tr[data-u]').forEach((tr) => rowOpen(tr, () => openUser(tr.dataset.u)));
    $main.querySelectorAll('tr[data-m]').forEach((tr) => rowOpen(tr, () => toggleMail(tr)));
  }
  function rowOpen(tr, fn) {
    tr.tabIndex = 0;
    tr.onclick = fn;
    tr.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); } };
  }
  // Nach einer Seite mit Treffern zurück auf Seite 1, wenn die Seite durch Filter leer wurde
  async function load(key, path, params) {
    const st = state[key];
    let data = await api(path + '?' + qs(Object.assign({ q: st.q, page: st.page }, params)));
    if (!data.items.length && st.page > 1) { st.page = 1; data = await api(path + '?' + qs(Object.assign({ q: st.q, page: 1 }, params))); }
    return data;
  }

  // ---------- Buchungen und Fälle ----------
  function caseKind(b) {
    if (b.status === 'verlust') return 'Verlust: ' + (LOSS[(b.loss || {}).kind] || '');
    if (b.status === 'schaden') return (b.damage || {}).role === 'mieter' ? 'Defekt (Mieter)' : 'Schaden ' + euro((b.damage || {}).amount);
    if (b.status === 'streitfall') return 'Streitfall';
    if ((b.depositState || {}).disputed && !(b.depositState || {}).resolved) return 'Kaution: Widerspruch';
    return '';
  }
  function guard(b) {
    const c = caseKind(b);
    if (c) return `<span class="bad">${esc(c)}</span>`;
    const parts = [];
    if (b.deposit) parts.push(`Kaution ${euro(b.deposit)}${(b.depositState || {}).received ? ' ✓' : ''}`);
    if (b.contractState.owner && b.contractState.renter) parts.push('Vertrag ✓');
    return `<span class="muted">${parts.join(' · ') || '–'}</span>`;
  }
  const stBadge = (b) => `<span class="st ${esc(b.status)}${b.late ? ' late' : ''}">${b.late ? 'Verspätet' : STATUS[b.status] || esc(b.status)}</span>`;
  function bookingTable(list, empty) {
    if (!list.length) return `<p class="empty">${empty}</p>`;
    return `<table class="list"><thead><tr><th>Status</th><th>Werkzeug</th><th>Vermieter → Mieter</th><th class="hide-sm">Zeitraum</th><th class="num">Betrag</th><th class="hide-sm">Absicherung</th></tr></thead><tbody>
      ${list.map((b) => `<tr data-b="${esc(b.id)}">
        <td>${stBadge(b)}</td><td><b>${esc(b.toolTitle)}</b></td><td>${esc(b.ownerName)} → ${esc(b.renterName)}</td>
        <td class="hide-sm nowrap">${when(b.start)} – ${when(b.end)}</td><td class="num">${euro(b.total)}${b.paid ? ' ✓' : ''}</td>
        <td class="hide-sm">${guard(b)}</td></tr>`).join('')}</tbody></table>`;
  }
  async function cases() {
    const data = await load('faelle', 'bookings', { status: 'faelle' });
    document.getElementById('ncases').textContent = data.total || '';
    $main.innerHTML = `<div class="head"><h1>Offene Fälle</h1></div>
      <p class="muted">Schäden, Streitfälle, Verluste und Widersprüche gegen einbehaltene Kautionen. Zeile anklicken: Fotos, Chat, Vertrag und Entscheidung.</p>
      ${toolbar('faelle', data, 'Werkzeug, Name, E-Mail oder Buchungsnummer')}
      ${bookingTable(data.items, state.faelle.q ? 'Keine Fälle zu dieser Suche.' : 'Keine offenen Fälle.')}${pager(data)}`;
    bindList('faelle');
  }
  async function bookings() {
    const data = await load('buchungen', 'bookings', { status: state.buchungen.filter });
    $main.innerHTML = `<div class="head"><h1>Buchungen</h1></div>
      ${toolbar('buchungen', data, 'Werkzeug, Name, E-Mail oder Buchungsnummer')}
      ${bookingTable(data.items, 'Keine Buchungen in dieser Auswahl.')}${pager(data)}`;
    bindList('buchungen');
  }

  const photos = (list) => (list && list.length ? `<div class="photos">${list.map((u) => `<a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="" loading="lazy"></a>`).join('')}</div>` : '');
  async function openBooking(id) {
    const d = await api('bookings/' + encodeURIComponent(id));
    const b = d.booking, ds = b.depositState || {};
    const person = (u, role) => `<div><h3>${role} <button class="link" data-user="${esc(u.id)}">Konto öffnen</button></h3><p><b>${esc(u.name)}</b>${u.fullName ? ` (${esc(u.fullName)})` : ''}<br>${u.email ? esc(u.email) + (u.verified ? ' · bestätigt' : ' · <b>unbestätigt</b>') : 'Testperson'}<br>${esc(u.district)}${u.blocked ? ' · <b class="bad">gesperrt</b>' : ''}${u.openLoss ? ' · offener Verlust' : ''}</p></div>`;
    const dlg = document.getElementById('dlg');
    dlg.innerHTML = `<div class="dlg-head"><h2>${esc(b.toolTitle)} <span class="st ${esc(b.status)}">${STATUS[b.status] || esc(b.status)}</span></h2><button class="x" id="dx" aria-label="Schließen">×</button></div>
      <p class="muted">Buchung ${esc(b.id)} · ${when(b.start)} – ${when(b.end)} · ${b.days} Tage · ${euro(b.total)}${b.paid ? ` · bezahlt ${euro(b.paid.amount)} (${esc(b.paid.method)})` : ''}${b.protection ? ` · Schutz: ${esc(b.protection)}` : ''}</p>
      <div class="cols2">${person(d.owner, 'Vermieter')}${person(d.renter, 'Mieter')}</div>
      ${b.deposit ? `<section><h3>Kaution ${euro(b.deposit)}</h3><p>${ds.received ? 'erhalten ' + when(ds.received.at) : 'nicht als erhalten vermerkt'}${ds.returned ? ` · zurück ${when(ds.returned.at)}, einbehalten ${euro(ds.returned.kept)}${ds.returned.reason ? ` („${esc(ds.returned.reason)}“)` : ''}` : ''}${ds.disputed ? `<br><b>Widerspruch des Mieters:</b> „${esc(ds.disputed.note)}“` : ''}${ds.resolved ? `<br>Geprüft: ${esc(ds.resolved.note)}` : ''}</p></section>` : ''}
      ${b.damage ? `<section><h3>${b.damage.role === 'mieter' ? 'Defekt, gemeldet vom Mieter' : 'Schaden, gemeldet vom Vermieter'} · ${when(b.damage.at)}</h3><p>„${esc(b.damage.note)}“${b.damage.amount ? ` · ${euro(b.damage.amount)}` : ''}${b.damage.refund ? ` · Erstattung ${euro(b.damage.refund)}` : ''}</p>${photos(b.damage.photos)}</section>` : ''}
      ${b.loss ? `<section><h3>Verlust: ${esc(LOSS[b.loss.kind] || b.loss.kind)}, gemeldet vom ${b.loss.role === 'mieter' ? 'Mieter' : 'Vermieter'} · ${when(b.loss.at)}</h3><p>„${esc(b.loss.note)}“${b.loss.policeRef ? ` · Aktenzeichen ${esc(b.loss.policeRef)}` : ' · ohne Anzeige'}</p>${photos(b.loss.photos)}</section>` : ''}
      ${b.handover ? `<section><h3>Übergabe-Fotos · ${when(b.handover.at)}</h3>${photos(b.handover.photos)}${b.handover.note ? `<p>„${esc(b.handover.note)}“</p>` : ''}</section>` : ''}
      ${b.returned ? `<section><h3>Rückgabe-Fotos · ${when(b.returned.at)}</h3>${photos(b.returned.photos)}${b.returned.note ? `<p>„${esc(b.returned.note)}“</p>` : ''}</section>` : ''}
      <section><h3>Chat (${d.messages.length})</h3><div class="chat">${d.messages.map((m) => `<p class="${m.kind === 'system' ? 'sys' : m.fromId === d.owner.id ? 'o' : 'r'}"><small>${when(m.ts)} · ${m.kind === 'system' ? 'System' : m.fromId === d.owner.id ? 'Vermieter' : 'Mieter'}</small>${esc(m.text)}</p>`).join('') || '<p class="muted">Kein Chat.</p>'}</div></section>
      <details><summary>Mietvertrag (${d.contract.draft ? 'Entwurf, noch nicht zugestimmt' : `Vermieter ${d.contract.owner ? when(d.contract.owner.at) : '–'}, Mieter ${d.contract.renter ? when(d.contract.renter.at) : '–'}`})</summary><pre>${esc(d.contract.text)}</pre></details>
      ${(b.admin || []).length ? `<section><h3>Bisherige Notizen des Teams</h3>${b.admin.map((n) => `<p>${when(n.at)} · ${n.decision === 'abschliessen' ? 'abgeschlossen' : 'Notiz'}: ${esc(n.note)}</p>`).join('')}</section>` : ''}
      <form id="df" class="decide"><h3>Entscheidung des Teams</h3>
        <textarea id="dn" maxlength="600" placeholder="Begründung oder Empfehlung an beide Seiten. Sie erscheint im Chat und kommt per Mail."></textarea>
        <label><input type="checkbox" id="dbr"> Mieter sperren</label>
        <label><input type="checkbox" id="dul"> Werkzeug wieder freigeben</label>
        <div class="row"><button type="button" class="btn ghost" data-d="notiz">Nur Notiz senden</button><button type="button" class="btn" data-d="abschliessen">Fall abschließen</button></div>
        <p class="err" id="derr"></p></form>`;
    document.getElementById('dx').onclick = () => dlg.close();
    dlg.querySelectorAll('[data-user]').forEach((b) => { b.onclick = () => openUser(b.dataset.user); });
    dlg.querySelectorAll('[data-d]').forEach((btn) => {
      btn.onclick = async () => {
        try {
          await api('bookings/' + encodeURIComponent(id), { decision: btn.dataset.d, note: document.getElementById('dn').value.trim(), blockRenter: document.getElementById('dbr').checked, unlockTool: document.getElementById('dul').checked });
          dlg.close(); toast(btn.dataset.d === 'abschliessen' ? 'Fall abgeschlossen, beide sind informiert' : 'Notiz gesendet'); show();
        } catch (e) { if (e.message !== '403') document.getElementById('derr').textContent = e.message; }
      };
    });
    if (!dlg.open) dlg.showModal();
    dlg.scrollTop = 0;
  }

  // ---------- Nutzer ----------
  function userBadges(u) {
    if (u.blockedReason === 'gelöscht') return '<span class="st">anonymisiert</span>';
    const b = [];
    if (u.blocked) b.push(`<span class="st schaden" title="${esc(u.blockedReason || '')}">gesperrt</span>`);
    else if (!u.real) b.push('<span class="st">Testperson</span>');
    else b.push(u.verified ? '<span class="st abgeschlossen">bestätigt</span>' : '<span class="st angefragt">unbestätigt</span>');
    if (u.openLoss) b.push('<span class="st verlust">offener Verlust</span>');
    return b.join(' ');
  }
  async function users() {
    const data = await load('nutzer', 'users', { filter: state.nutzer.filter });
    $main.innerHTML = `<div class="head"><h1>Nutzer</h1></div>
      ${toolbar('nutzer', data, 'Name, Vor- und Nachname oder E-Mail')}
      ${data.items.length ? `<table class="list"><thead><tr><th>Name</th><th>E-Mail</th><th class="hide-sm">Stadtteil</th><th class="hide-sm">seit</th><th class="hide-sm">Aktivität</th><th>Status</th></tr></thead><tbody>
      ${data.items.map((u) => `<tr data-u="${esc(u.id)}">
        <td><b>${esc(u.name)}</b>${u.fullName ? `<small>${esc(u.fullName)}</small>` : ''}</td><td>${esc(u.email || '–')}</td>
        <td class="hide-sm">${esc(u.district)}</td><td class="hide-sm nowrap">${when(u.memberSince)}</td>
        <td class="hide-sm muted">${u.tools} Inserate · ${u.rentals} Mieten</td><td>${userBadges(u)}</td></tr>`).join('')}</tbody></table>`
        : '<p class="empty">Keine Konten in dieser Auswahl.</p>'}${pager(data)}`;
    bindList('nutzer');
  }

  // Alles zu einer Person an einer Stelle: Angaben, Aktionen, letzte Buchungen, Inserate, Mails
  async function openUser(id) {
    const d = await api('users/' + encodeURIComponent(id));
    const u = d.user, dlg = document.getElementById('dlg');
    const gone = u.blockedReason === 'gelöscht';
    const acts = gone ? '' : [
      u.real && !u.verified && !u.blocked ? '<button class="btn ghost" data-a="resend">Bestätigungslink senden</button><button class="btn ghost" data-a="verify">Von Hand bestätigen</button>' : '',
      u.blocked ? '<button class="btn ghost" data-a="unblock">Entsperren</button>' : '<button class="btn ghost" data-a="block">Sperren</button>',
      u.real ? '<button class="btn ghost bad" data-a="delete">Anonymisieren</button>' : '',
    ].join('');
    dlg.innerHTML = `<div class="dlg-head"><h2>${esc(u.name)} ${userBadges(u)}</h2><button class="x" id="dx" aria-label="Schließen">×</button></div>
      <dl class="facts"><div><dt>Vor- und Nachname</dt><dd>${esc(u.fullName || '–')}</dd></div><div><dt>E-Mail</dt><dd>${esc(u.email || 'Testperson ohne Konto')}</dd></div>
        <div><dt>Stadtteil</dt><dd>${esc(u.district)}</dd></div><div><dt>seit</dt><dd>${when(u.memberSince)}</dd></div>
        ${u.blocked && !gone ? `<div><dt>Grund der Sperre</dt><dd>${esc(u.blockedReason || '–')}</dd></div>` : ''}</dl>
      ${acts ? `<div class="row left">${acts}</div>` : ''}
      <section><h3>Buchungen (${d.bookingsTotal})${d.bookingsTotal > d.bookings.length ? ` <button class="link" data-all="buchungen">alle ${d.bookingsTotal} anzeigen</button>` : ''}</h3>
        ${d.bookings.length ? `<table class="list mini"><tbody>${d.bookings.map((b) => `<tr data-b="${esc(b.id)}"><td>${stBadge(b)}</td><td>${b.role === 'mieter' ? 'mietet' : 'vermietet'} <b>${esc(b.toolTitle)}</b></td><td class="nowrap">${when(b.start)} – ${when(b.end)}</td><td class="hide-sm">${guard(b)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Keine.</p>'}</section>
      <section><h3>Inserate (${u.tools})</h3>${d.tools.length ? `<p>${d.tools.map((t) => `${esc(t.title)} (${euro(t.price)}/Tag${t.deposit ? ', Kaution ' + euro(t.deposit) : ''})${t.locked ? ' <span class="bad">gesperrt</span>' : ''}`).join(' · ')}</p>` : '<p class="muted">Keine.</p>'}</section>
      <section><h3>Mails (${d.mailsTotal})${d.mailsTotal > d.mails.length ? ` <button class="link" data-all="mails">alle ${d.mailsTotal} anzeigen</button>` : ''}</h3>
        ${d.mails.length ? `<table class="list mini"><tbody>${d.mails.map(mailRow).join('')}</tbody></table>` : '<p class="muted">Keine.</p>'}</section>`;
    document.getElementById('dx').onclick = () => dlg.close();
    dlg.querySelectorAll('tr[data-b]').forEach((tr) => rowOpen(tr, () => openBooking(tr.dataset.b)));
    dlg.querySelectorAll('tr[data-m]').forEach((tr) => rowOpen(tr, () => toggleMail(tr)));
    dlg.querySelectorAll('[data-all]').forEach((b) => {
      b.onclick = () => {
        const key = b.dataset.all;
        Object.assign(state[key], { q: u.email || u.name, page: 1, filter: 'alle' }, key === 'mails' ? { kind: '' } : {});
        dlg.close(); setTab(key);
      };
    });
    dlg.querySelectorAll('[data-a]').forEach((b) => {
      b.onclick = async () => {
        const a = b.dataset.a, body = { action: a };
        if (a === 'block') { const r = prompt('Grund für die Sperre (sieht nur das Team):', ''); if (r === null) return; body.reason = r; }
        if (a === 'delete' && !confirm('Konto anonymisieren? Name, E-Mail und Passwort werden gelöscht, das Konto und seine Inserate gesperrt. Buchungen bleiben für die Auswertung. Das lässt sich nicht rückgängig machen.')) return;
        try { await api('users/' + encodeURIComponent(u.id), body); toast('Erledigt'); openUser(u.id); show(); } catch (e) { if (e.message !== '403') toast(e.message); }
      };
    });
    if (!dlg.open) dlg.showModal();
  }

  // ---------- Mails ----------
  const mailStatus = (m) => `<span class="dot ${m.status === 'fehler' ? 'bad' : m.status === 'gesendet' ? 'good' : ''}" title="${esc(m.status)}"></span>`;
  function mailRow(m) {
    return `<tr data-m="${esc(m.id)}" aria-expanded="false"><td>${mailStatus(m)}</td><td class="nowrap muted">${new Date(m.createdAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}</td>
      <td class="clip">${esc(m.to)}</td><td class="clip"><b>${esc(m.subject)}</b>${m.error ? ` <span class="bad">· ${esc(m.error)}</span>` : ''}</td><td class="hide-sm"><span class="tag">${esc(KIND[m.kind] || m.kind)}</span></td></tr>`;
  }
  async function toggleMail(tr) {
    const next = tr.nextElementSibling;
    if (next && next.classList.contains('mail-body')) { next.remove(); tr.setAttribute('aria-expanded', 'false'); return; }
    const m = await api('mails/' + encodeURIComponent(tr.dataset.m));
    const linkify = (t) => esc(t).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
    tr.insertAdjacentHTML('afterend', `<tr class="mail-body"><td colspan="5"><pre>${linkify(m.body)}</pre></td></tr>`);
    tr.setAttribute('aria-expanded', 'true');
  }
  async function mails() {
    const st = state.mails;
    const data = await load('mails', 'mails', { status: st.filter, kind: st.kind });
    const kinds = Object.entries(data.kinds || {}).sort((a, b) => b[1] - a[1]);
    const kindSel = `<label class="inline">Art <select id="kind"><option value="">alle</option>${kinds.map(([k, n]) => `<option value="${esc(k)}" ${st.kind === k ? 'selected' : ''}>${esc(KIND[k] || k)} (${n})</option>`).join('')}</select></label>`;
    // Nach Tagen gruppiert, nur Betreff und Empfänger; den Text gibt es per Klick
    let lastDay = '', rows = '';
    for (const m of data.items) {
      const day = new Date(m.createdAt).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
      if (day !== lastDay) { rows += `<tr class="day"><th colspan="5">${day}</th></tr>`; lastDay = day; }
      rows += mailRow(m);
    }
    $main.innerHTML = `<div class="head"><h1>Mails</h1></div>
      ${data.counts.alle && !data.counts.gesendet ? '<p class="muted">„Nur gespeichert“: Es ist kein Mail-Schlüssel gesetzt, nichts wurde verschickt. Die Links in den Mails funktionieren trotzdem.</p>' : ''}
      ${toolbar('mails', data, 'Empfänger oder Betreff', kindSel)}
      ${data.items.length ? `<table class="list mails"><tbody>${rows}</tbody></table>` : '<p class="empty">Keine Mails in dieser Auswahl.</p>'}${pager(data)}`;
    document.getElementById('kind').onchange = (e) => { st.kind = e.target.value; st.page = 1; show(); };
    bindList('mails');
  }

  // ---------- Navigation ----------
  function setTab(t) {
    tab = t;
    document.querySelectorAll('#tabs button').forEach((x) => { if (x.dataset.tab === t) x.setAttribute('aria-current', 'page'); else x.removeAttribute('aria-current'); });
    show();
  }
  async function show() {
    // Fokus und Cursor im Suchfeld behalten, wenn die Liste neu gezeichnet wird
    const f = document.activeElement && document.activeElement.id === 'q' ? document.activeElement.selectionStart : null;
    try {
      await ({ uebersicht: overview, faelle: cases, nutzer: users, buchungen: bookings, mails }[tab])();
      const $q = document.getElementById('q');
      if (f != null && $q) { $q.focus(); $q.setSelectionRange(f, f); }
      if (tab !== 'faelle') api('bookings?status=faelle').then((l) => { document.getElementById('ncases').textContent = l.total || ''; }).catch(() => {});
    } catch (e) { if (e.message !== '403') $main.innerHTML = `<p class="bad">${esc(e.message)}</p>`; }
  }
  document.querySelectorAll('#tabs button').forEach((btn) => { btn.onclick = () => setTab(btn.dataset.tab); });
  show();
})();
