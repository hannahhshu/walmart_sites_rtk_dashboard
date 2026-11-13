import { getChatGPTUser } from "@/app/chatgpt-auth";
import { getSurveyClaim, claimSurvey, completeSurvey } from "@/lib/slack-lock-codes";
import { ntripAccessStatus } from "@/lib/ntrip-access";
export const dynamic = "force-dynamic";
const json = (body:object,status=200) => Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const validId = (id:unknown): id is string => typeof id === "string" && /^(?:p2-tower-\d{1,8}:\d{10,16}|test-survey:[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/.test(id);
export async function GET(request:Request) {
  const user = await getChatGPTUser();
  if (!user) return json({error:"Sign in to view this survey."},401);
  const id = new URL(request.url).searchParams.get("id");
  if (!validId(id)) return json({error:"Choose a survey from its Slack reminder."},400);
  try { const item=await getSurveyClaim(id,user.userId);const access=await ntripAccessStatus(user.email);return json({...item,isResurveyor:access.allowed,canClaim:item.canClaim && access.allowed,canComplete:item.canComplete && access.allowed,accessError:access.error}); }
  catch { return json({error:"This survey is unavailable in the current Slack channel."},404); }
}
export async function POST(request:Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return json({error:"Confirm from the dashboard."},403);
  const user = await getChatGPTUser();
  if (!user) return json({error:"Sign in to update a survey."},401);
  let input;
  try { const raw=await request.text(); if(raw.length>1024) return json({error:"Invalid survey claim."},400); input=JSON.parse(raw); }
  catch { return json({error:"Invalid survey claim."},400); }
  if(!input || typeof input!=="object" || Array.isArray(input) || Object.keys(input).some(key=>!["id","confirm","action"].includes(key)) || !validId(input.id) || input.confirm!==true || (input.action!==undefined && !["claim","complete"].includes(input.action))) return json({error:"Confirm that you will take this survey."},400);
  const access=await ntripAccessStatus(user.email);
  if(access.error)return json({error:"Survey access could not be verified: "+access.error},503);
  if(!access.allowed || !access.slackId)return json({error:"Only current @rtk-resurveyors members can claim or complete a survey."},403);
  const slackId=access.slackId;
  try { return json(await (input.action==="complete"?completeSurvey:claimSurvey)(input.id,{userId:user.userId,email:user.email,displayName:user.displayName,slackId})); }
  catch(error) { return json({error:error instanceof Error ? error.message : "Survey update could not be confirmed. Refresh before retrying."},409); }
}
