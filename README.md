# Insider Transaktionen Live Tracker

Serverseitiger Live-Tracker für Directors’ Dealings aus BaFin und SEC EDGAR. Die Anwendung speichert Transaktionen und Einstellungen dauerhaft, erkennt auffällige Kaufvolumina und aktualisiert die Quellen automatisch.

## Funktionen

- Serverseitiger Abruf der offiziellen BaFin-CSV-Exporte und SEC-EDGAR-Form-4-Meldungen
- Persistente Cloudflare-D1-Datenbank für Transaktionen, Quellenstatus, Alert-Regeln und Synchronisierungsläufe
- Automatischer Scheduler alle 30 Minuten sowie manuelle Aktualisierung über Server Action und API
- Deduplizierung über stabile Transaktionskennungen
- Filter, Suche, Sortierung, Volumen-Alerts, Detailansicht und CSV-Export
- Datenschutzfreundliche Repository-Dokumentation ohne Verweis auf die ursprüngliche Hosting-Adresse

## Lokal starten

```bash
npm ci
npm run dev
```

Die Oberfläche ist anschließend unter `http://localhost:3000` verfügbar. Ohne lokale D1-Migration verwendet sie den mitgelieferten Daten-Snapshot als schreibgeschützten Startbestand.

## Datenbank

Das Schema liegt in `db/schema.ts`. Die generierten D1-Migrationen befinden sich im Ordner `drizzle/` und werden beim Sites-Deployment angewendet. Der Startbestand wurde aus dem vorherigen statischen Export nach `data/snapshot.json` übernommen.

## Server-Endpunkte

- `GET /api/transactions` – Dashboard-Daten, Quellenstatus und Alert-Regeln
- `POST /api/sync` – manueller Import beider Primärquellen
- `POST /api/settings` – persistente Aktualisierung der Alert-Regeln

Der Cloudflare Worker enthält zusätzlich einen geplanten Lauf für den 30-Minuten-Scheduler.

## Hinweise

Die SEC bittet automatisierte Clients um einen aussagekräftigen User-Agent und angemessene Abrufraten. Der Importer verwendet eine Repository-bezogene Kennung, verarbeitet nur eine begrenzte Zahl aktueller Form-4-Meldungen und ruft Dokumente in kleinen Batches ab.

Die angezeigten Daten dienen ausschließlich Informationszwecken und stellen keine Anlageberatung dar.
