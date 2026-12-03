import { env } from "cloudflare:workers";
import { canConfirmNtrip } from "./ntrip-access";

export async function hasDashboardEditAccess(email: string | null | undefined): Promise<boolean> {
  if (!email?.trim()) return false;
  if (await canConfirmNtrip(email)) return true;
  if (!env.DB) return false;
  return Boolean(await env.DB.prepare("SELECT email FROM dashboard_editor_grants WHERE email = ? AND active = 1")
    .bind(email.trim().toLowerCase()).first());
}

// Only verified group members manage grants. Added editors cannot add others.
export async function canManageDashboardEditors(email: string | null | undefined): Promise<boolean> {
  return await canConfirmNtrip(email);
}
export async function listDashboardEditors() {
  if (!env.DB) throw new Error("Dashboard storage is unavailable.");
  const {results} = await env.DB.prepare("SELECT email, added_by AS addedBy, added_at AS addedAt FROM dashboard_editor_grants WHERE active = 1 ORDER BY email")
    .all<{email:string;addedBy:string;addedAt:number}>();
  return results.map(row => ({...row,canManageAccess:false}));
}
export async function addDashboardEditor(email: string, actorEmail: string): Promise<{email:string}> {
  if (!await canManageDashboardEditors(actorEmail)) throw new Error("Only current @rtk-resurveyors members can add editors.");
  const normalized = email.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9._+\-]{0,63}@flyzipline\.com$/.test(normalized)) throw new Error("Enter a valid @flyzipline.com email address.");
  if (!env.DB) throw new Error("Dashboard storage is unavailable.");
  await env.DB.prepare("INSERT INTO dashboard_editor_grants (email,added_by,added_at,active) VALUES (?,?,?,1) ON CONFLICT(email) DO UPDATE SET added_by=excluded.added_by,added_at=excluded.added_at,active=1")
    .bind(normalized,actorEmail.trim().toLowerCase(),Date.now()).run();
  return {email:normalized};
}
