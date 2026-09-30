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
