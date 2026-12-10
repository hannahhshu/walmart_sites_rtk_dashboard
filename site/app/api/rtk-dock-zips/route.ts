import { RTK_TOWERS_SQL, LATEST_DOCK_TOWERS_SQL } from "@/lib/rtk-tower-sql";
import { connectorsForRequest } from "@/lib/connectors";
import { connectorErrorRecovery, connectorResponse } from "@/lib/connector-errors.mjs";
import { chatGPTSignInPath } from "@/app/chatgpt-auth";
import { decodeRtkDockZipRows } from "@/lib/snowflake-result";
import { connectorDiagnostics } from "@/lib/connector-context";

export const dynamic = "force-dynamic";

const CONNECTOR_ID = "asdk_app_6a95f3aa16f881918644b64c4473e83d";
const ACTION_NAME = "sql_exec_tool";
export const RTK_DOCK_ZIPS_SQL = `WITH rtk_towers AS (
${RTK_TOWERS_SQL}
), latest_dock_tower AS (
${LATEST_DOCK_TOWERS_SQL}
), scoped_docks AS (
  SELECT d.* FROM latest_dock_tower d
  JOIN rtk_towers t ON t.TOWER_ID = d.TOWER_ID
), latest_zip_per_dock AS (
  SELECT sc.DOCK_ID, sc.ZIP_ID, sc.TIME_BUCKET_UTC
  FROM BIZ.DBT.FCT_P2_SITE_CAPACITY sc
  WHERE sc.ZIP_ID IS NOT NULL AND sc.DOCK_ID IS NOT NULL
    AND sc.DOCK_ID IN (SELECT DOCK_ID FROM scoped_docks)
  QUALIFY ROW_NUMBER() OVER (
    PARTITION BY sc.DOCK_ID ORDER BY sc.TIME_BUCKET_UTC DESC, sc.ZIP_ID ASC
  ) = 1
), dock_lowered_status AS (
  SELECT
    "asset_id" AS DOCK_ID,
    "is_lowered_status.is_lowered" AS IS_LOWERED,
    "is_lowered_status.operations_mode_impact" AS LOWERED_OPS_MODE_IMPACT,
    "dock_operations_mode" AS DOCK_OPS_MODE,
    "occupying_zip_asset_id" AS OCCUPYING_ZIP_ID,
    "log_ts" AS LOWERED_STATUS_TS
  FROM TELEMETRY_SERVICE.ARCHIVE.DOCK_STATUS
  WHERE "log_ts" >= DATEADD('hour', -6, CURRENT_TIMESTAMP())
    AND "asset_id" IN (SELECT DOCK_ID FROM scoped_docks)
    AND "is_lowered_status.is_lowered" IS NOT NULL
  QUALIFY ROW_NUMBER() OVER (
    PARTITION BY "asset_id" ORDER BY "log_ts" DESC, "is_lowered_status.is_lowered" DESC
  ) = 1
)
SELECT
  rt.SITE_NAME,
  rt.TOWER_ID,
  rt.INSTANCE_TAG_NAMES AS TOWER_RTK_TAGS,
  dt.DOCK_ID,
  lz.ZIP_ID,
  lz.TIME_BUCKET_UTC AS ZIP_LAST_SEEN_UTC,
  dls.IS_LOWERED,
  dls.DOCK_OPS_MODE,
  dls.OCCUPYING_ZIP_ID,
  dls.LOWERED_STATUS_TS
FROM rtk_towers rt
LEFT JOIN scoped_docks dt ON rt.TOWER_ID = dt.TOWER_ID
LEFT JOIN latest_zip_per_dock lz ON dt.DOCK_ID = lz.DOCK_ID
LEFT JOIN dock_lowered_status dls ON dt.DOCK_ID = dls.DOCK_ID
-- Keep this dashboard-only exclusion out of the shared tower query used by monitoring.
WHERE rt.TOWER_ID <> 'p2-tower-92'
ORDER BY rt.SITE_NAME, rt.TOWER_ID, dt.DOCK_ID
LIMIT 10001`;

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) {
    return Response.json(
      { error: "This request must come from the Site." },
      { status: 403, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  const result = await connectorsForRequest().invoke(CONNECTOR_ID, ACTION_NAME, {
    sql: RTK_DOCK_ZIPS_SQL,
  });
  console.info("dashboard-connector", JSON.stringify({ status: result.status, ...connectorDiagnostics() }));
  if (result.status !== "success") {
    const response = connectorResponse(result);
    if (result.status !== "reauthentication_required") return response;

    const body = (await response.json()) as Record<string, unknown>;
    const recovery = connectorErrorRecovery(
      result,
      "Snowflake",
      chatGPTSignInPath("/"),
    );
    return Response.json(
      { ...body, action: recovery.action },
      { status: response.status, headers: response.headers },
    );
  }

  try {
    const decoded = decodeRtkDockZipRows(result.result);
    return Response.json(decoded, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error("dashboard-snowflake-decode", JSON.stringify({
      requestId: result.requestId ?? null,
      reason: error instanceof Error ? error.message : "Unknown decoder error",
    }));
    return Response.json(
      { error: "Snowflake returned an incomplete or invalid result." },
      { status: 502, headers: { "Cache-Control": "private, no-store" } },
    );
  }
}
