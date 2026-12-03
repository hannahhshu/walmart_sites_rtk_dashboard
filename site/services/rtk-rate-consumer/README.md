# RTK Kafka rate backend

Status: implemented and locally tested. Not connected to production Kafka or deployed. The real wire decoder, broker access, and company hosting must be confirmed before activation. The existing Site continues to display explicitly delayed Snowflake readings until configured.

## What runs where

Run one container replica in a company environment with access to Kafka. It consumes the fixed `comms-rtcm3` topic in a dedicated approved consumer group. It never produces Kafka messages or modifies source data. Kafka group offset commits are the only Kafka writes. Do not use an existing operational consumer group.

Expose its port 8080 behind an approved HTTPS ingress. The authenticated Site backend calls `GET /v1/rtk-rates`; browsers never call the service or see credentials. `GET /healthz` only reports process liveness; `/readyz` requires the API bearer token and reports whether a complete window is usable. Do not expose Kafka brokers publicly or disable TLS verification.

## Inputs needed from Kaushik/Cal

- Production Kafka bootstrap broker addresses, TLS/CA details, network/VPC requirements, topic read/describe access, and a dedicated group ID with read/describe/offset-commit permissions.
- The actual `comms-rtcm3` serialization/schema, schema registry or generated protobuf/Avro definitions if relevant, station ID field/key, source timestamp units, and RTCM bytes encoding. Request a sanitized example through the approved internal channel.
- Confirm whether a Kafka record contains a complete bundle, a fragment, or messages from multiple stations. The included counter requires complete, CRC-valid RTCM3 bundles; fragments need an adapter that safely reassembles them before counting.
- Confirm the authoritative station-ID to site/tower inventory, including missing second-station IDs. The Site currently uses Location Service metadata plus the owner-selected Zerp station tags.
- Approved container hosting, HTTPS ingress, owner, secret store and monitoring. Authentication implemented here supports TLS/mTLS and SASL PLAIN/SCRAM over TLS; IAM/OAuth or other company authentication requires the corresponding approved client adapter.

## Configuration

Provide environment variables through the host's secret/config system. Never commit values:

| Variable | Meaning |
|---|---|
| `KAFKA_BROKERS` | Comma-separated production bootstrap brokers |
| `KAFKA_GROUP_ID` | Dedicated approved group; never a producer's existing group |
| `KAFKA_CA_FILE` | Optional mounted custom CA file |
| `KAFKA_CERT_FILE`, `KAFKA_KEY_FILE` | Mounted mTLS certificate/key if required |
| `KAFKA_SASL_MECHANISM` | Optional `plain`, `scram-sha-256`, or `scram-sha-512` |
| `KAFKA_USERNAME`, `KAFKA_PASSWORD` | SASL credentials if used |
| `RTK_STATION_IDS` | Comma-separated verified station IDs; max 1000 |
| `RTK_DECODER_MODULE` | Explicit path to the approved decoder module |
| `RTK_API_TOKEN` | Random bearer token, at least 32 characters |
| `PORT` | HTTP port, default 8080 |

`src/json-adapter.mjs` is an EXAMPLE, not a verified production decoder. It expects JSON `{base_station_id, log_ts, rtcm3_packet:{data:"hex"}}`. The service will not start without explicit decoder selection. Adapt it to the confirmed schema. Export `decode(kafkaMessage)` returning `{stationId:string, observedAtMs:integerMilliseconds, bytes:Buffer}`. No payloads, Kafka credentials or tokens are logged.

Build from this directory with `docker build -t rtk-rate-consumer .`. Deploy via the team's normal pipeline; mount certificates and inject secrets at runtime. Configure automatic restart, a single replica, and alerts for readiness failures. No cloud resources or costs are created by this repository.

## Rate and failure rules

- Count each complete RTCM3 frame, not each Kafka record. Validate framing and CRC24Q. Deduplicate retries/replays by partition/offset.
- Divide the count in a complete 60-second event-time window by 60. End the window five seconds behind wall time to allow ordinary delivery latency. This matches the intended metric, but can differ slightly from Prometheus `rate()` extrapolation.
- Wait at least 65 seconds after assignment/rebalance. Readiness also requires this replica to own all topic partitions and to have caught up to broker high-watermarks within the last 15 seconds. Read-only broker probes run every five seconds. During startup, backlog, connection problems or a split assignment, readings are No data.
- A station never observed by this process remains No data. A previously observed station with no messages in the complete window can return zero only while the consumer is ready. Zero means no observed correction throughput, not proof that NTRIP was administratively disabled.
- Decode/CRC failures fail closed and stop progress; investigate the schema or bad record before restarting. Do not auto-skip unknown records or reset group offsets without the Kafka owner's approval.
- In-memory counters deliberately reset after restart; wait for a complete new window. Do not scale replicas without replacing the local aggregation with shared aggregation.

## Connect the existing Site

After production validation, add **Site secrets**, both with `is_secret=true`:

- `RTK_RATE_API_URL`: the approved `https://.../v1/rtk-rates` URL, without URL credentials, query string or fragment.
- `RTK_RATE_API_TOKEN`: the service's `RTK_API_TOKEN` value.

Sites geographic restrictions require reading them through `env.SECRET_RTK_RATE_API_URL.get()` and `env.SECRET_RTK_RATE_API_TOKEN.get()`. Publish after adding bindings. No Kafka credentials belong in Sites.

The Site uses Snowflake only for station identity mapping in Kafka mode, and refreshes Kafka health every 15 seconds while open. Each tower retains one status: 7+ Healthy, above zero/below 7 Unhealthy, zero Off, missing/invalid No data. Fractional values are not rounded up into Healthy. Labels distinguish Live Kafka from Snowflake archive. Once Kafka is configured, failures clear health and never silently display archive values as live. Slack workflows, lowering eligibility and saved RTK statuses are unchanged.

## Acceptance before calling it live

1. Confirm the decoder with actual sanitized records and compare frame counts with the topic owner.
2. Start against the approved topic/group and verify metadata permissions, TLS, full assignment and caught-up readiness after warmup.
3. Compare station rates with Grafana over the same minute. Test a known zero-throughput station and a station absent from the stream; absence must not be reported as zero.
4. Test disconnects, broker lag, rebalance and restart; the API must return No data until a complete trustworthy window is restored.
5. Verify the hosted Site reaches the authenticated HTTPS API and shows Live Kafka, one correct station per tower, recent Dallas timestamps and expected labels.
6. Verify unauthenticated API requests return 401, tokens are absent from browser responses, and production credentials are in secret stores only.

Run `npm test` here for backend tests and `node --test test/kafka-rtk-health.test.mjs test/rtk-health.test.mjs` from the Site root for the integration.
