import { env } from "cloudflare:workers";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { hasDashboardEditAccess } from "@/lib/dashboard-editors";
import { isIP } from "node:net";

const ALLOWED_FIELDS = new Set(["lockCode", "networkSwitch", "rtkStatus", "rtkLocalIp", "stationMacAddress", "ntripStatus", "surveyActivation"]);
const VALID_RTK_STATUSES = new Set(["Active", "In progress", "Down", "Not active, survey completed"]);

type RouteContext = { params: Promise<{ towerId: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) {
    return Response.json(
      { error: "This request must come from the Site." },
      { status: 403, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  const user = await getChatGPTUser();
  if (!user) {
    return Response.json(
      { error: "Sign in to edit dashboard data." },
      { status: 401, headers: { "Cache-Control": "private, no-store" } },
    );
  }
  if (!await hasDashboardEditAccess(user.email)) {
    return Response.json(
      { error: "You do not have permission to edit dashboard data." },
      { status: 403, headers: { "Cache-Control": "private, no-store" } },
    );
  }
  if (!env.DB) {
    return Response.json(
      { error: "Dashboard storage is not available." },
      { status: 503, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  const { towerId } = await context.params;
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(towerId)) {
    return Response.json({ error: "Invalid tower ID." }, { status: 400 });
  }

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return Response.json({ error: "Invalid update body." }, { status: 400 });
  }

  const values = input as Record<string, unknown>;
  const fields = Object.keys(values);
  if (!fields.length || fields.some((field) => !ALLOWED_FIELDS.has(field))) {
    return Response.json({ error: "Only supported dashboard fields can be edited." }, { status: 400 });
  }

  let lockCode: string | null = null;
  let networkSwitch: string | null = null;
  let rtkStatus: string | null = null;
  let ntripStatus: string | null = null;
  let rtkLocalIp: string | null = null;
  let stationMacAddress: string | null = null;
  let surveyActivation: string | null = null;
  if (Object.hasOwn(values, "stationMacAddress")) {
    if (typeof values.stationMacAddress !== "string" || values.stationMacAddress.length > 32) {
      return Response.json({ error: "Enter a valid station MAC address, or leave it blank to clear it." }, { status: 400 });
    }
    stationMacAddress = values.stationMacAddress.trim().replace(/-/g, ":").toUpperCase();
    if (stationMacAddress !== "" && !/^(?:[0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(stationMacAddress)) {
      return Response.json({ error: "Use six hexadecimal pairs, for example AA:BB:CC:DD:EE:FF." }, { status: 400 });
    }
  }
  if (Object.hasOwn(values, "surveyActivation")) {
    if (typeof values.surveyActivation !== "string" || !["Not recorded", "Survey completed / Not active", "Survey not completed / Active", "Survey not completed / Not active"].includes(values.surveyActivation)) {
      return Response.json({ error: "Invalid survey / activation status." }, { status: 400 });
    }
    surveyActivation = values.surveyActivation;
  }
  if (Object.hasOwn(values, "rtkLocalIp")) {
    if (typeof values.rtkLocalIp !== "string" || values.rtkLocalIp.length > 45 ||
        (values.rtkLocalIp.trim() !== "" && !isIP(values.rtkLocalIp.trim()))) {
      return Response.json({ error: "Enter a valid IPv4 or IPv6 address, or leave it blank to clear it." }, { status: 400 });
    }
    rtkLocalIp = values.rtkLocalIp.trim();
  }
  if (Object.hasOwn(values, "lockCode")) {
    if (typeof values.lockCode !== "string" || values.lockCode.length > 128) {
      return Response.json({ error: "Lock code must be 128 characters or fewer." }, { status: 400 });
    }
    lockCode = values.lockCode.trim();
  }
  if (Object.hasOwn(values, "networkSwitch")) {
    if (typeof values.networkSwitch !== "string" || values.networkSwitch.length > 200) {
      return Response.json({ error: "Network switch must be 200 characters or fewer." }, { status: 400 });
    }
    networkSwitch = values.networkSwitch.trim();
  }
  if (Object.hasOwn(values, "rtkStatus")) {
    if (typeof values.rtkStatus !== "string" || !VALID_RTK_STATUSES.has(values.rtkStatus)) {
      return Response.json({ error: "Invalid RTK status." }, { status: 400 });
    }
    rtkStatus = values.rtkStatus;
  }

  if (Object.hasOwn(values, "ntripStatus")) {
    if (typeof values.ntripStatus !== "string" || !["Enabled", "Disabled", "Not recorded"].includes(values.ntripStatus)) {
      return Response.json({ error: "Invalid NTRIP status." }, { status: 400 });
    }
    ntripStatus = values.ntripStatus;
  }

  await env.DB.prepare(`
    INSERT INTO tower_overrides (tower_id, lock_code, network_switch, rtk_status, rtk_local_ip, ntrip_status, survey_activation, station_mac_address, updated_at)
    VALUES (?1, ?2, ?3, ?4, ?8, ?10, ?12, ?14, CURRENT_TIMESTAMP)
    ON CONFLICT(tower_id) DO UPDATE SET
      lock_code = CASE WHEN ?5 = 1 THEN excluded.lock_code ELSE tower_overrides.lock_code END,
      network_switch = CASE WHEN ?6 = 1 THEN excluded.network_switch ELSE tower_overrides.network_switch END,
      rtk_status = CASE WHEN ?7 = 1 THEN excluded.rtk_status ELSE tower_overrides.rtk_status END,
      rtk_local_ip = CASE WHEN ?9 = 1 THEN excluded.rtk_local_ip ELSE tower_overrides.rtk_local_ip END,
      ntrip_status = CASE WHEN ?11 = 1 THEN excluded.ntrip_status ELSE tower_overrides.ntrip_status END,
      survey_activation = CASE WHEN ?13 = 1 THEN excluded.survey_activation ELSE tower_overrides.survey_activation END,
      station_mac_address = CASE WHEN ?15 = 1 THEN excluded.station_mac_address ELSE tower_overrides.station_mac_address END,
      updated_at = CURRENT_TIMESTAMP
  `).bind(
    towerId,
    lockCode,
    networkSwitch,
    rtkStatus,
    Object.hasOwn(values, "lockCode") ? 1 : 0,
    Object.hasOwn(values, "networkSwitch") ? 1 : 0,
    Object.hasOwn(values, "rtkStatus") ? 1 : 0,
    rtkLocalIp,
    Object.hasOwn(values, "rtkLocalIp") ? 1 : 0,
    ntripStatus,
    Object.hasOwn(values, "ntripStatus") ? 1 : 0,
    surveyActivation,
    Object.hasOwn(values, "surveyActivation") ? 1 : 0,
    stationMacAddress,
    Object.hasOwn(values, "stationMacAddress") ? 1 : 0,
  ).run();

  // Read the persisted value back, rather than acknowledging only the write.
  // The client uses this value to confirm its selected RTK status in place.
  const persisted = Object.hasOwn(values, "rtkStatus") || Object.hasOwn(values, "stationMacAddress")
    ? await env.DB.prepare("SELECT rtk_status, station_mac_address FROM tower_overrides WHERE tower_id = ?")
      .bind(towerId).first<{ rtk_status: string | null; station_mac_address: string | null }>()
    : null;

  return Response.json(
    { saved: true, towerId,
      ...(persisted && Object.hasOwn(values, "rtkStatus") ? { rtkStatus: persisted.rtk_status } : {}),
      ...(persisted && Object.hasOwn(values, "stationMacAddress") ? { stationMacAddress: persisted.station_mac_address } : {}) },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
