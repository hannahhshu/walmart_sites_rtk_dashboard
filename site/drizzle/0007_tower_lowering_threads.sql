CREATE TABLE `tower_lowering_threads` (
	`parent_ts` text PRIMARY KEY NOT NULL,
	`tower_id` text NOT NULL,
	`channel_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`lowered_at` integer
);
--> statement-breakpoint
INSERT OR IGNORE INTO tower_lowering_threads (parent_ts,tower_id,channel_id,created_at)
SELECT parent_ts,tower_id,channel_id,MIN(created_at) FROM slack_lock_code_messages GROUP BY parent_ts,tower_id,channel_id;
