// Current Zerp asset IDs and tags are authoritative for both dashboard and monitor.
// Keep the existing Mesquite exclusion; do not infer a replacement tower by site.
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
  AND (
    ARRAY_TO_STRING(cb.INSTANCE_TAG_NAMES, ',') ILIKE '%polaris rtk%'
    OR ARRAY_TO_STRING(cb.INSTANCE_TAG_NAMES, ',') ILIKE '%zip rtk%'
  )`;

// Rank all observations before joining to a tower so a cleared association
// cannot resurrect an older non-null assignment.
export const LATEST_DOCK_TOWERS_SQL = `SELECT dh.DOCK_ID, dh.TOWER_ID, dh.SITE_ID
FROM BIZ.DBT_INTERMEDIATE.INT_DOCK_STATUS_HISTORY dh
WHERE dh.DOCK_ID IS NOT NULL
QUALIFY ROW_NUMBER() OVER (
  PARTITION BY dh.DOCK_ID
  ORDER BY dh.TIME_BUCKET DESC, dh.DBT_UPDATED_AT DESC, dh.TOWER_ID ASC NULLS FIRST
) = 1`;
