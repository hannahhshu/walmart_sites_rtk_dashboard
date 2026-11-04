import { RTK_COMPUTERS } from "@/lib/rtk-computers";
import { env } from "cloudflare:workers";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { hasDashboardEditAccess } from "@/lib/dashboard-editors";

export const dynamic = "force-dynamic";

type TowerOverrideRow = {
  tower_id: string;
  lock_code: string | null;
  network_switch: string | null;
  rtk_local_ip: string | null;
  rtk_status: string | null;
};

export async function GET() {
  if (!env.DB) {
    return Response.json(
      { error: "Dashboard storage is not available." },
      { status: 503, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  const user = await getChatGPTUser();
  const canEdit = await hasDashboardEditAccess(user?.email);
  const { results } = await env.DB.prepare(
    "SELECT tower_id, lock_code, network_switch, rtk_local_ip, rtk_status FROM tower_overrides ORDER BY tower_id",
  ).all<TowerOverrideRow>();

  const overrides = Object.fromEntries(
    results.map((row) => [
      row.tower_id.toLowerCase(),
      {
        ...(canEdit && row.lock_code !== null ? { lockCode: row.lock_code } : {}),
        ...(row.network_switch !== null ? { networkSwitch: row.network_switch } : {}),
        ...(row.rtk_local_ip !== null ? { rtkLocalIp: row.rtk_local_ip } : {}),
        ...(row.rtk_status !== null ? { rtkStatus: row.rtk_status } : {}),
      },
    ]),
  );

  return Response.json(
    { canEdit, overrides, rtkComputers: RTK_COMPUTERS },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
