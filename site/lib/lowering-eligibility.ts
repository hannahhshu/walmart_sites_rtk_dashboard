import { connectorsForRequest } from "./connectors";
import { RTK_TOWERS_SQL } from "./rtk-tower-sql";

// Resolve membership server-side so a caller cannot omit an inactive sibling,
// spoof a location, or rely on a stale browser copy of the tower directory.
export async function getRtkSiteMembers(towerId: string) {
  const result = await connectorsForRequest().invoke(
    "asdk_app_6a95f3aa16f881918644b64c4473e83d", "sql_exec_tool",
    { sql: `SELECT TOWER_ID, SITE_NAME FROM (${RTK_TOWERS_SQL}) ORDER BY SITE_NAME, TOWER_ID LIMIT 10001` },
  );
  const unavailable = () => new Error("Could not verify this site's RTK towers. Refresh the dashboard and try again; no lowering request was sent.");
  if (result.status !== "success") throw unavailable();
  const envelope = result.result as { content?: { type?: string; text?: string }[]; isError?: boolean };
  const blocks = envelope?.content?.filter(block => block.type === "text");
  if (envelope?.isError || blocks?.length !== 1 || typeof blocks[0].text !== "string") throw unavailable();
  let payload;
  try { payload = JSON.parse(blocks[0].text); } catch { throw unavailable(); }
  const rows = payload?.result_set?.data;
  const meta = payload?.result_set?.resultSetMetaData;
  if (!Array.isArray(rows) || !rows.length || rows.length > 10_000 || meta?.numRows !== rows.length ||
      JSON.stringify(meta?.rowType?.map((column: { name?: string }) => column.name)) !== JSON.stringify(["TOWER_ID", "SITE_NAME"])) throw unavailable();
  const seen = new Set<string>();
  for (const row of rows) {
    if (!Array.isArray(row) || row.length !== 2 || typeof row[0] !== "string" || !/^p2-tower-\d{1,8}$/.test(row[0]) ||
        typeof row[1] !== "string" || !/^US\/[^\r\n<>]{1,240}\/Walmart-\d{4}$/.test(row[1]) || seen.has(row[0])) throw unavailable();
    seen.add(row[0]);
  }
  const target = rows.find(row => row[0] === towerId);
  if (!target) return null;
  return { siteName: target[1] as string, towerIds: rows.filter(row => row[1] === target[1]).map(row => row[0] as string) };
}
