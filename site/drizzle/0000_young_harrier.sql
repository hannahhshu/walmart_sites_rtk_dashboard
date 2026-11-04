CREATE TABLE `tower_overrides` (
	`tower_id` text PRIMARY KEY NOT NULL,
	`lock_code` text,
	`network_switch` text,
	`rtk_status` text,
	`updated_at` text NOT NULL
);
