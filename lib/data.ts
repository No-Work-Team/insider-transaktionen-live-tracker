import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import {
  settings as settingsTable,
  sourceStatus,
  syncRuns,
  transactions as transactionsTable,
} from "@/db/schema";
import snapshot from "@/data/snapshot.json";
import {
  DEFAULT_SETTINGS,
  type DashboardData,
  type TrackerSettings,
  type TrackerSourceStatus,
  type TransactionRecord,
} from "./model";

const snapshotTransactions = (snapshot.transactions as TransactionRecord[]).map(normalizeTransaction);

function normalizeTransaction(row: TransactionRecord): TransactionRecord {
  return {
    id: row.id,
    source: row.source,
    market: row.market,
    issuer: row.issuer,
    ticker: row.ticker ?? null,
    isin: row.isin ?? null,
    insiderName: row.insiderName,
    role: row.role ?? null,
    transactionType: row.transactionType,
    tradeDate: row.tradeDate,
    filingDate: row.filingDate,
    shares: row.shares ?? null,
    price: row.price ?? null,
    currency: row.currency,
    volume: Number(row.volume) || 0,
    sourceUrl: row.sourceUrl,
    accession: row.accession ?? null,
    createdAt: row.createdAt,
  };
}

function withAlerts(rows: TransactionRecord[], settings: TrackerSettings) {
  const histories = new Map<string, number[]>();
  for (const row of rows) {
    const key = `${row.issuer}\u0000${row.transactionType}`;
    const values = histories.get(key) ?? [];
    values.push(row.volume);
    histories.set(key, values);
  }

  return rows.map((row) => {
    const values = [...(histories.get(`${row.issuer}\u0000${row.transactionType}`) ?? [])]
      .sort((a, b) => a - b);
    const middle = Math.floor(values.length / 2);
    const median = values.length
      ? values.length % 2
        ? values[middle]
        : (values[middle - 1] + values[middle]) / 2
      : row.volume;
    const deviation = median > 0 ? row.volume / median : 1;
    const thresholdAlert =
      row.transactionType === "Kauf" &&
      row.volume >= settings.minVolume &&
      deviation >= settings.medianMultiplier;
    const hardAlert =
      row.transactionType === "Kauf" && row.volume >= settings.hardVolume;
    return {
      ...row,
      deviation,
      isAlert: thresholdAlert || hardAlert,
      alertReason: hardAlert
        ? `Kaufvolumen über ${settings.hardVolume.toLocaleString("de-DE")}`
        : thresholdAlert
          ? `${deviation.toFixed(1)}× über dem Unternehmensmedian`
          : null,
    };
  });
}

function snapshotDashboard(): DashboardData {
  const snapshotSettings = {
    ...DEFAULT_SETTINGS,
    ...(snapshot.settings as Partial<TrackerSettings>),
    syncIntervalMinutes: 30,
  };
  const sources = (["BaFin", "SEC"] as const).map((source) => {
    const original = (snapshot.sources as Array<Record<string, unknown>>).find(
      (item) => item.source === source,
    );
    return {
      source,
      status: "Bereit" as const,
      message: "Startbestand aus dem veröffentlichten Snapshot",
      lastAttemptAt: null,
      lastSuccessAt: typeof original?.lastSuccessAt === "string" ? original.lastSuccessAt : null,
      recordsSeen: 0,
      recordsWritten: 0,
    };
  });
  return {
    transactions: withAlerts(snapshotTransactions, snapshotSettings),
    settings: snapshotSettings,
    sources,
    stale: true,
    storage: "Snapshot",
  };
}

export async function seedDatabase() {
  const db = getDb();
  await db
    .insert(settingsTable)
    .values({ id: 1, ...DEFAULT_SETTINGS })
    .onConflictDoNothing();

  for (const source of ["BaFin", "SEC"] as const) {
    await db
      .insert(sourceStatus)
      .values({ source, message: "Startbestand aus dem veröffentlichten Snapshot" })
      .onConflictDoNothing();
  }

  for (let index = 0; index < snapshotTransactions.length; index += 35) {
    const values = snapshotTransactions.slice(index, index + 35).map((row) => ({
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
      createdAt: row.createdAt,
    }));
    await db.insert(transactionsTable).values(values).onConflictDoNothing();
  }
}

export async function getDashboardData(): Promise<DashboardData> {
  try {
    const db = getDb();
    let rows = await db
      .select()
      .from(transactionsTable)
      .orderBy(desc(transactionsTable.filingDate), desc(transactionsTable.volume))
      .limit(2000);

    if (!rows.length) {
      await seedDatabase();
      rows = await db
        .select()
        .from(transactionsTable)
        .orderBy(desc(transactionsTable.filingDate), desc(transactionsTable.volume))
        .limit(2000);
    }

    const [savedSettings] = await db
      .select()
      .from(settingsTable)
      .where(eq(settingsTable.id, 1))
      .limit(1);
    const trackerSettings: TrackerSettings = savedSettings
      ? {
          minVolume: savedSettings.minVolume,
          medianMultiplier: savedSettings.medianMultiplier,
          hardVolume: savedSettings.hardVolume,
          syncIntervalMinutes: savedSettings.syncIntervalMinutes,
        }
      : DEFAULT_SETTINGS;
    const sources = (await db.select().from(sourceStatus)) as TrackerSourceStatus[];
    const latestSuccess = sources
      .map((source) => source.lastSuccessAt)
      .filter((value): value is string => Boolean(value))
      .sort()
      .at(-1);
    const stale = !latestSuccess || Date.now() - Date.parse(latestSuccess) > 45 * 60 * 1000;

    return {
      transactions: withAlerts(rows.map(normalizeTransaction), trackerSettings),
      settings: trackerSettings,
      sources,
      stale,
      storage: "D1",
    };
  } catch {
    return snapshotDashboard();
  }
}

export async function saveSettings(values: Partial<TrackerSettings>) {
  const next: TrackerSettings = {
    minVolume: Math.max(0, Number(values.minVolume) || DEFAULT_SETTINGS.minVolume),
    medianMultiplier: Math.max(1, Number(values.medianMultiplier) || DEFAULT_SETTINGS.medianMultiplier),
    hardVolume: Math.max(0, Number(values.hardVolume) || DEFAULT_SETTINGS.hardVolume),
    syncIntervalMinutes: 30,
  };
  const db = getDb();
  await db
    .insert(settingsTable)
    .values({ id: 1, ...next, updatedAt: new Date().toISOString() })
    .onConflictDoUpdate({
      target: settingsTable.id,
      set: { ...next, updatedAt: new Date().toISOString() },
    });
  return getDashboardData();
}

export async function beginSyncRun(trigger: "manual" | "scheduled" | "startup") {
  const db = getDb();
  const [run] = await db.insert(syncRuns).values({ trigger, status: "running" }).returning();
  return run.id;
}

export async function finishSyncRun(
  id: number,
  status: "success" | "partial" | "failed",
  insertedCount: number,
  errorMessage?: string,
) {
  await getDb()
    .update(syncRuns)
    .set({
      status,
      insertedCount,
      errorMessage: errorMessage ?? null,
      finishedAt: new Date().toISOString(),
    })
    .where(eq(syncRuns.id, id));
}

export { snapshotTransactions };
