import snowflake from 'snowflake-sdk';
import { readFile } from 'node:fs/promises';

let snowflakeLoginUrl = null;

function openSnowflakeBrowser(url) {
  snowflakeLoginUrl = new URL(url).protocol === 'https:' ? url : null;
}

export function getSnowflakeLoginUrl() {
  return snowflakeLoginUrl;
}

export async function loadLocalEnvironment(envPath) {
  let contents;
  try {
    contents = await readFile(envPath, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return;
    throw error;
  }

  for (const line of contents.split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match || process.env[match[1]] !== undefined) continue;

    let value = match[2];
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    process.env[match[1]] = value;
  }
}

const RTK_TOWERS_SQL = `
SELECT
    a.ASSET_ID AS tower_id,
    SPLIT_PART(c.LOCATION_COMPLETE_NAME, '/', 1) || '/' ||
    SPLIT_PART(c.LOCATION_COMPLETE_NAME, '/', 2) || '/' ||
    SPLIT_PART(c.LOCATION_COMPLETE_NAME, '/', 3) || '/' ||
    SPLIT_PART(c.LOCATION_COMPLETE_NAME, '/', 4) AS site,
    c.SERVICEABILITY_STAGE_NAME AS tower_status,
    c.INSTANCE_TAG_NAMES AS tags
FROM BIZ.DBT.DIM_ZERP_ASSETS a
JOIN BIZ.DBT_STG.STG_ZERP__CLOCKWORK_BOARD_ASSET_CACHE c
    ON a.ZERP_INSTANCE_ID = c.INSTANCE_ID
WHERE a.ZERP_PART_TYPE = 'P2_ALL_STRUCTURES'
  AND c.INSTANCE_TAG_NAMES::VARCHAR ILIKE '%rtk%'
ORDER BY site, a.ASSET_ID`;

const RTK_DOCK_ZIPS_SQL = `
WITH rtk_towers AS (
    -- Towers tagged with any RTK tag (Polaris RTK or Zip RTK variants)
    SELECT
        cb.ASSET_ID                AS TOWER_ID,
        cb.INSTANCE_ID             AS TOWER_INSTANCE_ID,
        cb.LOCATION_COMPLETE_NAME  AS SITE_NAME,
        cb.INSTANCE_TAG_NAMES
    FROM BIZ.DBT_STG.STG_ZERP__CLOCKWORK_BOARD_ASSET_CACHE cb
    WHERE cb.CLASSIFICATION = 'TOWER'
      AND cb._FIVETRAN_DELETED = FALSE
      AND cb.LOCATION_COMPLETE_NAME ILIKE '%/Walmart-%'
      AND cb.LOCATION_COMPLETE_NAME NOT ILIKE '%/Mesquite/%'
      AND (
            ARRAY_TO_STRING(cb.INSTANCE_TAG_NAMES, ',') ILIKE '%polaris rtk%'
         OR ARRAY_TO_STRING(cb.INSTANCE_TAG_NAMES, ',') ILIKE '%zip rtk%'
      )
),

latest_dock_tower AS (
    SELECT
        dh.DOCK_ID,
        dh.TOWER_ID,
        dh.SITE_ID
    FROM BIZ.DBT_INTERMEDIATE.INT_DOCK_STATUS_HISTORY dh
    WHERE dh.DOCK_ID IS NOT NULL
      AND dh.TOWER_ID IS NOT NULL
    QUALIFY ROW_NUMBER() OVER (
        PARTITION BY dh.DOCK_ID
        ORDER BY dh.TIME_BUCKET DESC
    ) = 1
),

latest_zip_per_dock AS (
    -- Most recent zip at each dock from FCT_P2_SITE_CAPACITY
    SELECT
        sc.DOCK_ID,
        sc.ZIP_ID,
        sc.TIME_BUCKET_UTC
    FROM BIZ.DBT.FCT_P2_SITE_CAPACITY sc
    WHERE sc.ZIP_ID IS NOT NULL
      AND sc.DOCK_ID IS NOT NULL
    QUALIFY ROW_NUMBER() OVER (
        PARTITION BY sc.DOCK_ID
        ORDER BY sc.TIME_BUCKET_UTC DESC
    ) = 1
),

dock_lowered_status AS (
    -- Latest lowered status from DOCK_STATUS telemetry (last 6 hours)
    SELECT
        "asset_id" AS DOCK_ID,
        "is_lowered_status.is_lowered" AS IS_LOWERED,
        "is_lowered_status.operations_mode_impact" AS LOWERED_OPS_MODE_IMPACT,
        "dock_operations_mode" AS DOCK_OPS_MODE,
        "occupying_zip_asset_id" AS OCCUPYING_ZIP_ID,
        "log_ts" AS LOWERED_STATUS_TS
    FROM TELEMETRY_SERVICE.ARCHIVE.DOCK_STATUS
    WHERE "log_ts" >= DATEADD('hour', -6, CURRENT_TIMESTAMP())
    QUALIFY ROW_NUMBER() OVER (
        PARTITION BY "asset_id"
        ORDER BY "log_ts" DESC
    ) = 1
)

SELECT
    rt.SITE_NAME,
    rt.TOWER_ID,
    rt.INSTANCE_TAG_NAMES          AS TOWER_RTK_TAGS,
    dt.DOCK_ID,
    lz.ZIP_ID,
    lz.TIME_BUCKET_UTC             AS ZIP_LAST_SEEN_UTC,
    dls.IS_LOWERED,
    dls.DOCK_OPS_MODE,
    dls.OCCUPYING_ZIP_ID,
    dls.LOWERED_STATUS_TS
FROM rtk_towers rt
LEFT JOIN latest_dock_tower dt
    ON rt.TOWER_ID = dt.TOWER_ID
LEFT JOIN latest_zip_per_dock lz
    ON dt.DOCK_ID = lz.DOCK_ID
LEFT JOIN dock_lowered_status dls
    ON dt.DOCK_ID = dls.DOCK_ID
ORDER BY
    rt.SITE_NAME,
    rt.TOWER_ID,
    dt.DOCK_ID`;

function connectionConfiguration() {
  const required = ['SF_ACCOUNT', 'SF_USERNAME', 'SF_AUTHENTICATOR', 'SF_WAREHOUSE'];
  const missing = required.filter(name => !process.env[name]?.trim());
  if (missing.length) {
    const error = new Error(`Snowflake is not configured. Set ${missing.join(', ')} in the server environment.`);
    error.code = 'SNOWFLAKE_CONFIG_MISSING';
    throw error;
  }

  const config = {
    account: process.env.SF_ACCOUNT.trim(),
    username: process.env.SF_USERNAME.trim(),
    authenticator: process.env.SF_AUTHENTICATOR.trim(),
    warehouse: process.env.SF_WAREHOUSE.trim(),
    rowMode: 'object',
  };

  if (config.authenticator.toUpperCase() === 'EXTERNALBROWSER') {
    config.clientStoreTemporaryCredential = true;
  }

  if (process.platform === 'win32') config.openExternalBrowserCallback = openSnowflakeBrowser;

  if (process.env.SF_ROLE?.trim()) config.role = process.env.SF_ROLE.trim();
  if (process.env.SF_PASSWORD) config.password = process.env.SF_PASSWORD;
  if (process.env.SF_TOKEN) config.token = process.env.SF_TOKEN;
  if (process.env.SF_TOKEN_FILE_PATH?.trim()) config.tokenFilePath = process.env.SF_TOKEN_FILE_PATH.trim();
  if (process.env.SF_PRIVATE_KEY_PATH?.trim()) config.privateKeyPath = process.env.SF_PRIVATE_KEY_PATH.trim();
  if (process.env.SF_PRIVATE_KEY_PASSPHRASE) config.privateKeyPass = process.env.SF_PRIVATE_KEY_PASSPHRASE;

  return config;
}

function execute(connection, sqlText) {
  return new Promise((resolve, reject) => {
    connection.execute({
      sqlText,
      complete(error, _statement, rows) {
        if (error) reject(error);
        else resolve(rows || []);
      },
    });
  });
}

function destroy(connection) {
  return new Promise(resolve => connection.destroy(() => resolve()));
}

export async function getRtkTowers() {
  snowflakeLoginUrl = null;
  const connection = snowflake.createConnection(connectionConfiguration());
  try {
    await new Promise((resolve, reject) => {
      connection.connect(error => error ? reject(error) : resolve());
    });
    const rows = await execute(connection, RTK_TOWERS_SQL);
    return rows.map(row => ({
      TOWER_ID: row.TOWER_ID ?? row.tower_id ?? null,
      SITE: row.SITE ?? row.site ?? null,
      TOWER_STATUS: row.TOWER_STATUS ?? row.tower_status ?? null,
      TAGS: row.TAGS ?? row.tags ?? null,
    }));
  } finally {
    await destroy(connection);
    snowflakeLoginUrl = null;
  }
}

export async function getRtkDockZips() {
  snowflakeLoginUrl = null;
  const connection = snowflake.createConnection(connectionConfiguration());
  try {
    await new Promise((resolve, reject) => {
      connection.connect(error => error ? reject(error) : resolve());
    });
    const rows = await execute(connection, RTK_DOCK_ZIPS_SQL);
    return rows.map(row => ({
      TOWER_ID: row.TOWER_ID ?? row.tower_id ?? null,
      DOCK_ID: row.DOCK_ID ?? row.dock_id ?? null,
      ZIP_ID: row.ZIP_ID ?? row.zip_id ?? null,
      SITE_NAME: row.SITE_NAME ?? row.site_name ?? null,
      TOWER_RTK_TAGS: row.TOWER_RTK_TAGS ?? row.tower_rtk_tags ?? null,
      ZIP_LAST_SEEN_UTC: row.ZIP_LAST_SEEN_UTC ?? row.zip_last_seen_utc ?? null,
      IS_LOWERED: row.IS_LOWERED ?? row.is_lowered ?? row['is_lowered_status.is_lowered'] ?? null,
      DOCK_OPS_MODE: row.DOCK_OPS_MODE ?? row.dock_ops_mode ?? row.dock_operations_mode ?? null,
      OCCUPYING_ZIP_ID: row.OCCUPYING_ZIP_ID ?? row.occupying_zip_id ?? row.occupying_zip_asset_id ?? null,
      LOWERED_STATUS_TS: row.LOWERED_STATUS_TS ?? row.lowered_status_ts ?? row.log_ts ?? null,
    }));
  } finally {
    await destroy(connection);
    snowflakeLoginUrl = null;
  }
}
