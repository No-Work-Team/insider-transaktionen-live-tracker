export type SourceName = "BaFin" | "SEC";
export type MarketName = "DAX" | "S&P 500";
export type TransactionType = "Kauf" | "Verkauf" | "Sonstige";

export interface TransactionRecord {
  id: string;
  source: SourceName;
  market: MarketName;
  issuer: string;
  ticker: string | null;
  isin: string | null;
  insiderName: string;
  role: string | null;
  transactionType: TransactionType;
  tradeDate: string;
  filingDate: string;
  shares: number | null;
  price: number | null;
  currency: string;
  volume: number;
  sourceUrl: string;
  accession: string | null;
  createdAt?: string;
  deviation?: number;
  isAlert?: boolean;
  alertReason?: string | null;
}

export interface TrackerSettings {
  minVolume: number;
  medianMultiplier: number;
  hardVolume: number;
  syncIntervalMinutes: number;
}

export interface TrackerSourceStatus {
  source: SourceName;
  status: "Bereit" | "Aktuell" | "Fehler";
  message: string | null;
  lastAttemptAt: string | null;
  lastSuccessAt: string | null;
  recordsSeen: number;
  recordsWritten: number;
}

export interface DashboardData {
  transactions: TransactionRecord[];
  settings: TrackerSettings;
  sources: TrackerSourceStatus[];
  stale: boolean;
  storage: "D1" | "Snapshot";
}

export const DEFAULT_SETTINGS: TrackerSettings = {
  minVolume: 100000,
  medianMultiplier: 3,
  hardVolume: 1000000,
  syncIntervalMinutes: 30,
};
