// Current Zerp asset IDs and tags are authoritative for both dashboard and monitor.
// Keep the existing Mesquite exclusion; do not infer a replacement tower by site.
// Temporary owner-requested exception: hide only tower 129 pending Zerp tag cleanup.
export const RTK_TOWERS_SQL = `SELECT
  cb.ASSET_ID AS TOWER_ID,
  cb.INSTANCE_ID AS TOWER_INSTANCE_ID,
  cb.LOCATION_COMPLETE_NAME AS SITE_NAME,
  cb.INSTANCE_TAG_NAMES
FROM BIZ.DBT_STG.STG_ZERP__CLOCKWORK_BOARD_ASSET_CACHE cb
WHERE cb.CLASSIFICATION = 'TOWER'
  AND cb._FIVETRAN_DELETED = FALSE
  AND cb.LOCATION_COMPLETE_NAME ILIKE '%/Walmart-%'
  AND cb.LOCATION_COMPLETE_NAME NOT ILIKE '%/Mesquite/%'
  AND LOWER(TRIM(cb.ASSET_ID)) <> 'p2-tower-129'
  AND (
    ARRAY_TO_STRING(cb.INSTANCE_TAG_NAMES, ',') ILIKE '%polaris rtk%'
    OR ARRAY_TO_STRING(cb.INSTANCE_TAG_NAMES, ',') ILIKE '%zip rtk%'
  )`;

// Use current bay assignments rather than resurrecting a dock from history.
// A duplicated current dock assignment is ambiguous, so do not choose a tower.
export const LATEST_DOCK_TOWERS_SQL = `SELECT
  b.DOCK_ID, MAX(b.TOWER_ID) AS TOWER_ID, MAX(b.SITE_ID) AS SITE_ID
FROM BIZ.DBT_STG.STG_OBS_V2__BAYS b
WHERE b._FIVETRAN_ACTIVE = TRUE
  AND COALESCE(b._FIVETRAN_DELETED, FALSE) = FALSE
  AND b.DOCK_ID IS NOT NULL
GROUP BY b.DOCK_ID
HAVING COUNT(*) = 1`;
