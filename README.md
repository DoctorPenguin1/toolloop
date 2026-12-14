# Toolloop – MVP-Prototyp

"Besorg's Dir beim Nachbarn." Klickbarer Prototyp der Mietplattform für Werkzeuge (Data-Engineering-Projekt, DHBW Stuttgart).

## Starten

Reines HTML, CSS und JavaScript, ohne Build-Schritt und ohne Abhängigkeiten. Wegen der Skript-Dateien braucht es einen lokalen Webserver:

```bash
ruby -run -e httpd . -p 8123
```

Danach http://localhost:8123 öffnen. Jeder andere statische Server (z. B. `python3 -m http.server`) funktioniert auch.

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
- `events` protokolliert App-Ereignisse (`search`, `tool_viewed`, `favorite_added`, `message_sent`, `booking_requested`, `booking_status_changed` mit `from`/`to`, `handover_documented`, `tool_buffer_changed`, `review_created`, `tool_created`, …). Das ist die Datenquelle "App-Ereignisse" aus der Architekturskizze.
- Profil › Prototyp: Nutzer wechseln (Mieter- und Vermieter-Sicht testen), alles als JSON in die Zwischenablage kopieren, Testdaten zurücksetzen.
- Routen sind einfache Anker (`#suche`, `#tool-t1`, `#buchen-t1`, `#buchungen-vermieten`, `#profil-u2`, `#nachrichten`, `#chat-t10-u9`, `#gemerkt`), damit sie auch im veröffentlichten claude.ai-Link funktionieren.

Der JSON-Export kann in Sprint 3 als Rohdaten-Schicht für Pipeline und Dashboard dienen.

## Dateien

```
index.html      Einstieg
css/app.css     Gestaltung (Markenfarben, Space Grotesk, Inter)
js/seed.js      Testdaten-Generator
js/store.js     Datenmodell und Speicher
js/app.js       Screens und Routing
CLAUDE.md       Projektkontext für Claude Code
```
