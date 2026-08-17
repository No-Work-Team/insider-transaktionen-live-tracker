import { sql } from "drizzle-orm";
import { index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const transactions = sqliteTable(
  "transactions",
  {
    id: text("id").primaryKey(),
    source: text("source", { enum: ["BaFin", "SEC"] }).notNull(),
    market: text("market", { enum: ["DAX", "S&P 500"] }).notNull(),
    issuer: text("issuer").notNull(),
    ticker: text("ticker"),
    isin: text("isin"),
    insiderName: text("insider_name").notNull(),
    role: text("role"),
    transactionType: text("transaction_type", {
      enum: ["Kauf", "Verkauf", "Sonstige"],
    }).notNull(),
    tradeDate: text("trade_date").notNull(),
    filingDate: text("filing_date").notNull(),
    shares: real("shares"),
    price: real("price"),
    currency: text("currency").notNull(),
    volume: real("volume").notNull(),
    sourceUrl: text("source_url").notNull(),
    accession: text("accession"),
    rawHash: text("raw_hash"),
    createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
    updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [
    index("idx_transactions_trade_date").on(table.tradeDate),
    index("idx_transactions_market_date").on(table.market, table.tradeDate),
    index("idx_transactions_type_date").on(table.transactionType, table.tradeDate),
    index("idx_transactions_issuer_type_date").on(
      table.issuer,
      table.transactionType,
      table.tradeDate,
    ),
    index("idx_transactions_accession")
      .on(table.accession)
      .where(sql`${table.accession} IS NOT NULL`),
  ],
);

export const sourceStatus = sqliteTable("source_status", {
  source: text("source", { enum: ["BaFin", "SEC"] }).primaryKey(),
  status: text("status", { enum: ["Bereit", "Aktuell", "Fehler"] })
    .notNull()
    .default("Bereit"),
  message: text("message"),
  lastAttemptAt: text("last_attempt_at"),
  lastSuccessAt: text("last_success_at"),
  recordsSeen: integer("records_seen").notNull().default(0),
  recordsWritten: integer("records_written").notNull().default(0),
});

export const settings = sqliteTable("settings", {
  id: integer("id").primaryKey().default(1),
  minVolume: real("min_volume").notNull().default(100000),
  medianMultiplier: real("median_multiplier").notNull().default(3),
  hardVolume: real("hard_volume").notNull().default(1000000),
  syncIntervalMinutes: integer("sync_interval_minutes").notNull().default(30),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

export const syncRuns = sqliteTable(
  "sync_runs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    trigger: text("trigger", { enum: ["manual", "scheduled", "startup"] })
      .notNull(),
    status: text("status", { enum: ["running", "success", "partial", "failed"] })
      .notNull(),
    startedAt: text("started_at").notNull().default(sql`CURRENT_TIMESTAMP`),
    finishedAt: text("finished_at"),
    insertedCount: integer("inserted_count").notNull().default(0),
    errorMessage: text("error_message"),
  },
  (table) => [index("idx_sync_runs_started_at").on(table.startedAt)],
);
