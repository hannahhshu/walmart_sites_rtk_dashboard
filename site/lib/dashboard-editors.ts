import { env } from "cloudflare:workers";
import { canConfirmNtrip } from "./ntrip-access";
import { dashboardAccessManagers, isDashboardEditor } from "@/lib/dashboard-access";

export const canManageDashboardEditors = isDashboardEditor;

export async function hasDashboardEditAccess(email: string | null | undefined): Promise<boolean> {
  if (isDashboardEditor(email)) return true;
  if (!email || !env.DB) return false;
  const row = await env.DB.prepare("SELECT email FROM dashboard_editor_grants WHERE email = ?")
    .bind(email.trim().toLowerCase()).first();
  return Boolean(row) || await canConfirmNtrip(email);
}

export async function listDashboardEditors() {
  if (!env.DB) throw new Error("Dashboard storage is unavailable.");
  const { results } = await env.DB.prepare("SELECT email, added_by AS addedBy, added_at AS addedAt FROM dashboard_editor_grants ORDER BY email")
    .all<{email: string; addedBy: string; addedAt: number}>();
  const editors = new Map(dashboardAccessManagers().map(email => [email, {email, canManageAccess: true, addedBy: null as string | null, addedAt: null as number | null}]));
  for (const row of results) if (!editors.has(row.email)) editors.set(row.email, {...row, canManageAccess:false});
  return [...editors.values()].sort((a,b) => a.email.localeCompare(b.email));
}

export async function addDashboardEditor(email: string, actorEmail: string) {
  if (!canManageDashboardEditors(actorEmail)) throw new Error("Only access managers can add editors.");
  const normalized = email.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9._+\-]{0,63}@flyzipline\.com$/.test(normalized)) throw new Error("Enter a valid @flyzipline.com email address.");
  if (!env.DB) throw new Error("Dashboard storage is unavailable.");
  if (!isDashboardEditor(normalized)) {
    await env.DB.prepare("INSERT INTO dashboard_editor_grants (email,added_by,added_at) VALUES (?,?,?) ON CONFLICT(email) DO NOTHING")
      .bind(normalized, actorEmail.trim().toLowerCase(), Date.now()).run();
  }
  return {email: normalized};
}
