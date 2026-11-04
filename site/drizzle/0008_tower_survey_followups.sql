CREATE TABLE `tower_survey_followups` (
	`id` text PRIMARY KEY NOT NULL,
	`tower_id` text NOT NULL,
	`site_name` text NOT NULL,
	`parent_ts` text NOT NULL,
	`reminder_ts` text NOT NULL,
	`reminded_at` integer NOT NULL,
	`due_at` integer NOT NULL,
	`followup_ts` text
);
