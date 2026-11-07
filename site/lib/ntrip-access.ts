import { env } from "cloudflare:workers";
import { lookupRequesterSlackId } from "./slack-requesters";
const TEAM = "T1NMQSRKN";
export const NTRIP_APPROVER_GROUP = "S0CF5RJNGP5"; // @rtk-resurveyors

// No local allowlist or positive cache: each confirmation rechecks Slack.
export async function ntripAccessStatus(email:string|null|undefined):Promise<{allowed:boolean; error:string|null; slackId?:string}> {
  if (!email?.trim()) return {allowed:false,error:null};
  try {
    // Strict lookup verifies email, workspace and active human identity. Do not use
    // requester-display fallbacks to authorize lock-code release.
    const userId = await lookupRequesterSlackId(email);
    const token = await env.SECRET_SLACK_BOT_TOKEN?.get();
    if (!token?.startsWith("xoxb-")) throw new Error("Slack bot token is unavailable.");
    async function read(method:string, params:Record<string,string>={}) {
      const url=new URL("https://slack.com/api/"+method);
      for(const [key,value] of Object.entries(params))url.searchParams.set(key,value);
      const response=await fetch(url.toString(),{method:"GET",headers:{Authorization:"Bearer "+token},redirect:"manual",signal:AbortSignal.timeout(15000)});
      if(!response.ok)throw new Error("Slack membership lookup HTTP "+response.status+".");
      const data=await response.json() as {ok?:boolean;error?:string;team_id?:string;bot_id?:string;users?:unknown};
      if(!data.ok)throw new Error("Slack membership lookup: "+(typeof data.error==="string" && /^[a-z_]+$/.test(data.error)?data.error:"request_failed")+".");
      return data;
    }
    const auth=await read("auth.test");
    if(auth.team_id!==TEAM || !auth.bot_id)throw new Error("Slack bot workspace could not be verified.");
    const group=await read("usergroups.users.list",{usergroup:NTRIP_APPROVER_GROUP,team_id:TEAM});
    if(!Array.isArray(group.users) || !group.users.every(id=>typeof id==="string" && /^[UW][A-Z0-9]{8,}$/.test(id)))throw new Error("Slack group membership response is invalid.");
    return {allowed:group.users.includes(userId),error:null,slackId:userId};
  } catch(error) {return {allowed:false,error:error instanceof Error?error.message:"Slack membership verification failed."};}
}
export async function canConfirmNtrip(email:string|null|undefined){return (await ntripAccessStatus(email)).allowed;}
export async function assertCanConfirmNtrip(email:string|null|undefined){
  const access=await ntripAccessStatus(email);
  if(access.error)throw new Error("NTRIP access could not be verified: "+access.error);
  if(!access.allowed)throw new Error("Only current @rtk-resurveyors members can confirm NTRIP is disabled.");
}
