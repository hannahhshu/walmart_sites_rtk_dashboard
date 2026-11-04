CREATE TABLE `tower_alert_monitor` (
  `id` integer PRIMARY KEY NOT NULL,
  `state_json` text NOT NULL,
  `lease_until` integer NOT NULL DEFAULT 0,
  `lease_id` text NOT NULL DEFAULT ''
);
