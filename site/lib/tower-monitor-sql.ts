import { RTK_TOWERS_SQL, LATEST_DOCK_TOWERS_SQL } from "./rtk-tower-sql";

// Read only. Replay position changes so a brief lowering between runs is retained.
export const TOWER_MONITOR_SQL = `WITH towers AS (
${RTK_TOWERS_SQL}
), docks AS (
${LATEST_DOCK_TOWERS_SQL}
), samples AS (
 SELECT t.TOWER_ID, t.SITE_NAME, s."log_ts" AS OBSERVED_AT,
        s."is_lowered_status.is_lowered" AS IS_LOWERED
 FROM TELEMETRY_SERVICE.ARCHIVE.DOCK_STATUS s
 JOIN docks d ON d.DOCK_ID = s."asset_id"
 JOIN towers t ON t.TOWER_ID = d.TOWER_ID
 WHERE s."log_ts" >= DATEADD('hour', -6, CURRENT_TIMESTAMP())
 AND s."is_lowered_status.is_lowered" IS NOT NULL
 QUALIFY ROW_NUMBER() OVER (
   PARTITION BY t.TOWER_ID, s."log_ts" ORDER BY s."is_lowered_status.is_lowered" DESC
 ) = 1
), changes AS (
 SELECT *, LAG(IS_LOWERED) OVER (PARTITION BY TOWER_ID ORDER BY OBSERVED_AT) AS PREVIOUS,
 ROW_NUMBER() OVER (PARTITION BY TOWER_ID ORDER BY OBSERVED_AT DESC) AS LATEST
 FROM samples
)
SELECT TOWER_ID, SITE_NAME, IS_LOWERED,
 TO_VARCHAR(CONVERT_TIMEZONE('UTC', OBSERVED_AT), 'YYYY-MM-DD"T"HH24:MI:SS.FF3"Z"') AS OBSERVED_AT
FROM changes WHERE PREVIOUS IS NULL OR PREVIOUS <> IS_LOWERED OR LATEST = 1
ORDER BY TOWER_ID, OBSERVED_AT LIMIT 10001`;
