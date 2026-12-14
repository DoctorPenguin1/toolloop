"""Testdaten-Generator (Python-Fassung von js/seed.js).

Deterministisch über einen festen Seed, damit alle im Team dieselben Daten sehen.
Alle Namen, Inserate, Buchungen und Bewertungen sind erfunden.
Wer Werkzeuge oder Texte ändert, ändert sie bitte in beiden Dateien
(js/seed.js bleibt für die Offline-Version ohne Server).
"""
from datetime import date, datetime, time, timedelta, timezone

M32 = 0xFFFFFFFF


def mulberry32(seed):
    """Gleicher Zufallsgenerator wie im Frontend (32-Bit-Arithmetik nachgebildet)."""
    a = seed & M32

    def imul(x, y):
        return (x * y) & M32

    def rnd():
        nonlocal a
        a = (a + 0x6D2B79F5) & M32
        t = imul(a ^ (a >> 15), 1 | a)
        t = ((t + imul(t ^ (t >> 7), 61 | t)) & M32) ^ t
        return ((t ^ (t >> 14)) & M32) / 4294967296

    return rnd


# Stadtteile mit grober Lage in km relativ zur Stuttgarter Mitte (x = Ost, y = Nord)
DISTRICTS = [
    ("Stuttgart-Mitte", 0, 0), ("Stuttgart-West", -2.2, 0.4), ("Stuttgart-Süd", -0.6, -2.1),
    ("Stuttgart-Ost", 2.1, 0.2), ("Stuttgart-Nord", 0.2, 2.4), ("Bad Cannstatt", 3.6, 2.1),
    ("Degerloch", 0.3, -4.8), ("Feuerbach", -2.1, 4.9), ("Vaihingen", -6.4, -4.2), ("Zuffenhausen", 0.4, 7.2),
]
USERS = [
    ("Jonas B.", 0), ("Markus K.", 1), ("Lena S.", 2), ("Aylin T.", 3), ("Tobias W.", 4),
    ("Sophie M.", 5), ("Daniel R.", 6), ("Mira H.", 7), ("Felix N.", 8), ("Nora L.", 9),
]
CATEGORIES = ["Bohren & Schrauben", "Sägen", "Schleifen", "Garten", "Leitern", "Reinigung", "Messen"]
CONDITIONS = ["Wie neu", "Sehr gut", "Gut", "Gebraucht"]

# (Titel, Kategorie, Preisspanne pro Tag, Beschreibung)
TEMPLATES = [
    ("Bohrhammer SDS-plus", 0, (7, 12), "Für Beton und Mauerwerk. Bohrer 6, 8 und 10 mm liegen im Koffer."),
    ("Akku-Schlagbohrschrauber 18 V", 0, (4, 7), "Mit Akku und Ladegerät. Bohrt auch in Mauerwerk."),
    ("Schlagbohrmaschine", 0, (4, 6), "Mit Tiefenanschlag und Zusatzgriff."),
    ("Stichsäge mit Pendelhub", 1, (5, 8), "Fünf Sägeblätter für Holz und Metall."),
    ("Säbelsäge", 1, (5, 8), "Für Holz, Metall und Rückschnitt. Im Originalkarton."),
    ("Kettensäge Benzin", 3, (15, 22), "Für Brennholz und Baumschnitt. Schutzausrüstung bitte selbst mitbringen."),
    ("Exzenterschleifer", 2, (5, 8), "Schleifpapier in Körnung 80, 120 und 240 dabei."),
    ("Winkelschleifer", 2, (5, 8), "Großer Winkelschleifer zum Trennen und Schleifen. Scheiben bitte selbst mitbringen."),
    ("Nass-Trockensauger 17 l", 5, (4, 6), "Für Keller, Garage und Auto. Schlauch und Bodendüse dabei."),
    ("Akku-Heckenschere", 3, (8, 14), "Schnittlänge 50 cm, ein Akku."),
    ("Motorsense mit Zubehör", 3, (12, 18), "Mit Fadenkopf, Messern und Tragegurt."),
    ("Rasentrimmer", 3, (6, 10), "Für Rasenkanten und schwer erreichbare Stellen."),
    ("Fenstersauger-Set", 5, (3, 5), "Mit Sprühflasche, Wischbezügen und Reinigungsmittel."),
    ("Aluleiter 3-teilig", 4, (6, 10), "Bis ca. 6 m Arbeitshöhe, auch als Stehleiter nutzbar."),
    ("Trittleiter 5 Stufen", 4, (2, 4), "Leicht, passt in jeden Kofferraum."),
    ("Rollgerüst", 4, (20, 30), "Arbeitshöhe bis 4 m. Aufbau dauert etwa 20 Minuten."),
    ("Hochdruckreiniger", 5, (10, 15), "Mit Flächenreiniger für Terrassen."),
    ("Teppichreiniger", 5, (12, 18), "Reinigungsmittel bitte selbst mitbringen."),
    ("Nass-Trockensauger Profi", 5, (6, 9), "Großer Behälter, mit Adapter für Elektrowerkzeug."),
    ("Kreuzlinienlaser", 6, (5, 9), "Mit Stativ und Zieltafel."),
    ("Hartbodenreiniger", 5, (6, 9), "Saugt und wischt in einem Durchgang. Für Fliesen, Parkett und Laminat."),
    ("Fliesenschneider 60 cm", 1, (6, 10), "Manuell, für Fliesen bis 60 cm."),
    ("Akku-Kehrmaschine", 5, (3, 5), "Für Teppich und Hartboden, ohne Kabel."),
    ("Bohrhammer SDS-max", 0, (15, 22), "Für schwere Abbrucharbeiten. Meißel dabei."),
]
REVIEW_TEXTS_RENTER = [
    "Alles hat geklappt, Werkzeug war sauber.", "Unkomplizierte Übergabe, gerne wieder.",
    "Hat genau gepasst für mein Projekt.", "Kurze Einweisung bekommen, sehr hilfreich.",
    "Pünktlich und freundlich.", "Funktioniert wie beschrieben.",
]
REVIEW_TEXTS_OWNER = [
    "Pünktlich zurückgebracht, alles bestens.", "Zuverlässige Mieterin, gerne wieder.",
    "Sorgfältig behandelt.", "Sehr angenehmer Kontakt.",
]


def iso(d: date) -> str:
    return d.isoformat()


def utc_iso(dt: datetime) -> str:
    """Zeitpunkt im Format von JavaScripts toISOString()."""
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.") + f"{dt.microsecond // 1000:03d}Z"


def generate(today: date) -> dict:
    rnd = mulberry32(42)

    def pick(arr):
        return arr[int(rnd() * len(arr))]

    def between(a, b):
        return a + rnd() * (b - a)

    def rint(a, b):
        return int(between(a, b + 1) // 1)

    def add(d, n):
        return d + timedelta(days=n)

    users = []
    for i, (name, di) in enumerate(USERS):
        dname, dx, dy = DISTRICTS[di]
        x = round(dx + between(-0.6, 0.6), 2)
        y = round(dy + between(-0.6, 0.6), 2)
        users.append({"id": f"u{i + 1}", "name": name, "district": dname, "x": x, "y": y,
                      "memberSince": iso(add(today, -rint(40, 400)))})

    tools = []
    for i, (title, cat, (lo, hi), desc) in enumerate(TEMPLATES):
        owner = users[(i * 3 + 1) % len(users)]
        tools.append({
            "id": f"t{i + 1}", "ownerId": owner["id"], "title": title, "category": CATEGORIES[cat],
            "condition": pick(CONDITIONS), "pricePerDay": rint(lo, hi), "description": desc,
            "photos": [], "bufferDays": 1, "createdAt": iso(add(today, -rint(5, 200))),
        })

    bookings, reviews = [], []
    b = r = 0
    for tool in tools:
        n = rint(0, 4)
        cursor = add(today, -rint(100, 160))
        for _ in range(n):
            renter = pick(users)
            if renter["id"] == tool["ownerId"]:
                renter = users[(users.index(renter) + 1) % len(users)]
            days = rint(1, 4)
            start = add(cursor, rint(2, 20))
            end = add(start, days - 1)
            cursor = add(end, 1)
            if end >= add(today, -6):  # Platz für laufende Mieten lassen
                break
            b += 1
            bid = f"b{b}"
            bookings.append({
                "id": bid, "toolId": tool["id"], "renterId": renter["id"], "ownerId": tool["ownerId"],
                "start": iso(start), "end": iso(end), "days": days, "total": days * tool["pricePerDay"],
                "status": "abgeschlossen", "message": "", "createdAt": iso(add(start, -rint(1, 6))),
            })
            if rnd() < 0.85:
                r += 1
                reviews.append({"id": f"r{r}", "bookingId": bid, "fromId": renter["id"], "toId": tool["ownerId"],
                                "toolId": tool["id"], "role": "mieter", "stars": 5 if rnd() < 0.7 else rint(3, 4),
                                "text": pick(REVIEW_TEXTS_RENTER), "createdAt": iso(add(end, 1))})
            if rnd() < 0.5:
                r += 1
                reviews.append({"id": f"r{r}", "bookingId": bid, "fromId": tool["ownerId"], "toId": renter["id"],
                                "toolId": tool["id"], "role": "vermieter", "stars": 5 if rnd() < 0.8 else 4,
                                "text": pick(REVIEW_TEXTS_OWNER), "createdAt": iso(add(end, 2))})

    messages = []

    def at(days_ago, hh, mm):
        return utc_iso(datetime.combine(add(today, -days_ago), time(hh, mm)).astimezone())

    def msg(tool_id, from_id, to_id, text, ts, kind="text"):
        messages.append({"id": f"m{len(messages) + 1}", "toolId": tool_id, "fromId": from_id, "toId": to_id,
                         "text": text, "ts": ts, "kind": kind})

    future = [
        dict(tool=0, renter="u3", offset=3, days=2, status="bestaetigt"),
        dict(tool=9, renter="u1", offset=6, days=1, status="bestaetigt"),
        dict(tool=3, renter="u6", offset=2, days=2, status="angefragt"),  # Anfrage an u1
        dict(tool=14, renter="u1", offset=9, days=3, status="angefragt"),
        dict(tool=16, renter="u1", offset=-2, days=4, status="laeuft", handover="Mit Flächenreiniger, Lanze und Schlauch."),
        dict(tool=18, renter="u1", offset=-4, days=3, status="laeuft", handover="Behälter leer und sauber."),
    ]
    for f in future:
        tool = tools[f["tool"]]
        start = add(today, f["offset"])
        text = "Hallo, ich bräuchte das fürs Wochenende." if f["status"] == "angefragt" else ""
        b += 1
        bk = {
            "id": f"b{b}", "toolId": tool["id"], "renterId": f["renter"], "ownerId": tool["ownerId"],
            "start": iso(start), "end": iso(add(start, f["days"] - 1)), "days": f["days"],
            "total": f["days"] * tool["pricePerDay"], "status": f["status"], "message": text,
            "createdAt": iso(add(today, -1) if f["offset"] > 0 else add(start, -3)),
        }
        if f.get("handover"):
            bk["handover"] = {"photos": [f"img/werkzeuge/{tool['id']}.jpg"], "note": f["handover"],
                              "by": tool["ownerId"], "at": at(-f["offset"], 17, 30)}
        bookings.append(bk)
        if text:
            msg(tool["id"], f["renter"], tool["ownerId"], text, at(1, 18, 40))

    t10, t14 = tools[9], tools[13]
    msg(t10["id"], "u1", t10["ownerId"], "Hallo Felix, ist die Heckenschere nächste Woche noch frei?", at(4, 9, 12))
    msg(t10["id"], t10["ownerId"], "u1", "Ja, ist frei. Akku ist voll geladen dabei.", at(4, 10, 3))
    msg(t10["id"], "u1", t10["ownerId"], "Super, dann frage ich sie gleich an.", at(4, 10, 15))
    msg(t10["id"], t10["ownerId"], "u1", "Abholung ab 17 Uhr passt mir am besten. Die Adresse schicke ich dir am Vortag.", at(0, 8, 51))
    msg(t14["id"], "u5", t14["ownerId"], "Hi, passt die Leiter in einen Kombi? Ich will damit an die Dachrinne.", at(0, 7, 58))

    return {"users": users, "tools": tools, "bookings": bookings, "reviews": reviews, "messages": messages}
