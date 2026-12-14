# Toolloop – Web-App (MVP)

"Besorg's Dir beim Nachbarn." Mietplattform für Werkzeuge (Data-Engineering-Projekt, DHBW Stuttgart).

## Starten

### Als Web-App mit Server (empfohlen)

Python 3.9 oder neuer genügt. Das Skript legt beim ersten Start eine Python-Umgebung an und installiert FastAPI, Uvicorn, SQLAlchemy und den PostgreSQL-Treiber:

```bash
./start.sh
```

Danach http://localhost:8000 öffnen und eine Testperson wählen (Demo-Login ohne Passwort). Öffnet ihr ein zweites Fenster mit einer anderen Person (z. B. über http://127.0.0.1:8000, das hat eine eigene Anmeldung), seht ihr Anfragen, Statuswechsel und Nachrichten der anderen Seite nach wenigen Sekunden.

- Daten liegen lokal in `data/toolloop.db` (SQLite). Hochgeladene Fotos in `data/uploads/`. Beides ist nicht im Repo.
- Online mit PostgreSQL: Umgebungsvariable `DATABASE_URL` setzen, z. B. `postgresql://…`. Zugangsdaten nur als Umgebungsvariable, nie ins Repo. Ein Hosting-Anbieter ist noch nicht festgelegt.
- Für eine öffentliche Demo `ALLOW_RESET=0` und `ALLOW_EXPORT=0` setzen, damit niemand die Daten zurücksetzt oder alle Nachrichten exportiert.
- API-Dokumentation: http://localhost:8000/api/docs

### Ohne Server

Das Frontend läuft weiter auch allein (z. B. im claude.ai-Link). Findet es keinen Server, speichert es im Browser:

```bash
ruby -run -e httpd . -p 8123
```

## Umfang

Bedienung nach dem Muster eines Kleinanzeigen-Marktplatzes (Foto-Raster, Merken, Nachrichten), im Toolloop-Branding.

| Funktion | Wo |
|---|---|
| Foto-Raster mit Preis, Titel, Entfernung, Zustand | Suchen |
| Suche nach Text und Kategorie, Umkreis 1–15 km als Filter, Karte zuschaltbar | Suchen |
| Inserat mit Bildergalerie (wischen), Infotabelle, Anbieter, "Mehr von …" | Detail |
| Merken per Herz, Liste "Gemerkt" | überall, Profil › Gemerkt |
| Nachrichten pro Werkzeug und Person, ungelesen-Zähler | Nachrichten |
| Inserat mit bis zu 4 Fotos einstellen | Einstellen |
| Buchungsanfrage mit Zeitraum; belegte Tage und Puffertage gesperrt; Anfrage und Statuswechsel erscheinen auch im Chat | Mieten anfragen |
| Buchungsstatus Angefragt → Bestätigt → Übergabe → Läuft → Rückgabe → Abgeschlossen, mit Schrittleiste und Hinweis, wer dran ist | Buchungen |
| Übergabe (Vermieter) und Rückgabe (Mieter) nur mit Zustandsfoto; die Gegenseite bestätigt; Zustandsprotokoll mit beiden Fotosätzen | Buchungen |
| "Verspätet", wenn eine laufende Miete über das Enddatum geht; die Tage bleiben bis heute gesperrt | Buchungen |
| Puffer zwischen zwei Mieten (0 bis 3 Tage, Standard 1) je Werkzeug | Einstellen, eigenes Inserat |
| Gegenseitige Bewertung nach Abschluss | Buchungen |
| Profile mit Bewertungsschnitt, Inseraten, Bewertungen | Profil |

Chat ist laut Roadmap eigentlich nach dem MVP geplant, wurde für den Prototyp aber vorgezogen.
Nicht enthalten (laut Roadmap Sprint 3 und später): Schadensmeldung, Verspätungsgebühr, Kaution, Erinnerungen, Streitfall, Zahlung, Versicherung, Mietvertrag, DIY, Logistik. Der Puffer-Standard von 1 Tag ist ein Platzhalter, bis das Team den Wert festlegt.

## Fotos

15 der 24 Testwerkzeuge haben ein Foto aus dem Team. Weitere Bilder legt ihr nach der Liste in `img/werkzeuge/LIESMICH.md` ab (`t1.jpg`, `t1-2.jpg` …), dann erscheinen sie automatisch. Fehlende Dateien zeigen "Foto folgt"; die 404-Meldungen dazu in der Browser-Konsole sind erwartbar.

Standort: Angezeigt werden nur Stadtteil und eine auf 0,5 km gerundete Entfernung. Auf der Karte ist die Lage verschoben, damit keine Adresse ablesbar ist.

## Daten

- `js/seed.js`: Testdaten-Generator mit festem Seed (10 Personen in Stuttgarter Stadtteilen, 24 Werkzeuge, Buchungen, Bewertungen). Alle Daten sind erfunden.
- `js/store.js`: Datenhaltung im Browser (`localStorage`), Tabellen `users`, `tools`, `bookings`, `reviews`, `messages`, `favorites`, `events`.
- `events` protokolliert App-Ereignisse (`search`, `tool_viewed`, `favorite_added`, `message_sent`, `booking_requested`, `booking_status_changed` mit `from`/`to`, `handover_documented`, `booking_extended`, `damage_reported`, `tool_unlocked`, `tool_buffer_changed`, `review_created`, `tool_created`, …). Das ist die Datenquelle "App-Ereignisse" aus der Architekturskizze.
- Profil › Prototyp: Nutzer wechseln (Mieter- und Vermieter-Sicht testen), alles als JSON in die Zwischenablage kopieren, Testdaten zurücksetzen.
- Routen sind einfache Anker (`#suche`, `#tool-t1`, `#buchen-t1`, `#buchungen-vermieten`, `#profil-u2`, `#nachrichten`, `#chat-t10-u9`, `#gemerkt`), damit sie auch im veröffentlichten claude.ai-Link funktionieren.

### Schaden und Verspätung

- **Verspätet:** Ist das Mietende vorbei und die Rückgabe fehlt, zeigt die Buchung „Verspätet“ und die bisherige Verspätungsgebühr (1,5 × Tagespreis je Tag, nur Anzeige). Das Werkzeug bleibt bis heute gesperrt.
- **Verlängern:** Der Mieter verlängert während der Miete um bis zu 14 Tage, aber nur bis zur nächsten Miete inklusive Puffertag. Überfällige Tage werden dann zum normalen Tagespreis berechnet.
- **Defekt melden (Mieter):** Mit Foto und Beschreibung während der Miete. Erkennt der Vermieter ihn an, gehen die nicht genutzten Tage zurück (nur Anzeige). Widerspricht er, wird es ein Streitfall.
- **Schaden melden (Vermieter):** Bei der Rückgabe statt „Rückgabe bestätigen“, mit Foto und Betrag. Die Kaution soll ihn decken (Zahlung folgt). Der Mieter kann widersprechen.
- **Sperre:** Nach jeder Meldung ist das Werkzeug gesperrt und aus der Suche verschwunden. Folgemieter werden kostenlos storniert, informiert und bekommen „Ähnliche in der Nähe“. Der Vermieter gibt es nach der Reparatur wieder frei.
- **Streitfall:** Wird markiert; die Prüfung durch einen Admin ist noch nicht gebaut.

Faktor 1,5 und 14 Tage sind Platzhalter aus CLAUDE.md und stehen als Konstanten in `backend/main.py` und `js/store.js`.

Mit Server liefert `GET /api/export` alle Tabellen inklusive `events` als JSON. Das ist die Rohdaten-Schicht für Pipeline und Dashboard in Sprint 3; alternativ liest die Pipeline direkt aus der Datenbank.

## Architektur

```
Browser (index.html, js/app.js)
   │  js/store.js: hält eine Kopie der Daten, zeigt Änderungen sofort an,
   │  schickt sie an den Server und fragt alle 8 s nach Neuem
   ▼
FastAPI (backend/main.py)  ── prüft Regeln: Zeitraum frei inkl. Puffer, wer welchen Schritt darf,
   │                           Pflichtfoto bei Übergabe/Rückgabe, Bewertung erst nach Abschluss
   ▼
Datenbank (SQLAlchemy)     ── SQLite lokal, PostgreSQL online; Tabelle events = App-Ereignisse
```

Der Server gibt fremde Daten nur so weit heraus, wie die App sie braucht: Wohnlagen anderer nur auf 0,5 km gerundet, fremde Buchungen nur mit Datum und Status, Nachrichten nur die eigenen.

## Dateien

```
index.html          Einstieg
css/app.css         Gestaltung (Markenfarben, Space Grotesk, Inter)
js/seed.js          Testdaten-Generator (Offline-Version)
js/store.js         Datenhaltung: lokal oder über den Server
js/app.js           Screens und Routing
backend/main.py     API, Geschäftsregeln, Auslieferung des Frontends
backend/models.py   Datenmodell (Tabellen)
backend/seed.py     Testdaten-Generator (gleicher Seed wie js/seed.js)
backend/db.py       Datenbankverbindung (SQLite oder PostgreSQL)
start.sh            Startskript
planung/            Projektplan als Import für monday.com
CLAUDE.md           Projektkontext für Claude Code
```
