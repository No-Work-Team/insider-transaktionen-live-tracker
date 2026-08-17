"use client";

import { useMemo, useState, useTransition } from "react";
import type { DashboardData, TransactionRecord } from "@/lib/model";
import { saveSettingsAction, synchronizeAction } from "./actions";

const money = (value: number, currency: string, compact = false) =>
  new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency,
    maximumFractionDigits: compact ? 1 : 0,
    notation: compact ? "compact" : "standard",
  }).format(value);

const date = (value: string) =>
  new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }).format(
    new Date(`${value}T12:00:00Z`),
  );

export function Tracker({ initialData }: { initialData: DashboardData }) {
  const [data, setData] = useState(initialData);
  const [market, setMarket] = useState("Alle");
  const [kind, setKind] = useState("Alle");
  const [days, setDays] = useState(90);
  const [sort, setSort] = useState("date");
  const [query, setQuery] = useState("");
  const [alertsOnly, setAlertsOnly] = useState(false);
  const [selected, setSelected] = useState<TransactionRecord | null>(null);
  const [draftSettings, setDraftSettings] = useState(data.settings);
  const [notice, setNotice] = useState<string | null>(null);
  const [syncing, startSync] = useTransition();
  const [saving, startSave] = useTransition();

  const visible = useMemo(() => {
    const start = new Date();
    start.setDate(start.getDate() - days);
    const needle = query.trim().toLocaleLowerCase("de");
    return data.transactions
      .filter((row) => {
        const matchesQuery = !needle || [row.issuer, row.ticker, row.insiderName, row.role]
          .some((value) => value?.toLocaleLowerCase("de").includes(needle));
        return (
          (market === "Alle" || row.market === market) &&
          (kind === "Alle" || row.transactionType === kind) &&
          (!alertsOnly || row.isAlert) &&
          new Date(`${row.tradeDate}T23:59:59Z`) >= start &&
          matchesQuery
        );
      })
      .sort((a, b) => {
        if (sort === "volume") return b.volume - a.volume;
        if (sort === "deviation") return (b.deviation ?? 0) - (a.deviation ?? 0);
        if (sort === "alerts") return Number(Boolean(b.isAlert)) - Number(Boolean(a.isAlert)) || b.volume - a.volume;
        return b.filingDate.localeCompare(a.filingDate) || b.volume - a.volume;
      });
  }, [alertsOnly, data.transactions, days, kind, market, query, sort]);

  const buys = visible.filter((row) => row.transactionType === "Kauf");
  const sells = visible.filter((row) => row.transactionType === "Verkauf");
  const alerts = visible.filter((row) => row.isAlert);
  const eurBuys = buys.filter((row) => row.currency === "EUR").reduce((sum, row) => sum + row.volume, 0);
  const usdBuys = buys.filter((row) => row.currency === "USD").reduce((sum, row) => sum + row.volume, 0);
  const lastUpdated = data.sources
    .map((source) => source.lastSuccessAt)
    .filter((value): value is string => Boolean(value))
    .sort()
    .at(-1);

  function syncNow() {
    setNotice(null);
    startSync(async () => {
      try {
        const response = await synchronizeAction();
        setData(response.data);
        setDraftSettings(response.data.settings);
        setNotice(
          response.result.status === "success"
            ? `${response.result.insertedCount} Datensätze aus den Primärquellen verarbeitet.`
            : `Synchronisierung teilweise abgeschlossen: ${response.result.errors.join(" · ")}`,
        );
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Synchronisierung fehlgeschlagen.");
      }
    });
  }

  function saveRules() {
    setNotice(null);
    startSave(async () => {
      try {
        const next = await saveSettingsAction(draftSettings);
        setData(next);
        setDraftSettings(next.settings);
        setNotice("Alert-Regeln wurden dauerhaft gespeichert.");
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Speichern fehlgeschlagen.");
      }
    });
  }

  function exportCsv() {
    const lines = [
      ["Markt", "Unternehmen", "Ticker", "Insider", "Rolle", "Typ", "Handelstag", "Meldedatum", "Volumen", "Währung", "Quelle"],
      ...visible.map((row) => [row.market, row.issuer, row.ticker ?? "", row.insiderName, row.role ?? "", row.transactionType, row.tradeDate, row.filingDate, row.volume, row.currency, row.sourceUrl]),
    ];
    const content = `\uFEFF${lines.map((line) => line.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(";")).join("\n")}`;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
    link.download = `insider-transaktionen-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  return (
    <div className="shell">
      <header className="topbar">
        <a className="brand" href="#top" aria-label="Zur Übersicht">
          <span className="brand-mark"><i /><i /><i /></span>
          <span><strong>INSIDER</strong><small>TRANSAKTIONEN</small></span>
        </a>
        <nav aria-label="Hauptnavigation">
          <a href="#top">Übersicht</a><a href="#feed">Transaktionen</a><a href="#alerts">Alerts</a><a href="#sources">Quellen</a>
        </nav>
        <span className={`live ${data.stale ? "stale" : ""}`}>● {data.stale ? "Snapshot" : "Live"}</span>
        <button className="icon-button" type="button" onClick={exportCsv} aria-label="CSV exportieren">⇩</button>
      </header>

      <main id="top">
        <section className="hero">
          <div>
            <span className="eyebrow">MARKET INTELLIGENCE · DAX &amp; S&amp;P 500</span>
            <h1>Insider-Transaktionen<br /><em>früh erkennen.</em></h1>
            <p>Offizielle Directors’ Dealings und Form‑4‑Meldungen werden serverseitig zusammengeführt, dauerhaft gespeichert und nach ungewöhnlichem Kaufvolumen bewertet.</p>
          </div>
          <aside>
            <span>Letzte erfolgreiche Aktualisierung</span>
            <strong>{lastUpdated ? new Date(lastUpdated).toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" }) : "Startbestand geladen"}</strong>
            <small>Automatische Prüfung alle 30 Minuten · Speicher: {data.storage}</small>
            <button type="button" onClick={syncNow} disabled={syncing}>{syncing ? "↻ Synchronisiere …" : "↻ Jetzt aktualisieren"}</button>
          </aside>
        </section>

        {notice && <div className="notice" role="status">ⓘ {notice}<button onClick={() => setNotice(null)} aria-label="Hinweis schließen">×</button></div>}

        <section className="kpis" aria-label="Kennzahlen">
          <article><span>Transaktionen</span><strong>{visible.length}</strong><small>in den letzten {days} Tagen</small></article>
          <article className="green"><span>Kaufvolumen</span><strong>{money(eurBuys, "EUR", true)}{usdBuys ? ` · ${money(usdBuys, "USD", true)}` : ""}</strong><small>{buys.length} gemeldete Käufe</small></article>
          <article className="amber"><span>Volumen-Alerts</span><strong>{alerts.length}</strong><small>ungewöhnliche Käufe erkannt</small></article>
          <article><span>Kauf-/Verkaufsquote</span><strong>{buys.length} / {sells.length}</strong><small>{buys.length >= sells.length ? "Käufe überwiegen" : "Verkäufe überwiegen"}</small></article>
        </section>

        <section className="overview">
          <article className="panel chart-panel">
            <div className="panel-heading"><div><span className="eyebrow">VOLUMENVERLAUF</span><h2>Gemeldetes Transaktionsvolumen</h2></div><small>Letzte Meldungen</small></div>
            <div className="bars" aria-label="Volumen der letzten Transaktionen">
              {visible.slice(0, 24).reverse().map((row) => (
                <i key={row.id} className={row.transactionType === "Kauf" ? "buy" : "sell"} style={{ height: `${Math.max(7, Math.min(100, Math.log10(row.volume + 1) * 12))}%` }} title={`${row.issuer}: ${money(row.volume, row.currency)}`} />
              ))}
            </div>
            <div className="legend"><span><i className="buy" /> Käufe</span><span><i className="sell" /> Verkäufe</span></div>
          </article>

          <article className="panel" id="alerts">
            <div className="panel-heading"><div><span className="eyebrow">SIGNAL CENTER</span><h2>Aktive Kauf-Alerts</h2></div><b className="count">{alerts.length}</b></div>
            <div className="alert-list">
              {alerts.slice(0, 4).map((row) => <button key={row.id} type="button" onClick={() => setSelected(row)}><i>{row.ticker?.slice(0, 3) ?? row.issuer.slice(0, 2)}</i><span><b>{row.issuer}</b><small>{row.alertReason}</small></span><strong>{money(row.volume, row.currency, true)}</strong></button>)}
              {!alerts.length && <p>Keine ungewöhnlichen Käufe in der aktuellen Auswahl.</p>}
            </div>
          </article>
        </section>

        <section className="workspace" id="feed">
          <div className="workspace-title"><div><span className="eyebrow">TRANSAKTIONSFEED</span><h2>Alle Meldungen</h2><p>{visible.length} Ergebnisse aus offiziellen Primärquellen</p></div><button type="button" onClick={exportCsv}>⇩ CSV exportieren</button></div>
          <div className="filters">
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Unternehmen, Ticker oder Insider suchen" aria-label="Transaktionen durchsuchen" />
            <div className="segments" aria-label="Marktfilter">{["Alle", "DAX", "S&P 500"].map((value) => <button key={value} type="button" className={market === value ? "active" : ""} onClick={() => setMarket(value)}>{value}</button>)}</div>
            <select value={kind} onChange={(event) => setKind(event.target.value)} aria-label="Transaktionsart"><option>Alle</option><option>Kauf</option><option>Verkauf</option><option>Sonstige</option></select>
            <select value={days} onChange={(event) => setDays(Number(event.target.value))} aria-label="Zeitraum"><option value={30}>30 Tage</option><option value={90}>90 Tage</option><option value={180}>180 Tage</option><option value={365}>1 Jahr</option></select>
            <select value={sort} onChange={(event) => setSort(event.target.value)} aria-label="Sortierung"><option value="date">Neueste zuerst</option><option value="volume">Höchstes Volumen</option><option value="deviation">Stärkste Abweichung</option><option value="alerts">Alerts zuerst</option></select>
            <button type="button" className={alertsOnly ? "only active" : "only"} onClick={() => setAlertsOnly((value) => !value)}>● Nur Alerts</button>
          </div>
          <div className="table-wrap"><table><thead><tr><th>Unternehmen / Markt</th><th>Insider / Funktion</th><th>Art</th><th>Handelstag</th><th>Volumen</th><th>Abweichung</th><th>Quelle</th><th /></tr></thead><tbody>
            {visible.slice(0, 150).map((row) => <tr key={row.id} onClick={() => setSelected(row)}><td><div className="issuer"><i>{row.ticker?.slice(0, 3) ?? row.issuer.slice(0, 2)}</i><span><b>{row.issuer}</b><small>{row.ticker} · {row.market}</small></span></div></td><td><b>{row.insiderName}</b><small>{row.role ?? "Funktion nicht angegeben"}</small></td><td><em className={row.transactionType.toLowerCase()}>{row.transactionType === "Kauf" ? "↑" : row.transactionType === "Verkauf" ? "↓" : "·"} {row.transactionType}</em></td><td><b>{date(row.tradeDate)}</b><small>gemeldet {date(row.filingDate)}</small></td><td><strong>{money(row.volume, row.currency)}</strong>{row.price && <small>{money(row.price, row.currency)} je Aktie</small>}</td><td><span className={row.isAlert ? "deviation alert" : "deviation"}>{row.isAlert && "● "}{(row.deviation ?? 1).toFixed(1)}×</span></td><td><mark>{row.source}</mark></td><td>›</td></tr>)}
          </tbody></table>{visible.length > 150 && <p className="table-note">Die ersten 150 Treffer werden angezeigt. Export enthält alle {visible.length} Treffer.</p>}</div>
        </section>

        <section className="bottom" id="sources">
          <article className="panel"><div className="panel-heading"><div><span className="eyebrow">ALERT-REGELN</span><h2>Ungewöhnliche Käufe erkennen</h2></div></div><div className="settings">
            <label>Mindestvolumen<div><input type="number" value={draftSettings.minVolume} onChange={(event) => setDraftSettings({ ...draftSettings, minVolume: Number(event.target.value) })} /><b>EUR/USD</b></div></label>
            <label>Abweichung vom Median<div><input type="number" step="0.5" value={draftSettings.medianMultiplier} onChange={(event) => setDraftSettings({ ...draftSettings, medianMultiplier: Number(event.target.value) })} /><b>×</b></div></label>
            <label>Großvolumen immer melden<div><input type="number" value={draftSettings.hardVolume} onChange={(event) => setDraftSettings({ ...draftSettings, hardVolume: Number(event.target.value) })} /><b>EUR/USD</b></div></label>
          </div><div className="save"><p>Die Regeln werden in der Datenbank gespeichert und bei jedem Abruf angewendet.</p><button type="button" onClick={saveRules} disabled={saving}>{saving ? "Speichere …" : "Regeln speichern"}</button></div></article>
          <article className="panel source-panel"><div className="panel-heading"><div><span className="eyebrow">DATENQUELLEN</span><h2>Serverseitiger Quellenstatus</h2></div></div>{data.sources.map((source) => <div className="source" key={source.source}><i>{source.source[0]}</i><span><b>{source.source === "BaFin" ? "BaFin Directors’ Dealings" : "SEC EDGAR Form 4"}</b><small>{source.message ?? "Bereit für den Abruf"}</small></span><em className={source.status === "Fehler" ? "fail" : ""}>● {source.status}</em></div>)}<p className="source-note">Deduplizierung erfolgt über stabile Meldungs- und Transaktionskennungen. Der Scheduler prüft beide Quellen alle 30 Minuten.</p></article>
        </section>
      </main>

      <footer><b>Insider Transaktionen Live Tracker</b><span>Daten: BaFin · SEC EDGAR · Keine Anlageberatung. Angaben ohne Gewähr.</span></footer>

      {selected && <div className="backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setSelected(null)}><aside className="drawer" role="dialog" aria-modal="true" aria-label={`Details zu ${selected.issuer}`}><button className="close" type="button" onClick={() => setSelected(null)} aria-label="Schließen">×</button><div className="drawer-head"><i>{selected.ticker?.slice(0, 3) ?? selected.issuer.slice(0, 2)}</i><span><small>{selected.market}</small><h2>{selected.issuer}</h2><p>{selected.ticker}{selected.isin ? ` · ${selected.isin}` : ""}</p></span></div>{selected.isAlert && <div className="drawer-alert">● Volumen-Alert: {selected.alertReason}</div>}<div className="drawer-volume"><span>Gemeldetes Volumen</span><strong>{money(selected.volume, selected.currency)}</strong><small>{selected.shares ? `${new Intl.NumberFormat("de-DE").format(selected.shares)} Stück` : "Aggregiertes Meldevolumen"}</small></div><dl><div><dt>Insider</dt><dd>{selected.insiderName}</dd></div><div><dt>Funktion</dt><dd>{selected.role ?? "Nicht angegeben"}</dd></div><div><dt>Transaktion</dt><dd>{selected.transactionType}</dd></div><div><dt>Handelstag</dt><dd>{date(selected.tradeDate)}</dd></div><div><dt>Meldedatum</dt><dd>{date(selected.filingDate)}</dd></div><div><dt>Abweichung</dt><dd>{(selected.deviation ?? 1).toFixed(2)}× Median</dd></div></dl><a href={selected.sourceUrl} target="_blank" rel="noreferrer">Originalmeldung bei {selected.source} öffnen ↗</a></aside></div>}
    </div>
  );
}
