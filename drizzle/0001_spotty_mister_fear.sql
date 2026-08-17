DROP INDEX `idx_transactions_accession_unique`;--> statement-breakpoint
CREATE INDEX `idx_transactions_accession` ON `transactions` (`accession`) WHERE "transactions"."accession" IS NOT NULL;--> statement-breakpoint
PRAGMA optimize;
