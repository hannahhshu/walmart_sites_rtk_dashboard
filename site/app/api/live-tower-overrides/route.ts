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
  station_mac_address: string | null;
  rtk_status: string | null;
  ntrip_status: string | null;
  survey_activation: string | null;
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
    "SELECT tower_id, lock_code, network_switch, rtk_local_ip, station_mac_address, rtk_status, ntrip_status, survey_activation FROM tower_overrides ORDER BY tower_id",
  ).all<TowerOverrideRow>();

  const overrides = Object.fromEntries(
    results.map((row) => [
      row.tower_id.toLowerCase(),
      {
        ...(canEdit && row.lock_code !== null ? { lockCode: row.lock_code } : {}),
        ...(row.network_switch !== null ? { networkSwitch: row.network_switch } : {}),
        ...(row.rtk_local_ip !== null ? { rtkLocalIp: row.rtk_local_ip } : {}),
        ...(row.station_mac_address !== null ? { stationMacAddress: row.station_mac_address } : {}),
        ...(row.rtk_status !== null ? { rtkStatus: row.rtk_status } : {}),
        ...(row.ntrip_status !== null ? { ntripStatus: row.ntrip_status } : {}),
        ...(row.survey_activation !== null ? { surveyActivation: row.survey_activation } : {}),
      },
    ]),
  );

  return Response.json(
    { canEdit, overrides, rtkComputers: RTK_COMPUTERS },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
