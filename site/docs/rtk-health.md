# Archived RTK message-rate health

Current operational overview: [manager guide](../../docs/MANAGER_HANDOFF.md). Some dated sections below describe superseded implementation decisions; use the manager guide and current code for roles, timers, lowering eligibility and active integrations.


Updated November 24, 2026. This replaces the earlier NOC packet-count/legacy Boolean rule.

Source reference: Grafana RTK Corrections panel 4, “Zipline Septentrio: Rtcm3 Messages per second”:
https://g-b49fe522df.grafana-workspace.us-west-2.amazonaws.com/d/bds1wdjhy3nk0a/rtk-corrections?orgId=1
The inspected production panel queries Prometheus with:
sum by(base_station_id) (rate(rtcm_messages_total{namespace="ntrip-caster-service"}[1m]))

The Site uses an archived approximation through its existing Snowflake read-only connection, not a Grafana API, browser session, or live Prometheus feed. Source tables: TELEMETRY_SERVICE.ARCHIVE.RTCM3_CARRIER and BIZ.DBT_STG.STG_LOCATION_SERVICE__METADATA_SITE. A count of archived messages in a complete minute divided by 60 can differ from Prometheus rate() counter extrapolation and from current live readings.

## Labels and scope

Per station: rate >=7 is Healthy; 0<rate<7 is Unhealthy; rate=0 is Disconnected. Do not round a sub-7 rate into Healthy. Disconnected describes zero archived correction throughput, not a verified NTRIP configuration change. Missing/malformed evidence is Unavailable, never synthesized as zero.

The existing Site RTK Health column remains a site-level aggregate. Both configured Zipline station IDs must be unique and have usable evidence. If either cannot be verified, the site is Unavailable; otherwise any Disconnected station makes the site Disconnected, then any Unhealthy station makes it Unhealthy; Healthy requires both rates >=7. This does not guess a station-to-physical-tower mapping. Point One/legacy is_healthy and status_val are not numeric RTCM rates and are no longer used in this panel. Anna and Bedford currently lack a second Zipline station ID in metadata and therefore remain Unavailable until that upstream mapping is complete.

## Message framing and archive coverage

A carrier row bundles multiple RTCM3 frames, and must not count as one correction message. The SQL walks the hex payload using RTCM3's D3 preamble, reserved header bits and 10-bit payload length, advancing payload length + 6 bytes. Only complete bundles that end exactly at the payload boundary are counted; malformed, partial or >128-frame bundles cannot produce Healthy, Unhealthy or Disconnected. Framing checks do not independently verify CRCs or GNSS solution quality.

Deduplicate archive re-exports by Kafka topic/partition/offset. Count frames only in the latest complete archive minute: exclude the newest two wall-clock minutes, and back off one minute from the archive watermark to avoid an incomplete exported minute. Query horizon remains three hours; there is no separate 30-minute expiry or Stale label. A station with known recent archive history but zero messages in the evaluation minute can be Disconnected. A station with no evidence anywhere in the horizon remains Unavailable, even if another station is delivering.

Verification queries:
- 01c8a274-080e-e74e-0296-83012028323b: stations 23, 28, 59 each decoded to 420 messages/minute (7/s) from 64–65 carrier rows.
- 01c8a281-080e-e451-0296-8301202a3483: full mapped-site query, including missing station evidence; final query additionally returns null rates for absent history.

## Operation

POST /api/rtk-health retains authentication, same-origin checks, private/no-store responses, and the existing five-minute visible-page refresh. It clears old values on failure. The cell shows Station 1 and Station 2 separately, including numeric msg/s, base-station IDs, and the complete-minute observation time in America/Chicago. These station numbers do not imply physical tower IDs. Display labels are Healthy (>=7), Unhealthy (>0 and <7), Off (zero), and No data (missing/unverifiable). A missing peer never hides an available station’s numeric rate. Fractional rates are truncated to two decimal places for display so a sub-7 rate cannot round into Healthy. Archive/delayed labeling is always visible. The site-level filter retains its existing aggregate rule; internal Disconnected/Unavailable values display as Off/No data.

Measured health stays informational and does not change lowering eligibility, editable RTK Status, NTRIP controls, Slack messages, survey timers, access permissions or saved monitor state. Column visibility preferences remain unchanged.

Tests in test/rtk-health.test.mjs exercise exact thresholds including fractions, explicit zero versus missing evidence, mapping ambiguity, malformed rates/bundles, actual recursive SQL framing on fixtures, frontend rendering/filtering and unchanged lowering checks.


## Tower-row display

Each tower cell now shows exactly one status. Per owner direction, the current Zerp tag `zip rtk station` selects metadata Zipline 1, and `#2 zip rtk station` selects Zipline 2. This is a tag-based correspondence, not a direct station-ID-to-tower foreign key. Missing/conflicting tags or missing/duplicate matching station records display No data; never fall back to the other station. Health filtering follows the selected station for each row. Site-level API aggregation is unchanged.

## Kafka live-rate integration

The standalone service and deployment handoff are in `services/rtk-rate-consumer/README.md`. This supersedes the abandoned, unpublished Grafana API draft. Configure Site secrets `RTK_RATE_API_URL` and `RTK_RATE_API_TOKEN` only after the service has passed production acceptance. Without both configured, the existing Snowflake source remains explicitly labeled as delayed. With Kafka configured, the Site reads live rate values from the authenticated HTTPS API and only station identity metadata from Snowflake. No Kafka credentials are stored in the Site. The live route validates readiness, message counts, timestamps, unique station IDs and source identity; missing data never becomes zero.


## Grafana HTTP integration — November 30, 2026

Prepared server path, not activated: no Grafana Site secret is configured and no authenticated production query has succeeded. Keep the Snowflake archive label until activation is verified. The cloud repo Grafana skill was read at `.codex/skills/grafana/SKILL.md`. Its attempted get-dashboard command failed because AWS profile `cloud_zipline_devs_prod` is absent locally; workspace HTTPS reachability alone succeeded. The shared Codex credential has not been copied into the Site.

Core Infra must provision approved read-only service-account access to the fixed workspace and production Prometheus datasource. It needs datasource metadata read and query permission; no dashboard writes or infrastructure mutations. Store the credential through Sites secrets as `GRAFANA_API_TOKEN`. Optional `GRAFANA_DATASOURCE_UID` disambiguates multiple production sources. Both are server-only `env.SECRET_<KEY>.get()` bindings. Do not paste tokens into source, chat, browser code, or logs. Never reuse personal Okta cookies. The Site may need republishing after adding secret keys.

`lib/grafana-rtk-health.ts` uses GET /api/datasources and POST /api/ds/query. It prefers exact `primary-production Prometheus`; otherwise only a unique `primary-production` Prometheus candidate is accepted. An explicit UID must still identify a production source. Do not hardcode saved UID `ahujVGr4z`: earlier inspection found it belonged to `legacy-007`, not the intended production source. Query: sum by(base_station_id) (rate(rtcm_messages_total{namespace="ntrip-caster-service"}[1m])). The query is fixed and instant; endpoints cannot be supplied by visitors.

When configured, Grafana takes precedence over the optional Kafka service. Snowflake supplies station identity metadata only; rates come from Grafana. No configured-live failure falls back silently to archive rates. Missing series, invalid samples, duplicate IDs, timestamps older than two minutes, and future timestamps produce No data. Explicit measured zero is Off; >0 and <7 is Unhealthy; >=7 is Healthy. Each tower keeps its existing tag-to-station mapping. Visible pages refresh live data every 15 seconds. RTK status, lowering eligibility, NTRIP approvals, Slack workflows and saved monitor state are unchanged.

Activation checklist: (1) authorize the service account and configure the Site secret, (2) publish if needed, (3) confirm an authenticated real query resolves the production datasource and returns station-labelled current rates, (4) confirm the published RTK Health column says Live Grafana, shows one mapped station per tower and matches the same Grafana panel/time, (5) check missing/off samples and token failure remain No data. Do not declare this integration live before these checks pass.


## Missing station metadata repair — November 30, 2026

The Active RTK Base Stations registry (https://flyzipline.atlassian.net/wiki/spaces/GS/database/3936387130, snapshot v380) explicitly identifies station 66 as DFW-Anna-Tower264 and station 63 as DFW-Bedford-Tower139. Their Snowflake site metadata has blank ZIPLINE_BASE_STATION_ID_2 values, so the query previously excluded their packets even though the archive contains them. The metadata CTE now fills only those two missing slot-2 IDs from this verified registry. An assigned upstream ID always wins; no Snowflake or registry records are changed. This also repairs identity selection for optional Grafana/Kafka live mode.

Verification query 01c8c340-080e-dbb8-0296-830123fcd4ab returned 420 valid RTCM messages in the evaluation minute (7 msg/s) for both station 66 and station 63. These are archived measurements, not proof of current live NTRIP health. Other missing or ambiguous mappings remain No data; never infer their IDs from row order, neighboring tower numbers, or a site-wide rate.


## Empty archive carrier repair — November 30, 2026

Query 01c8c347-080e-e451-0296-830123fd4a97 found empty hex payloads for station 67 (Denton 317) and 26 (Red Oak 236). These contain zero RTCM frames; they are not malformed non-empty frames. Excluding them from the decoder made validBundles differ from carrierRows and incorrectly hid the whole minute. The recursive decoder now accepts an empty, non-null payload as a complete zero-frame bundle. Null, non-hex, odd-length, partial and over-limit payloads remain rejected. Missing station history still yields No data, not zero.

Corrected query 01c8c348-080e-e56e-0296-830123fd0dc3 returned 420 messages/minute (7 msg/s) for Denton IDs 35/67, Red Oak ID 26, Kaufman ID 79, and Terrell ID 20. No packets existed in the evaluated three-hour archive window for IDs 70 (Red Oak 235), 75 (Kaufman 101), or 74 (Terrell 157), so they remain No data. Their registry identities and Zerp tag slot mappings were checked; no fabricated readings or mapping substitutions were added.
