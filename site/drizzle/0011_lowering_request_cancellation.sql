ALTER TABLE `tower_lowering_threads` ADD `cancelled_at` integer;--> statement-breakpoint
ALTER TABLE `tower_ntrip_approvals` ADD `requester_email` text;--> statement-breakpoint
ALTER TABLE `tower_ntrip_approvals` ADD `cancelled_by` text;--> statement-breakpoint
ALTER TABLE `tower_ntrip_approvals` ADD `cancelled_at` integer;