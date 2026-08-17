# Insider Transaktionen Live Tracker

Statischer Export des öffentlich erreichbaren **Insider Transaktionen Live Trackers**.

- Märkte: DAX und S&P 500
- Quellen: BaFin Directors' Dealings und SEC EDGAR Form 4
- Funktionen: Kennzahlen, Volumen-Alerts, Suche, Filter, Sortierung und CSV-Export

## Lokal starten

Das Projekt benötigt für die statische Ansicht keinen Build-Schritt. Wegen der JavaScript-Module sollte es über einen lokalen HTTP-Server geöffnet werden:

```bash
python -m http.server 8000
```

Danach: http://localhost:8000/

## Inhalt

- `index.html` – Export der aktuell veröffentlichten Ansicht einschließlich des Daten-Snapshots
- `assets/` – JavaScript, Stylesheets und Schriftdateien der veröffentlichten Ansicht
- `prototype.html` – älterer, eigenständiger HTML-Prototyp aus der Projektbibliothek

## Einschränkungen

Dieses Repository enthält einen statischen Export der öffentlichen Website. Serverseitige Aktualisierungen, Datenbank, Scheduler und Hosting-spezifische Server-Actions der ursprünglichen Sites-Anwendung sind nicht enthalten. Die früher erzeugte Datei `director-dealings-docker.zip` war in der ursprünglichen Work-Unterhaltung nicht mehr abrufbar und wurde daher nicht als unvollständige oder vermeintliche Quelldatei übernommen.

Die angezeigten Daten dienen ausschließlich Informationszwecken und stellen keine Anlageberatung dar.
