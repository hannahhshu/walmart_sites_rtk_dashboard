import { getChatGPTUser } from "@/app/chatgpt-auth";
import { testSurveyClaim } from "@/lib/slack-lock-codes";
export const dynamic="force-dynamic";
const json=(body:object,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function POST(request:Request){
  if(request.headers.get("origin")!==new URL(request.url).origin)return json({error:"Run from the Site owner session."},403);
  const user=await getChatGPTUser();
  if(!user || user.email.trim().toLowerCase()!=="hannah.shu@flyzipline.com")return json({error:"Only the Site owner can create test surveys."},403);
  let body;
  try{const raw=await request.text();if(raw.length>1024)return json({error:"Invalid test request."},400);body=JSON.parse(raw);}catch{return json({error:"Invalid test request."},400);}
  if(!body || typeof body!=="object" || Array.isArray(body) || Object.keys(body).some(key=>!["requestId","action"].includes(key)) || typeof body.requestId!=="string" || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(body.requestId) || !["create","followup"].includes(body.action))return json({error:"Choose a test action."},400);
  try{return json(await testSurveyClaim(body.requestId,body.action,user.userId));}catch(error){return json({error:error instanceof Error?error.message:"Test delivery could not be confirmed. Check the test channel."},409);}
}
