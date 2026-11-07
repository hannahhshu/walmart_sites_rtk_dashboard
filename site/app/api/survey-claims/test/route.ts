import { getChatGPTUser } from "@/app/chatgpt-auth";
import { testSurveyClaim } from "@/lib/slack-lock-codes";
export const dynamic="force-dynamic";
const json=(body:object,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:Request){
  const user=await getChatGPTUser();
  if(!user || user.email.trim().toLowerCase()!=="hannah.shu@flyzipline.com")return json({error:"Sign in as the Site owner to post a test survey."},403);
  const supplied=new URL(request.url).searchParams.get("requestId");
  const requestId=supplied && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(supplied)?supplied:crypto.randomUUID();
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>RTK survey test</title><body style="font:16px system-ui;background:#f7f6fa;color:#24212e;padding:32px"><main style="max-width:600px;margin:40px auto;padding:28px;border:1px solid #ddd;border-radius:14px;background:white"><h1>RTK survey test</h1><p>This posts one clearly labeled synthetic survey in <strong>#rtk-bot-test</strong>. It does not ping the resurveyor group or involve real equipment, work orders, or scheduled follow-ups.</p><form method="post"><input type="hidden" name="requestId" value="${requestId}"><input type="hidden" name="action" value="create"><button style="background:#7450e6;color:white;padding:12px 18px;border:0;border-radius:8px;font:inherit;cursor:pointer" type="submit">Post test survey in #rtk-bot-test</button></form></main></body></html>`,{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"private, no-store","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'self'"}});
}
export async function POST(request:Request){
  if(request.headers.get("origin")!==new URL(request.url).origin)return json({error:"Run from the Site owner session."},403);
  const user=await getChatGPTUser();
  if(!user || user.email.trim().toLowerCase()!=="hannah.shu@flyzipline.com")return json({error:"Only the Site owner can create test surveys."},403);
  let body;
  const form=request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded");
  try{const raw=await request.text();if(raw.length>1024)return json({error:"Invalid test request."},400);body=form?Object.fromEntries(new URLSearchParams(raw)):JSON.parse(raw);}catch{return json({error:"Invalid test request."},400);}
  if(!body || typeof body!=="object" || Array.isArray(body) || Object.keys(body).some(key=>!["requestId","action"].includes(key)) || typeof body.requestId!=="string" || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(body.requestId) || !["create","followup"].includes(body.action))return json({error:"Choose a test action."},400);
  try{const result=await testSurveyClaim(body.requestId,body.action,user.userId);return form?Response.redirect(result.claimUrl,303):json(result);}catch(error){return json({error:error instanceof Error?error.message:"Test delivery could not be confirmed. Check the test channel."},409);}
}
