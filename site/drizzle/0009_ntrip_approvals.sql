CREATE TABLE `tower_ntrip_approvals` (
	`parent_ts` text PRIMARY KEY NOT NULL,
	`id` text NOT NULL,
	`tower_id` text NOT NULL,
	`site_name` text NOT NULL,
	`requester` text NOT NULL,
	`created_at` integer NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`confirmed_by` text,
	`confirmed_at` integer
);
