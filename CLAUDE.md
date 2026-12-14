# Toolloop: Projektkontext für Claude Code

Sprache im Projekt: Deutsch. Antworten knapp und direkt.

## Projekt
- Data-Engineering-Gruppenprojekt (DHBW Stuttgart, Digital Business Management), Team aus 4 Personen.
- Idee: Mietplattform für Werkzeuge. Man vermietet, was man gerade nicht braucht.
- App-Name: **Toolloop** (nicht "Toollopp"). Slogan: **"Besorg's Dir beim Nachbarn."**
- Repo: https://github.com/DoctorPenguin1/toolloop (Zugriff aus Claude noch nicht verknüpft, siehe unten).
- Technikwahl ist frei. Konkrete Werkzeuge sind noch **nicht** festgelegt (Datenbank, Pipeline, Orchestrierung offen).

## Team und Vorgehen
- Vorgehen: Scrum, 4 Sprints, potenziell mehr (optional). Magisches Dreieck: Zeit, Qualität, Preis.
- Rollen: Patrick = Engineer (Developer), eine Person = Projektleiter (Scrum Master), eine Person = Präsentation (Product Owner). Vierte Person und Rolle: offen. Unklar, ob sie programmiert.
- Noch unbekannt: Projektlaufzeit in Wochen, Sprintlänge (im Deck als Vorschlag 2 Wochen), Definition of Done, Backlog.

## Funktionen der App (Stand Teamnotizen)
1. Vertrauen: Profile für Mieter und Vermieter, Bewertungen, Chat zwischen Mieter und Vermieter, Übergabeprotokoll.
2. Finden: Suchfeld für Produkte und Kategorien, Standort nur als Radius in km (nicht exakt), Produkte mit aktuellem Bild, Beschreibung und Zustand.
3. Geld: individuelle Mietpreise, Zahlungsabwicklung, Provision für die Plattform, Kaution bei Miete, Versicherung und Mietvertrag. Umsatzmodell ist noch offen.
4. Mehr: DIY-Inspiration für Homeprojekte (Materialliste, Video, Anleitung, benötigte Werkzeuge, evtl. Influencer-Verknüpfung), Logistikvorschläge (Leerfahrten, Umkreis, Versand, Abholung).

## MVP (Annahme, vom Team noch nicht bestätigt)
Profile, Toolprofil mit Zustand, Suche mit Umkreis, Buchungsanfrage, Bewertung, Buchungsstatus mit Puffertag und Übergabefotos. Später: Zahlung, Kaution, Schadensmeldung, Verspätungsgebühr, Versicherung, Mietvertrag, Chat, DIY, Logistik, Monetarisierung.
Der Wunsch des Teams: MVP so früh wie möglich.

## Roadmap (Vorschlag im Pitch)
- Sprint 1, Setup und Basis: Repo, Datenmodell, Profile, Toolprofile.
- Sprint 2, MVP: Suche, Anfrage, Bewertung, Buchungsstatus mit Puffertag und Fotos. Die App läuft.
- Sprint 3, Daten und Regeln: Pipeline, Datengenerator, Dashboard, Schadensmeldung, Verspätungsgebühr, Kaution einbehalten, Erinnerungen.
- Sprint 4, Finale: Preis- und Kautionsempfehlung, Feinschliff, Präsentation.
- Optional danach: Streitfall-Prüfung durch Admin, Schutzfonds, Zuverlässigkeits-Score.

## Rückgabe, Schaden und Verspätung (Vorschlag, vom Team noch nicht bestätigt)
Problem: Ein Werkzeug geht während der Miete kaputt, oder es kommt zu spät zurück und verschiebt alle Folgebuchungen.

Buchungsstatus: Angefragt, Bestätigt, Übergabe, Läuft, Rückgabe, Abgeschlossen. Abweichungen: Verspätet, Schaden gemeldet, Streitfall. Jeder Statuswechsel ist ein Event für die Datenpipeline.

Schaden:
- Pflichtfotos bei Übergabe und Rückgabe (Zustandsprotokoll), passt zu "Produkt mit aktuellem Bild und Zustand".
- Mieter meldet Defekt per Button mit Foto und Chat. Ohne eigenes Verschulden wird die Miete anteilig erstattet.
- Schaden durch den Mieter: Vermieter beziffert ihn, die Kaution deckt ihn, der Rest geht zurück.
- Streit: Admin-Prüfung anhand von Fotos und Chatverlauf.
- Werkzeug wird auf "gesperrt" gesetzt, Folgemieter werden informiert und kostenlos storniert.
- Schutzfonds (1 bis 2 % der Provision) nur als Konzept.

Verspätung:
- Automatischer Puffertag zwischen Buchungen, vom Vermieter einstellbar.
- Erinnerungen 24 Stunden vorher, am Rückgabetag und bei Verzug. Rückgabe gilt erst nach Bestätigung beider Seiten.
- Verlängerung per Button nur, wenn keine Folgebuchung existiert.
- Verspätungsgebühr: 1,5-facher Tagespreis, automatisch aus der Kaution.
- Folgemieter: kostenlos stornieren, App schlägt ähnliche Werkzeuge im Umkreis vor, Verursacher trägt die Entschädigung.
- Nicht-Rückgabe: ab Tag X Mahnung, Kaution einbehalten, Konto sperren, Eskalation an die Plattform.
- Zuverlässigkeits-Score fließt in die Bewertungen ein.

Dashboard: Verspätungs- und Schadensquote je Werkzeugkategorie, Empfehlung für Kaution und Puffer je Kategorie, Risikoprofile. Konkrete Werte (1,5x, Puffertag, Tag X) sind Platzhalter und müssen vom Team festgelegt werden.

## Architektur (Skizze des Teams)
Datenquellen (App-Ereignisse, Inserate, Profile, Buchungen, Bewertungen, Testdaten-Generator) → Cloud (Daten laden, bereinigen und prüfen, Datenmodell bauen, Zeitplan, Monitoring) ↔ Datenbank in drei Schichten (Rohdaten, bereinigt, Auswertung) → Dashboard (Nachfrage je Region, Auslastung je Tool, Preisempfehlung, Datenqualität).
Data-Engineering-Kern: Pipeline und Datenmodell. Echte Nutzerdaten gibt es nicht, ein Generator erzeugt realistische Testdaten.

## Marke
- Schrift: Space Grotesk (Überschriften), Inter (Text).
- Farben: Warngelb #FFC21A, Graphit #1F2326, Kreide #F6F3EC, Stahl #4A5156, Messing #D99A00, Sand #E4DED0, Linie #DDD7C9, Gelbhell #FFF0BF.
- Logo: gelbe Unendlichschleife mit Hammer (35° gedreht) im Kreuzungspunkt, Wortmarke "Tool" + "loop" (loop in Gelb). Hauptversion: Graphit-Hintergrund.

## App-Screens (Layout, noch ohne Code)
Suche (Karte, Filter, Liste), Detail, Buchung mit Zeitraum, Einstellen, Buchungen, Profil. Fotos sind Platzhalter.

## Bereits erstellt (claude.ai-Artefakte und Figma)
- Pitchdeck "Toolloop Pitchdeck": https://claude.ai/artifact/VsvLMXbLieypSfZQumxsgg
- Animierte Vortragsseite (9 Folien, inkl. Ablauf bei Schaden und Verspätung): https://claude.ai/artifact/AR93dNNsSg1a4vPhVSLg1p
- Logo-Board: https://claude.ai/artifact/Jc7R1sn8gUN7zAAyPbTpox
- Klickbares App-Layout: https://claude.ai/artifact/7u3VD85dmwVe5wocnYcdF8
- Figma-Datei "Toolloop App-Layout": https://www.figma.com/design/MrsGHbRczsZLUCQzH5BmlH

## Stand und offene Punkte
- Nicht angelegt: Repo-Gerüst, Backlog, Sprint-Board, CI.
- Offen: MVP-Umfang bestätigen, Projektlaufzeit, Rolle der vierten Person, Techniknamen, Umsatzmodell.
- GitHub-Konto war nicht mit Claude verknüpft, Repo-Zugriff blieb deshalb aus.

## Arbeitsregeln für Claude Code
- Keine Zugangsdaten, Tokens oder Passwörter ins Repo. Nutzer-Accounts legt der Nutzer selbst an.
- Nichts committen oder pushen, ohne dass der Nutzer es verlangt.
- Keine erfundenen Zahlen oder Techniknamen im Pitch. Unbekanntes als Platzhalter kennzeichnen.
- Vorschlag für den ersten Schritt: Repo-Gerüst mit README, Ordnerstruktur, Issue-Templates und Backlog für Sprint 1 und 2, sobald Laufzeit und MVP-Umfang feststehen.
