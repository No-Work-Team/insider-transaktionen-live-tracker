import { getDb } from "@/db";
import { sourceStatus, transactions as transactionsTable } from "@/db/schema";
import { beginSyncRun, finishSyncRun, snapshotTransactions } from "./data";
import type { SourceName, TransactionRecord, TransactionType } from "./model";

const SEC_USER_AGENT =
  "No-Work-Team Insider Tracker https://github.com/No-Work-Team/insider-transaktionen-live-tracker";
const BAFIN_BASE = "https://portal.mvp.bafin.de/database/DealingsInfo/";
const SEC_FEED =
  "https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&type=4&owner=include&count=80&output=atom";

const daxByIsin = new Map(
  snapshotTransactions
    .filter((row) => row.market === "DAX" && row.isin)
    .map((row) => [row.isin!, row]),
);
const daxByIssuer = new Map(
  snapshotTransactions
    .filter((row) => row.market === "DAX")
    .map((row) => [row.issuer.toLocaleLowerCase("de"), row]),
);
const sp500Tickers = new Set(
  snapshotTransactions
    .filter((row) => row.market === "S&P 500" && row.ticker)
    .map((row) => row.ticker!.toUpperCase()),
);

function decodeEntities(value: string) {
  return value
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

function textBetween(xml: string, tag: string) {
  const match = xml.match(new RegExp(`<${tag}(?:\\s[^>]*)?>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${tag}>`, "i"));
  return match ? decodeEntities(match[1].replace(/<[^>]+>/g, "").trim()) : "";
}

function toIsoDate(value: string) {
  const german = value.match(/^(\d{2})\.(\d{2})\.(\d{4})/);
  if (german) return `${german[3]}-${german[2]}-${german[1]}`;
  const iso = value.match(/^\d{4}-\d{2}-\d{2}/);
  return iso ? iso[0] : new Date().toISOString().slice(0, 10);
}

function parseGermanMoney(value: string) {
  const currency = value.match(/\b(EUR|USD|GBP|CHF)\b/i)?.[1]?.toUpperCase() ?? "EUR";
  const number = value
    .replace(/[^0-9,.-]/g, "")
    .replaceAll(".", "")
    .replace(",", ".");
  return { value: Number(number) || 0, currency };
}

function parseCsv(text: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const input = text.replace(/^\uFEFF/, "");
  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];
    if (char === '"') {
      if (quoted && input[index + 1] === '"') {
        field += '"';
        index += 1;
      } else quoted = !quoted;
    } else if (char === ";" && !quoted) {
      row.push(field.trim());
      field = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && input[index + 1] === "\n") index += 1;
      row.push(field.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      field = "";
    } else field += char;
  }
  if (field || row.length) {
    row.push(field.trim());
    rows.push(row);
  }
  if (!rows.length) return [];
  const headers = rows[0];
  return rows.slice(1).map((values) =>
    Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""])),
  );
}

async function stableId(prefix: string, input: string) {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hash = [...new Uint8Array(digest)]
    .slice(0, 12)
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  return `${prefix}-${hash}`;
}

async function fetchText(url: string, headers?: HeadersInit) {
  const response = await fetch(url, {
    headers: {
      accept: "text/html,application/xml,text/csv;q=0.9,*/*;q=0.8",
      ...headers,
    },
  });
  if (!response.ok) throw new Error(`${response.status} ${response.statusText} für ${new URL(url).hostname}`);
  return response.text();
}

function typeFromBaFin(value: string): TransactionType {
  const normalized = value.toLocaleLowerCase("de");
  if (normalized.includes("kauf") || normalized.includes("erwerb")) return "Kauf";
  if (normalized.includes("verkauf") || normalized.includes("veräußer")) return "Verkauf";
  return "Sonstige";
}

async function fetchBaFin() {
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
  const csvDocuments: string[] = [];
  for (let index = 0; index < letters.length; index += 5) {
    const batch = letters.slice(index, index + 5);
    csvDocuments.push(
      ...(await Promise.all(
        batch.map((letter) => {
          const query = new URLSearchParams({
            emittentName: letter,
            zeitraum: "1",
            "d-4000784-e": "1",
            "6578706f7274": "1",
          });
          return fetchText(`${BAFIN_BASE}sucheForm.do?${query}`);
        }),
      )),
    );
  }

  const records: TransactionRecord[] = [];
  for (const csv of csvDocuments) {
    for (const row of parseCsv(csv)) {
      const issuer = row["Emittent"]?.trim();
      const isin = row["ISIN"]?.trim() || null;
      const known = (isin && daxByIsin.get(isin)) || daxByIssuer.get(issuer?.toLocaleLowerCase("de"));
      if (!issuer || !known) continue;
      const price = parseGermanMoney(row["Durchschnittspreis"] ?? "");
      const volume = parseGermanMoney(row["Aggregiertes Volumen"] ?? "");
      const tradeDate = toIsoDate(row["Datum des Geschäfts"] ?? "");
      const filingDate = toIsoDate(row["Mitteilungsdatum"] || row["Datum der Aktivierung"] || "");
      const signature = [
        issuer,
        isin,
        row["Meldepflichtiger"],
        row["Art des Geschäfts"],
        tradeDate,
        volume.value,
      ].join("|");
      records.push({
        id: await stableId("bafin", signature),
        source: "BaFin",
        market: "DAX",
        issuer,
        ticker: known.ticker,
        isin,
        insiderName: row["Meldepflichtiger"] || "Nicht angegeben",
        role: row["Position / Status"] || null,
        transactionType: typeFromBaFin(row["Art des Geschäfts"] ?? ""),
        tradeDate,
        filingDate,
        shares: price.value > 0 ? volume.value / price.value : null,
        price: price.value || null,
        currency: volume.currency || price.currency,
        volume: volume.value,
        sourceUrl: `${BAFIN_BASE}sucheForm.do?emittentName=${encodeURIComponent(issuer)}`,
        accession: null,
      });
    }
  }
  return records;
}

function atomEntries(feed: string) {
  return [...feed.matchAll(/<entry>([\s\S]*?)<\/entry>/gi)].map((match) => {
    const block = match[1];
    const link = block.match(/<link[^>]+href="([^"]+)"/i)?.[1] ?? "";
    return { link: decodeEntities(link), updated: textBetween(block, "updated") };
  });
}

function filingXmlUrl(indexHtml: string, indexUrl: string) {
  const links = [...indexHtml.matchAll(/href="([^"]+\.xml)"/gi)]
    .map((match) => decodeEntities(match[1]))
    .filter((href) => !/xsl|primary_doc\.xml/i.test(href));
  const preferred = links.find((href) => /form4|ownership|doc4|wk-form4/i.test(href)) ?? links[0];
  return preferred ? new URL(preferred, indexUrl).toString() : null;
}

function reportingRole(xml: string) {
  const title = textBetween(xml, "officerTitle");
  if (title) return title;
  if (textBetween(xml, "isDirector") === "1") return "Director";
  if (textBetween(xml, "isOfficer") === "1") return "Officer";
  if (textBetween(xml, "isTenPercentOwner") === "1") return "10% Owner";
  return "Reporting Owner";
}

async function parseSecFiling(entry: { link: string; updated: string }) {
  if (!entry.link) return [];
  const headers = { "User-Agent": SEC_USER_AGENT };
  const indexHtml = await fetchText(entry.link, headers);
  const xmlUrl = filingXmlUrl(indexHtml, entry.link);
  if (!xmlUrl) return [];
  const xml = await fetchText(xmlUrl, headers);
  const ticker = textBetween(xml, "issuerTradingSymbol").toUpperCase();
  if (!sp500Tickers.has(ticker)) return [];
  const issuer = textBetween(xml, "issuerName") || "Unbekannter Emittent";
  const insiderName = textBetween(xml, "rptOwnerName") || "Reporting Owner";
  const role = reportingRole(xml);
  const accession = entry.link.match(/(\d{10}-\d{2}-\d{6})/)?.[1] ?? null;
  const filingDate = toIsoDate(entry.updated);
  const blocks = [...xml.matchAll(/<nonDerivativeTransaction>([\s\S]*?)<\/nonDerivativeTransaction>/gi)];
  const rows: TransactionRecord[] = [];
  for (let index = 0; index < blocks.length; index += 1) {
    const block = blocks[index][1];
    const code = textBetween(block, "transactionCode").toUpperCase();
    const transactionType: TransactionType = code === "P" ? "Kauf" : code === "S" ? "Verkauf" : "Sonstige";
    const shares = Number(textBetween(textBetweenBlock(block, "transactionShares"), "value")) || null;
    const price = Number(textBetween(textBetweenBlock(block, "transactionPricePerShare"), "value")) || null;
    const tradeDate = toIsoDate(textBetween(textBetweenBlock(block, "transactionDate"), "value"));
    const volume = shares && price ? shares * price : 0;
    const signature = `${accession}|${index}|${ticker}|${tradeDate}|${shares}|${price}|${code}`;
    rows.push({
      id: await stableId("sec", signature),
      source: "SEC",
      market: "S&P 500",
      issuer,
      ticker,
      isin: null,
      insiderName,
      role,
      transactionType,
      tradeDate,
      filingDate,
      shares,
      price,
      currency: "USD",
      volume,
      sourceUrl: entry.link,
      accession,
    });
  }
  return rows;
}

function textBetweenBlock(xml: string, tag: string) {
  return xml.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "i"))?.[1] ?? "";
}

async function fetchSec() {
  const feed = await fetchText(SEC_FEED, { "User-Agent": SEC_USER_AGENT });
  const entries = atomEntries(feed).slice(0, 40);
  const rows: TransactionRecord[] = [];
  for (let index = 0; index < entries.length; index += 6) {
    const results = await Promise.allSettled(entries.slice(index, index + 6).map(parseSecFiling));
    for (const result of results) if (result.status === "fulfilled") rows.push(...result.value);
  }
  return rows;
}

async function persistSource(source: SourceName, records: TransactionRecord[]) {
  const db = getDb();
  const now = new Date().toISOString();
  for (let index = 0; index < records.length; index += 35) {
    const values = records.slice(index, index + 35).map((row) => ({
      id: row.id,
      source: row.source,
      market: row.market,
      issuer: row.issuer,
      ticker: row.ticker,
      isin: row.isin,
      insiderName: row.insiderName,
      role: row.role,
      transactionType: row.transactionType,
      tradeDate: row.tradeDate,
      filingDate: row.filingDate,
      shares: row.shares,
      price: row.price,
      currency: row.currency,
      volume: row.volume,
      sourceUrl: row.sourceUrl,
      accession: row.accession,
      updatedAt: now,
    }));
    await db.insert(transactionsTable).values(values).onConflictDoUpdate({
      target: transactionsTable.id,
      set: { updatedAt: now },
    });
  }
  await db
    .insert(sourceStatus)
    .values({
      source,
      status: "Aktuell",
      message: `${records.length} aktuelle Datensätze verarbeitet`,
      lastAttemptAt: now,
      lastSuccessAt: now,
      recordsSeen: records.length,
      recordsWritten: records.length,
    })
    .onConflictDoUpdate({
      target: sourceStatus.source,
      set: {
        status: "Aktuell",
        message: `${records.length} aktuelle Datensätze verarbeitet`,
        lastAttemptAt: now,
        lastSuccessAt: now,
        recordsSeen: records.length,
        recordsWritten: records.length,
      },
    });
  return records.length;
}

async function markSourceError(source: SourceName, error: unknown) {
  const message = error instanceof Error ? error.message.slice(0, 500) : "Unbekannter Quellenfehler";
  const now = new Date().toISOString();
  await getDb()
    .insert(sourceStatus)
    .values({ source, status: "Fehler", message, lastAttemptAt: now })
    .onConflictDoUpdate({
      target: sourceStatus.source,
      set: { status: "Fehler", message, lastAttemptAt: now },
    });
}

export async function synchronize(trigger: "manual" | "scheduled" | "startup" = "manual") {
  const runId = await beginSyncRun(trigger);
  const outcomes = await Promise.allSettled([
    fetchBaFin().then((rows) => persistSource("BaFin", rows)),
    fetchSec().then((rows) => persistSource("SEC", rows)),
  ]);
  const errors: string[] = [];
  let insertedCount = 0;
  for (const [index, outcome] of outcomes.entries()) {
    const source: SourceName = index === 0 ? "BaFin" : "SEC";
    if (outcome.status === "fulfilled") insertedCount += outcome.value;
    else {
      await markSourceError(source, outcome.reason);
      errors.push(`${source}: ${outcome.reason instanceof Error ? outcome.reason.message : "Fehler"}`);
    }
  }
  const status = errors.length === 0 ? "success" : errors.length === outcomes.length ? "failed" : "partial";
  await finishSyncRun(runId, status, insertedCount, errors.join(" | ") || undefined);
  return { status, insertedCount, errors };
}
