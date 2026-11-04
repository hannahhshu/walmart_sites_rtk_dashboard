CREATE TABLE `slack_lock_code_cleanup` (
	`id` integer PRIMARY KEY NOT NULL,
	`checked_at` integer NOT NULL,
	`last_error` text
);
--> statement-breakpoint
CREATE TABLE `slack_lock_code_messages` (
	`id` text PRIMARY KEY NOT NULL,
	`tower_id` text NOT NULL,
	`channel_id` text NOT NULL,
	`parent_ts` text NOT NULL,
	`code_message_ts` text,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`deleted_at` integer,
	`lease_until` integer DEFAULT 0 NOT NULL,
	`lease_id` text DEFAULT '' NOT NULL,
	`last_error` text
);
