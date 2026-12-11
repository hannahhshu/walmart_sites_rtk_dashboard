# Station MAC addresses

The Station MAC address column is tower-level and shares a cell across that tower's dock rows. Viewers can read it. Dashboard editors can edit or clear it through the same protected overrides API as RTK local IPs. Editing does not grant workflow approval or Site publishing access.

Initial addresses were imported on December 11, 2026 from [RTK Computer Info](https://docs.google.com/spreadsheets/d/1I-n-FkpT-jwrq4A9kgediGrT4GKjmMFH9S0XmijB_bo/edit?gid=1640054386), columns F/G (tower) and I (MAC), matched by exact tower ID. The initial mapping contains 36 addresses in `STATION_MAC_BY_TOWER` in `public/app.js`. This is an initial import, not an ongoing Sheets or Peplink integration. The source sheet is read-only in this task.

The sheet lists Royse City's second station as tower 222. Never assign its MAC to tower 224 by site, row order or station number. Unmapped towers display Not recorded until an editor enters a verified address or the exact source mapping is corrected.

Saved D1 overrides take priority over imported defaults, including an explicit empty string to clear an address. Migration 0018 adds only the nullable `station_mac_address` column; defaults remain outside migration history. Other saved tower values and workflow state are preserved.

The API accepts six colon- or hyphen-separated hexadecimal byte pairs, normalizes them to uppercase colon notation, and returns the persisted value for confirmation. Unauthorized writes and invalid addresses are rejected. The UI waits for acknowledgement and preserves the old address on failure. MAC edits use the existing refresh revision/pending-unit protections.

Relevant files: `public/app.js`, `public/dashboard.html`, `public/styles.css`, `db/schema.ts`, `drizzle/0018_station_mac_address.sql`, `app/api/live-tower-overrides/route.ts`, `app/api/live-tower-overrides/[towerId]/route.ts`, and `test/station-mac.test.mjs`.
