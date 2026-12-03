import {getChatGPTUser} from '@/app/chatgpt-auth';
import {getRtkHealth} from '@/lib/rtk-health';
export const dynamic='force-dynamic';
export async function POST(request:Request) {
 const headers={'Cache-Control':'private, no-store'};
 if(request.headers.get('origin')!==new URL(request.url).origin)return Response.json({error:'Use the dashboard.'},{status:403,headers});
 if(!await getChatGPTUser())return Response.json({error:'Sign in to read RTK health.'},{status:401,headers});
 try{const healthByStore=await getRtkHealth();const source=Object.values(healthByStore)[0]?.source||'snowflake';return Response.json({healthByStore,source},{headers});}
 catch{return Response.json({error:'RTK health data is unavailable. Use NOC to verify station health.'},{status:503,headers});}
}
