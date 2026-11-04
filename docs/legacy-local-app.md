# RTK site operations dashboard

A local dashboard for Walmart site records, tower positions, dock/ZIP mappings, and GSSO-entered RTK unit statuses.

## Run locally

Requires Node.js 20 or newer. In PowerShell, run `npm.cmd install` and then `npm.cmd start`. Open http://localhost:3000.

## Snowflake tower data

Copy `.env.example` to `.env` and fill in the settings approved by your Snowflake admin. The server reads `.env` at startup. The file is ignored by Git; never put real values in `.env.example` or browser code.

Required connection values are `SF_ACCOUNT`, `SF_USERNAME`, `SF_AUTHENTICATOR`, and `SF_WAREHOUSE`. Set only the credential field(s) required by the approved authenticator. `SF_ROLE` is optional and should only be supplied if your admin specifies it. The query fully qualifies the `BIZ.DBT` and `BIZ.DBT_STG` tables, so it does not assume a default database or schema.

Snowflake API endpoints remain available, but the dashboard no longer displays a separate RTK tagged towers table.

## Local RTK dashboard

The site directory contains Walmart locations only. Site IDs use the format **Walmart - number (city)**. It includes one row per tower, with ZIP IDs grouped under their associated dock IDs. The **Tower Position** control sits beside **RTK Status** and uses the same menu style; position and RTK status changes are saved locally. ZIPRTK units set to Down or In progress flag the site.

## API

- `GET /api/sites` returns the local site records.
- `PATCH /api/sites/:id` updates unit statuses for an existing site.
- `GET /api/rtk-towers` returns live Snowflake rows, or the saved snapshot if the live query fails.
- `GET /api/rtk-towers/snapshot` returns the saved tower snapshot.

The server binds to `127.0.0.1` by default. No Snowflake connection was tested until valid approved settings are configured.
