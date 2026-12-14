// Testdaten-Generator für den Prototyp.
// Deterministisch (fester Seed), damit alle im Team dieselben Daten sehen.
// Alle Namen, Inserate, Buchungen und Bewertungen sind erfunden.
(function () {
  'use strict';

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Stadtteile mit grober Lage in km relativ zur Stuttgarter Mitte (x = Ost, y = Nord)
  const DISTRICTS = [
    { name: 'Stuttgart-Mitte', x: 0, y: 0 },
    { name: 'Stuttgart-West', x: -2.2, y: 0.4 },
    { name: 'Stuttgart-Süd', x: -0.6, y: -2.1 },
    { name: 'Stuttgart-Ost', x: 2.1, y: 0.2 },
    { name: 'Stuttgart-Nord', x: 0.2, y: 2.4 },
    { name: 'Bad Cannstatt', x: 3.6, y: 2.1 },
    { name: 'Degerloch', x: 0.3, y: -4.8 },
    { name: 'Feuerbach', x: -2.1, y: 4.9 },
    { name: 'Vaihingen', x: -6.4, y: -4.2 },
    { name: 'Zuffenhausen', x: 0.4, y: 7.2 },
  ];

  const USERS = [
    ['Jonas B.', 0], ['Markus K.', 1], ['Lena S.', 2], ['Aylin T.', 3], ['Tobias W.', 4],
    ['Sophie M.', 5], ['Daniel R.', 6], ['Mira H.', 7], ['Felix N.', 8], ['Nora L.', 9],
  ];

  const CATEGORIES = ['Bohren & Schrauben', 'Sägen', 'Schleifen', 'Garten', 'Leitern', 'Reinigung', 'Messen'];
  const CONDITIONS = ['Wie neu', 'Sehr gut', 'Gut', 'Gebraucht'];

  // [Titel, Kategorie, Preisspanne pro Tag, Beschreibung]
  const TEMPLATES = [
    ['Bohrhammer SDS-plus', 0, [7, 12], 'Für Beton und Mauerwerk. Bohrer 6, 8 und 10 mm liegen im Koffer.'],
    ['Akku-Schlagbohrschrauber 18 V', 0, [4, 7], 'Mit Akku und Ladegerät. Bohrt auch in Mauerwerk.'],
    ['Schlagbohrmaschine', 0, [4, 6], 'Mit Tiefenanschlag und Zusatzgriff.'],
    ['Stichsäge mit Pendelhub', 1, [5, 8], 'Fünf Sägeblätter für Holz und Metall.'],
    ['Säbelsäge', 1, [5, 8], 'Für Holz, Metall und Rückschnitt. Im Originalkarton.'],
    ['Kettensäge Benzin', 3, [15, 22], 'Für Brennholz und Baumschnitt. Schutzausrüstung bitte selbst mitbringen.'],
    ['Exzenterschleifer', 2, [5, 8], 'Schleifpapier in Körnung 80, 120 und 240 dabei.'],
    ['Winkelschleifer', 2, [5, 8], 'Großer Winkelschleifer zum Trennen und Schleifen. Scheiben bitte selbst mitbringen.'],
    ['Nass-Trockensauger 17 l', 5, [4, 6], 'Für Keller, Garage und Auto. Schlauch und Bodendüse dabei.'],
    ['Akku-Heckenschere', 3, [8, 14], 'Schnittlänge 50 cm, ein Akku.'],
    ['Motorsense mit Zubehör', 3, [12, 18], 'Mit Fadenkopf, Messern und Tragegurt.'],
    ['Rasentrimmer', 3, [6, 10], 'Für Rasenkanten und schwer erreichbare Stellen.'],
    ['Fenstersauger-Set', 5, [3, 5], 'Mit Sprühflasche, Wischbezügen und Reinigungsmittel.'],
    ['Aluleiter 3-teilig', 4, [6, 10], 'Bis ca. 6 m Arbeitshöhe, auch als Stehleiter nutzbar.'],
    ['Trittleiter 5 Stufen', 4, [2, 4], 'Leicht, passt in jeden Kofferraum.'],
    ['Rollgerüst', 4, [20, 30], 'Arbeitshöhe bis 4 m. Aufbau dauert etwa 20 Minuten.'],
    ['Hochdruckreiniger', 5, [10, 15], 'Mit Flächenreiniger für Terrassen.'],
    ['Teppichreiniger', 5, [12, 18], 'Reinigungsmittel bitte selbst mitbringen.'],
    ['Nass-Trockensauger Profi', 5, [6, 9], 'Großer Behälter, mit Adapter für Elektrowerkzeug.'],
    ['Kreuzlinienlaser', 6, [5, 9], 'Mit Stativ und Zieltafel.'],
    ['Hartbodenreiniger', 5, [6, 9], 'Saugt und wischt in einem Durchgang. Für Fliesen, Parkett und Laminat.'],
    ['Fliesenschneider 60 cm', 1, [6, 10], 'Manuell, für Fliesen bis 60 cm.'],
    ['Akku-Kehrmaschine', 5, [3, 5], 'Für Teppich und Hartboden, ohne Kabel.'],
    ['Bohrhammer SDS-max', 0, [15, 22], 'Für schwere Abbrucharbeiten. Meißel dabei.'],
  ];

  const REVIEW_TEXTS_RENTER = [
    'Alles hat geklappt, Werkzeug war sauber.',
    'Unkomplizierte Übergabe, gerne wieder.',
    'Hat genau gepasst für mein Projekt.',
    'Kurze Einweisung bekommen, sehr hilfreich.',
    'Pünktlich und freundlich.',
    'Funktioniert wie beschrieben.',
  ];
  const REVIEW_TEXTS_OWNER = [
    'Pünktlich zurückgebracht, alles bestens.',
    'Zuverlässige Mieterin, gerne wieder.',
    'Sorgfältig behandelt.',
    'Sehr angenehmer Kontakt.',
  ];

  function iso(d) {
    const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
  function addDays(d, n) { const c = new Date(d); c.setDate(c.getDate() + n); return c; }

  function generate(today) {
    const rnd = mulberry32(42);
    const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
    const between = (a, b) => a + rnd() * (b - a);
    const int = (a, b) => Math.floor(between(a, b + 1));

    const users = USERS.map(([name, d], i) => {
      const dist = DISTRICTS[d];
      return {
        id: 'u' + (i + 1),
        name,
        district: dist.name,
        // Wohnort leicht gestreut, wird nie genau angezeigt
        x: +(dist.x + between(-0.6, 0.6)).toFixed(2),
        y: +(dist.y + between(-0.6, 0.6)).toFixed(2),
        memberSince: iso(addDays(today, -int(40, 400))),
      };
    });

    const tools = TEMPLATES.map((t, i) => {
      const owner = users[(i * 3 + 1) % users.length];
      return {
        id: 't' + (i + 1),
        ownerId: owner.id,
        title: t[0],
        category: CATEGORIES[t[1]],
        condition: pick(CONDITIONS),
        pricePerDay: int(t[2][0], t[2][1]),
        description: t[3],
        photos: [], // hochgeladene Fotos; Dateien in img/werkzeuge/ werden zusätzlich gesucht
        createdAt: iso(addDays(today, -int(5, 200))),
      };
    });

    const bookings = [];
    const reviews = [];
    let b = 0, r = 0;
    tools.forEach((tool) => {
      const n = int(0, 4);
      let cursor = addDays(today, -int(100, 160));
      for (let k = 0; k < n; k++) {
        let renter = pick(users);
        if (renter.id === tool.ownerId) renter = users[(users.indexOf(renter) + 1) % users.length];
        const days = int(1, 4);
        const start = addDays(cursor, int(2, 20));
        const end = addDays(start, days - 1);
        cursor = addDays(end, 1);
        if (end >= addDays(today, -6)) break; // Platz für laufende Mieten lassen
        const id = 'b' + (++b);
        bookings.push({
          id, toolId: tool.id, renterId: renter.id, ownerId: tool.ownerId,
          start: iso(start), end: iso(end), days, total: days * tool.pricePerDay,
          status: 'abgeschlossen', message: '', createdAt: iso(addDays(start, -int(1, 6))),
        });
        // Mieter bewertet meist, Vermieter seltener
        if (rnd() < 0.85) {
          reviews.push({
            id: 'r' + (++r), bookingId: id, fromId: renter.id, toId: tool.ownerId, toolId: tool.id,
            role: 'mieter', stars: rnd() < 0.7 ? 5 : int(3, 4), text: pick(REVIEW_TEXTS_RENTER), createdAt: iso(addDays(end, 1)),
          });
        }
        if (rnd() < 0.5) {
          reviews.push({
            id: 'r' + (++r), bookingId: id, fromId: tool.ownerId, toId: renter.id, toolId: tool.id,
            role: 'vermieter', stars: rnd() < 0.8 ? 5 : 4, text: pick(REVIEW_TEXTS_OWNER), createdAt: iso(addDays(end, 2)),
          });
        }
      }
    });

    // Ein paar künftige Buchungen, damit der Kalender belegte Tage zeigt
    // und die Vermieter-Ansicht offene Anfragen hat.
    const future = [
      { tool: 0, renter: 'u3', offset: 3, days: 2, status: 'bestaetigt' },
      { tool: 9, renter: 'u1', offset: 6, days: 1, status: 'bestaetigt' },
      { tool: 3, renter: 'u6', offset: 2, days: 2, status: 'angefragt' }, // Anfrage an u1
      { tool: 14, renter: 'u1', offset: 9, days: 3, status: 'angefragt' },
      // laufende Miete von u1, Übergabe mit Foto dokumentiert
      { tool: 16, renter: 'u1', offset: -2, days: 4, status: 'laeuft', handover: 'Mit Flächenreiniger, Lanze und Schlauch.' },
      // Rückgabe überfällig: Ende war gestern, zeigt den Status "Verspätet"
      { tool: 18, renter: 'u1', offset: -4, days: 3, status: 'laeuft', handover: 'Behälter leer und sauber.' },
    ];
    const messages = [];
    let m = 0;
    const at = (daysAgo, hh, mm) => { const d = addDays(today, -daysAgo); d.setHours(hh, mm, 0, 0); return d.toISOString(); };
    const msg = (toolId, fromId, toId, text, ts, kind) => messages.push({ id: 'm' + (++m), toolId, fromId, toId, text, ts, kind: kind || 'text' });

    future.forEach((f) => {
      const tool = tools[f.tool];
      const start = addDays(today, f.offset);
      const text = f.status === 'angefragt' ? 'Hallo, ich bräuchte das fürs Wochenende.' : '';
      const bk = {
        id: 'b' + (++b), toolId: tool.id, renterId: f.renter, ownerId: tool.ownerId,
        start: iso(start), end: iso(addDays(start, f.days - 1)), days: f.days, total: f.days * tool.pricePerDay,
        status: f.status, message: text, createdAt: iso(f.offset > 0 ? addDays(today, -1) : addDays(start, -3)),
      };
      if (f.handover) {
        // Testfoto aus img/werkzeuge als Zustandsfoto der Übergabe
        bk.handover = { photos: ['img/werkzeuge/' + tool.id + '.jpg'], note: f.handover, by: tool.ownerId, at: at(-f.offset, 17, 30) };
      }
      bookings.push(bk);
      if (text) msg(tool.id, f.renter, tool.ownerId, text, at(1, 18, 40));
    });

    // Beispiel-Unterhaltungen für den Nachrichten-Tab
    const t10 = tools[9], t14 = tools[13]; // Heckenschere (Felix N.), Aluleiter (Jonas B. = u1)
    msg(t10.id, 'u1', t10.ownerId, 'Hallo Felix, ist die Heckenschere nächste Woche noch frei?', at(4, 9, 12));
    msg(t10.id, t10.ownerId, 'u1', 'Ja, ist frei. Akku ist voll geladen dabei.', at(4, 10, 3));
    msg(t10.id, 'u1', t10.ownerId, 'Super, dann frage ich sie gleich an.', at(4, 10, 15));
    msg(t10.id, t10.ownerId, 'u1', 'Abholung ab 17 Uhr passt mir am besten. Die Adresse schicke ich dir am Vortag.', at(0, 8, 51));
    msg(t14.id, 'u5', t14.ownerId, 'Hi, passt die Leiter in einen Kombi? Ich will damit an die Dachrinne.', at(0, 7, 58));

    return { version: 3, currentUserId: 'u1', users, tools, bookings, reviews, messages, favorites: [], reads: {}, events: [] };
  }

  window.ToolloopSeed = { generate, CATEGORIES, CONDITIONS, iso, addDays };
})();
