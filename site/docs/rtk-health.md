# Informational site RTK health

Site RTK Health (30m) is a read-only column separate from operator-entered RTK Status. It lists the configured stations at the site, rather than guessing a station-to-physical-tower assignment. Existing lowering eligibility and NTRIP confirmation are unchanged; health is not a new permission or interlock. The user explicitly requested display only.

The dashboard reads POST /api/rtk-health at refresh and every five minutes while visible. It re-evaluates displayed freshness every 30 seconds. Authentication and same-origin checks apply; responses are private/no-store. Health-query failure clears old positive readings and shows Unavailable without discarding the tower/dock/ZIP directory. There is no database migration, health override, background health schedule or Slack health notification.

Data comes from TELEMETRY_SERVICE.ARCHIVE.RTCM3_CARRIER and BASE_STATION_STATUS_EVENT plus BIZ.DBT_STG.STG_LOCATION_SERVICE__METADATA_SITE. Exact four-digit Walmart store suffixes connect directory sites to metadata; duplicates, fewer than two distinct configured stations, or missing mappings cannot produce an overall Healthy badge. Legacy health additionally verifies the configured station UUID. Metadata sync timestamps are not treated as station observations: an unchanged mapping can legitimately have an old replication timestamp.

Zipline packet health follows the NOC source's threshold of at least 60 correction messages in a complete one-minute bucket. The newest two minutes are excluded; the archive watermark further backs evaluation off one minute so a partially exported minute is not used. Re-exported Kafka topic/partition/offset records are deduplicated. Legacy stations use their explicit is_healthy field and the earlier of message and station-update timestamps.

NOC source inspected at cloud commit d7a2bbf5ae4fa472d65b588387be07f7953afa15: services/network_operations_center/bff/services/rtk.go and app/src/components/modules/rtk/rtkHealthChart.ts. This column reproduces the packet-rate rule on archived telemetry; it is not a live NOC API connection or a claim of identical current NOC state. NOC itself uses the live telemetry query service. A Verify in NOC link points to the RTK module.

- Healthy: every identified station's latest usable observation is healthy and both observation and last-received evidence are no older than 30 minutes.
- Unhealthy: usable recent evidence explicitly reports unhealthy or the completed Zipline packet bucket is below 60 messages.
- Stale: usable observation or last-received evidence is older than 30 minutes.
- Unavailable: missing/ambiguous identity, missing telemetry, unverified legacy UUID, future/invalid timestamps, invalid response or source failure. Missing history is not evidence of health.

The overall site badge conservatively shows Unavailable before Stale before Unhealthy before Healthy; each station's own state remains visible. Healthy means a recent healthy complete observation, not continuous health throughout the preceding 30 minutes and not permission to disable NTRIP. Archive lag can legitimately make every station Stale. The UI displays observation times in America/Chicago. Live operational verification remains in NOC.

Implementation: lib/rtk-health.ts, app/api/rtk-health/route.ts, public/app.js, public/dashboard.html and public/styles.css. Tests in test/rtk-health.test.mjs cover freshness, source health, identity, malformed data, packet thresholds, escaped rendering, and unchanged lowering checks. Never invent a healthy observation or mutate real station configuration to test the column.
