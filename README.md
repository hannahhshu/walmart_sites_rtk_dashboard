# Walmart RTK Site Dashboard

A local web dashboard for Walmart sites with RTK towers. It shows tower, dock, and ZIP mappings from Snowflake, plus RTK tags, ZIP last-seen time, RTK status, tower position, local IP address, and lock-code fields.

## Requirements

- Node.js 20 or newer
- npm (installed with Node.js)
- Snowflake account access to the tables listed in [Snowflake setup](#snowflake-setup) for live data

The dashboard can start without Snowflake credentials, but the live tower, dock, and ZIP data requires a working Snowflake connection.

## Run on Windows

Open PowerShell in the project folder and run:

```powershell
npm.cmd install
if (!(Test-Path .env)) { Copy-Item .env.example .env }
notepad .env
npm.cmd start
```

In `.env`, enter the Snowflake settings provided by your administrator, save the file, and start the server. If you edit `.env` while the server is running, stop it with **Ctrl+C** and run `npm.cmd start` again.

Open [http://localhost:3000](http://localhost:3000) on the same computer. To stop the website, return to the PowerShell window and press **Ctrl+C**.

## Run on macOS or Linux

From a terminal in the project folder:

```sh
npm install
test -f .env || cp .env.example .env
nano .env
npm start
```

Open [http://localhost:3000](http://localhost:3000) on the same computer. Stop the server with **Ctrl+C**.

## Snowflake setup

Copy `.env.example` to `.env` and set the connection values approved for your Snowflake user:

| Variable | Purpose |
| --- | --- |
| `SF_ACCOUNT` | Snowflake account identifier, commonly `organization-account` |
| `SF_USERNAME` | Your Snowflake login name, exactly as shown in Snowflake |
| `SF_AUTHENTICATOR` | The authentication method approved for your account, such as `EXTERNALBROWSER` |
| `SF_WAREHOUSE` | Warehouse with permission to run the dashboard query |
| `SF_ROLE` | Optional role, if your administrator specifies one |

Set only the credential fields needed by your approved authenticator. For browser SSO, the dashboard may show a **Sign in to Snowflake** link while it loads live data. Click it and finish signing in as the same user configured in `SF_USERNAME`. A username mismatch or unfinished browser sign-in prevents the live query from loading.

The live dashboard query reads:

- `BIZ.DBT_STG.STG_ZERP__CLOCKWORK_BOARD_ASSET_CACHE`
- `BIZ.DBT.P2_BAY_LOCATIONS`
- `BIZ.DBT.FCT_P2_SITE_CAPACITY`

Ask your Snowflake administrator for access to these tables, the warehouse, and the required role. The query filters to Walmart site paths, includes towers with Polaris RTK or ZIP RTK tags, uses active tower/dock assignments, and selects the latest ZIP per dock.

**Keep credentials private.** `.env` is ignored by Git. Do not put passwords, tokens, or private-key contents in `.env.example`, source code, screenshots, or browser code. Share `.env.example`, not `.env`, when setting up another checkout; each user should create their own `.env`.

## Data and dashboard behavior

- The live Snowflake query supplies Walmart site names, tower IDs, RTK tags, dock IDs, ZIP IDs, and ZIP last-seen timestamps.
- Existing local site records provide matching site details and any saved RTK status, tower position, IP, or lock code.
- RTK status and tower position changes are saved locally. Unmatched live towers save those values in `data/live-tower-overrides.json`.
- Lock codes are masked behind the reveal button. A blank lock-code field displays **Not recorded** when revealed.
- The server listens on `127.0.0.1` by default. The site is intended for use on the computer running the server; it is not exposed to the local network by default.

## API endpoints

- `GET /api/sites`: local site records and saved site details
- `PATCH /api/sites/:id`: update status or tower position for a saved site
- `GET /api/live-tower-overrides`: saved overrides for live towers without a local site record
- `PATCH /api/live-tower-overrides/:towerId`: save RTK status or tower position for an unmatched live tower
- `GET /api/rtk-dock-zips`: run the current live Snowflake tower/dock/ZIP query
- `GET /api/rtk-towers`: run the separate Snowflake RTK tower query; uses the saved snapshot if the live query fails
- `GET /api/rtk-towers/snapshot`: read the saved RTK tower snapshot
- `GET /api/snowflake-login`: provide the temporary browser sign-in link during SSO

## Troubleshooting

- **`npm` is blocked in PowerShell:** use `npm.cmd` as shown above.
- **Port 3000 is already in use:** stop the other server with **Ctrl+C**, then start this one again.
- **Snowflake says the signed-in user differs:** sign out of the browser session and sign in with the exact login configured in `SF_USERNAME`.
- **The Snowflake sign-in times out:** reload the dashboard and click **Sign in to Snowflake** while the query is starting.
- **Snowflake access or query errors:** confirm the account identifier, username, authenticator, warehouse, role, and table permissions in `.env` with your administrator. Restart the server after editing `.env`.
- **The page looks unchanged after an update:** hard-refresh the browser with **Ctrl+F5** on Windows or **Cmd+Shift+R** on macOS.

## Slack raised-tower notifications

To send a Slack message after a tower changes from Lowered to Raised:

1. Create a Slack app in the workspace and enable an Incoming Webhook.
2. Add a webhook for the channel that should receive the messages and install/authorize the app.
3. Copy the webhook URL into .env as SLACK_WEBHOOK_URL=.... Keep it private; do not commit it or put it in browser code.
4. Restart the dashboard server.

The server checks Snowflake once per minute. It records each tower's last observed position in the ignored file data/tower-raised-alert-state.json, so a server restart will not reset a pending 30-minute timer. It sends one message per Lowered-to-Raised transition, after the tower has remained Raised for 30 minutes; if the tower becomes Lowered again first, the pending message is canceled. Towers already Raised when the monitor first starts are treated as the initial baseline and do not trigger an alert. Snowflake must be configured and the server must stay running for monitoring and Slack delivery to work.
