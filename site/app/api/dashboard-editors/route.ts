import { getChatGPTUser } from "@/app/chatgpt-auth";
import { addDashboardEditor, canManageDashboardEditors, listDashboardEditors } from "@/lib/dashboard-editors";

export const dynamic = "force-dynamic";
const json = (body: object, status = 200) => Response.json(body, {status,headers:{"Cache-Control":"private, no-store"}});

export async function GET() {
  const user = await getChatGPTUser();
  if (!user) return json({error:"Sign in to the dashboard."},401);
  if (!await canManageDashboardEditors(user.email)) return json({canManage:false},403);
  return json({canManage:true, editors:await listDashboardEditors()});
}

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return json({error:"Manage editor access from the dashboard."},403);
  const user = await getChatGPTUser();
  if (!user) return json({error:"Sign in to the dashboard."},401);
  if (!await canManageDashboardEditors(user.email)) return json({error:"You do not have permission to add editors."},403);
  let input;
  try {
    const body = await request.text();
    if (body.length > 1024) return json({error:"Request is too large."},400);
    input = JSON.parse(body);
  } catch { return json({error:"Enter an editor email address."},400); }
  if (!input || typeof input !== "object" || Array.isArray(input) || Object.keys(input).some(key => key !== "email") || typeof input.email !== "string") return json({error:"Enter an editor email address."},400);
  try {
    const result = await addDashboardEditor(input.email, user.email!);
    return json({...result,editors:await listDashboardEditors()});
  } catch (error) { return json({error:error instanceof Error ? error.message : "Editor access could not be saved."},400); }
}
