CREATE TABLE `settings` (
	`id` integer PRIMARY KEY DEFAULT 1 NOT NULL,
	`min_volume` real DEFAULT 100000 NOT NULL,
	`median_multiplier` real DEFAULT 3 NOT NULL,
	`hard_volume` real DEFAULT 1000000 NOT NULL,
	`sync_interval_minutes` integer DEFAULT 30 NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE `source_status` (
	`source` text PRIMARY KEY NOT NULL,
	`status` text DEFAULT 'Bereit' NOT NULL,
	`message` text,
	`last_attempt_at` text,
	`last_success_at` text,
	`records_seen` integer DEFAULT 0 NOT NULL,
	`records_written` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sync_runs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`trigger` text NOT NULL,
	`status` text NOT NULL,
	`started_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`finished_at` text,
	`inserted_count` integer DEFAULT 0 NOT NULL,
	`error_message` text
);
--> statement-breakpoint
CREATE INDEX `idx_sync_runs_started_at` ON `sync_runs` (`started_at`);--> statement-breakpoint
CREATE TABLE `transactions` (
	`id` text PRIMARY KEY NOT NULL,
	`source` text NOT NULL,
	`market` text NOT NULL,
	`issuer` text NOT NULL,
	`ticker` text,
	`isin` text,
	`insider_name` text NOT NULL,
	`role` text,
	`transaction_type` text NOT NULL,
	`trade_date` text NOT NULL,
	`filing_date` text NOT NULL,
	`shares` real,
	`price` real,
	`currency` text NOT NULL,
	`volume` real NOT NULL,
	`source_url` text NOT NULL,
	`accession` text,
	`raw_hash` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_transactions_trade_date` ON `transactions` (`trade_date`);--> statement-breakpoint
CREATE INDEX `idx_transactions_market_date` ON `transactions` (`market`,`trade_date`);--> statement-breakpoint
CREATE INDEX `idx_transactions_type_date` ON `transactions` (`transaction_type`,`trade_date`);--> statement-breakpoint
CREATE INDEX `idx_transactions_issuer_type_date` ON `transactions` (`issuer`,`transaction_type`,`trade_date`);--> statement-breakpoint
CREATE UNIQUE INDEX `idx_transactions_accession_unique` ON `transactions` (`accession`,`id`) WHERE "transactions"."accession" IS NOT NULL;