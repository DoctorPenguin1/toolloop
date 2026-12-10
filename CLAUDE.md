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
Profile, Toolprofil mit Zustand, Suche mit Umkreis, Buchungsanfrage, Bewertung. Später: Zahlung, Kaution, Versicherung, Mietvertrag, Chat, Übergabeprotokoll, DIY, Logistik, Monetarisierung.
Der Wunsch des Teams: MVP so früh wie möglich.

## Roadmap (Vorschlag im Pitch)
- Sprint 1, Setup und Basis: Repo, Datenmodell, Profile, Toolprofile.
- Sprint 2, MVP: Suche, Anfrage, Bewertung. Die App läuft.
- Sprint 3, Daten: Pipeline, Datengenerator, Dashboard.
- Sprint 4, Finale: Preisempfehlung, Feinschliff, Präsentation.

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
- Animierte Vortragsseite: https://claude.ai/artifact/AR93dNNsSg1a4vPhVSLg1p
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
