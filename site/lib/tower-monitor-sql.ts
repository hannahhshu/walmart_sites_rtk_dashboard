import { RTK_TOWERS_SQL, LATEST_DOCK_TOWERS_SQL } from "./rtk-tower-sql";

// Read only. Replay position changes so a brief lowering between runs is retained.
export const TOWER_MONITOR_SQL = `WITH towers AS (
${RTK_TOWERS_SQL}
), docks AS (
${LATEST_DOCK_TOWERS_SQL}
), scoped_docks AS (
 SELECT d.DOCK_ID,d.TOWER_ID,t.SITE_NAME FROM docks d JOIN towers t ON t.TOWER_ID=d.TOWER_ID
), dock_samples AS (
 SELECT d.TOWER_ID,d.SITE_NAME,d.DOCK_ID,s."log_ts" AS OBSERVED_AT,
        s."is_lowered_status.is_lowered" AS IS_LOWERED
 FROM TELEMETRY_SERVICE.ARCHIVE.DOCK_STATUS s
 JOIN scoped_docks d ON d.DOCK_ID=s."asset_id"
 WHERE s."log_ts" >= DATEADD('hour', -6, CURRENT_TIMESTAMP())
 AND s."is_lowered_status.is_lowered" IS NOT NULL
 QUALIFY ROW_NUMBER() OVER (PARTITION BY d.DOCK_ID,s."log_ts" ORDER BY s."is_lowered_status.is_lowered" DESC)=1
), samples AS (
 -- Match the dashboard: newest non-null reading across this tower's docks.
 -- At identical timestamps the dashboard's DOCK_ID ordering chooses the first.
 SELECT TOWER_ID,SITE_NAME,OBSERVED_AT,IS_LOWERED FROM dock_samples
 QUALIFY ROW_NUMBER() OVER (PARTITION BY TOWER_ID,OBSERVED_AT ORDER BY DOCK_ID ASC)=1
), changes AS (
 SELECT *, LAG(IS_LOWERED) OVER (PARTITION BY TOWER_ID ORDER BY OBSERVED_AT) AS PREVIOUS,
 ROW_NUMBER() OVER (PARTITION BY TOWER_ID,TIME_SLICE(OBSERVED_AT::TIMESTAMP_NTZ,5,'MINUTE') ORDER BY OBSERVED_AT) AS BUCKET_FIRST,
 ROW_NUMBER() OVER (PARTITION BY TOWER_ID ORDER BY OBSERVED_AT DESC) AS LATEST
 FROM samples
)
SELECT TOWER_ID, SITE_NAME, IS_LOWERED,
 TO_VARCHAR(CONVERT_TIMEZONE('UTC', OBSERVED_AT), 'YYYY-MM-DD"T"HH24:MI:SS.FF3"Z"') AS OBSERVED_AT
FROM changes WHERE PREVIOUS IS NULL OR PREVIOUS <> IS_LOWERED OR LATEST = 1 OR BUCKET_FIRST = 1
ORDER BY TOWER_ID, OBSERVED_AT LIMIT 10001`;
