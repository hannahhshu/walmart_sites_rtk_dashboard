import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { DatabaseSync } from 'node:sqlite';

const confirmationRequest=(parentTs,extra={},origin='https://site.test')=>new Request('https://site.test/api/ntrip-confirmations',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({parentTs,ntripDisabled:true,...extra})});
const cancellationRequest=(parentTs,extra={},origin='https://site.test')=>new Request('https://site.test/api/tower-lowering-requests/cancel',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({parentTs,...extra})});

test('requester cancellation deletes only its original Slack message, hides approval and blocks stale confirmation',async()=>{
 const h=harness();try{
  h.signInAs('new.viewer@flyzipline.com');const {parentTs}=await(await h.post(request())).json();
  assert.equal((await(await h.list()).json()).requests[0].canCancel,true);
  h.signInAs('other.viewer@flyzipline.com');assert.equal((await(await h.list()).json()).requests.length,0);
  assert.equal((await h.cancel(cancellationRequest(parentTs))).status,403);assert.equal(h.calls.length,1);
  h.signInAs(' NEW.VIEWER@FLYZIPLINE.COM ');assert.equal((await h.cancel(cancellationRequest(parentTs))).status,200);
  const deletes=h.calls.filter(c=>c.method==='chat.delete');assert.equal(deletes.length,1);assert.equal(deletes[0].payload.ts,parentTs);assert.equal(deletes[0].payload.channel,'C0C4DH5MTHB');
  const row=h.db.prepare('SELECT * FROM tower_ntrip_approvals').get();assert.equal(row.status,'cancelled');assert.equal(row.cancelled_by,'new.viewer@flyzipline.com');assert.equal(row.cancelled_at,h.now());
  assert.equal((await(await h.list()).json()).requests.length,0);assert.equal(h.db.prepare('SELECT COUNT(*) n FROM slack_lock_code_messages').get().n,0);
  assert.equal((await h.cancel(cancellationRequest(parentTs))).status,200);assert.equal(h.calls.length,2);
  h.signInAs('hannah.shu@flyzipline.com');assert.equal((await h.confirm(confirmationRequest(parentTs))).status,409);assert.equal(h.calls.length,2);
 }finally{h.db.close()}
});

test('only group members or requesters cancel; legacy editor grants never bypass membership',async()=>{
 const h=harness();try{
  h.signInAs('new.viewer@flyzipline.com');let {parentTs}=await(await h.post(request())).json();
  h.db.prepare('UPDATE tower_ntrip_approvals SET requester_email=NULL WHERE parent_ts=?').run(parentTs);
  assert.equal((await h.cancel(cancellationRequest(parentTs))).status,403);
  h.signInAs('gio.baena@flyzipline.com');assert.equal((await(await h.list()).json()).requests[0].canCancel,true);assert.equal((await h.cancel(cancellationRequest(parentTs))).status,200);
  h.signInAs('new.viewer@flyzipline.com');({parentTs}=await(await h.post(request())).json());
  h.db.prepare('INSERT INTO dashboard_editor_grants (email,added_by,added_at) VALUES (?,?,?)').run('added.editor@flyzipline.com','hannah.shu@flyzipline.com',h.now());
  h.signInAs('added.editor@flyzipline.com');assert.equal((await h.cancel(cancellationRequest(parentTs))).status,403);
 }finally{h.db.close()}
});

test('cancellation validates identity, origin and body before Slack deletion',async()=>{
 const h=harness();try{
  const {parentTs}=await(await h.post(request())).json();
  assert.equal((await h.cancel(cancellationRequest(parentTs,{},'https://evil.test'))).status,403);
  assert.equal((await h.cancel(cancellationRequest(parentTs,{email:'hannah.shu@flyzipline.com'}))).status,400);
  assert.equal((await h.cancel(cancellationRequest('invalid'))).status,400);
  h.anonymous();assert.equal((await h.cancel(cancellationRequest(parentTs))).status,401);assert.equal(h.calls.length,1);
 }finally{h.db.close()}
});

test('failed cancellation keeps code release blocked and safely retries the same Slack message',async()=>{
 const h=harness();try{
  h.code();h.healthy();const {parentTs}=await(await h.post(request())).json();h.fail('chat.delete');
  assert.equal((await h.cancel(cancellationRequest(parentTs))).status,409);
  assert.equal(h.db.prepare('SELECT status FROM tower_ntrip_approvals').get().status,'cancel_failed');
  assert.equal((await(await h.list()).json()).requests[0].canCancel,true);
  assert.equal((await h.confirm(confirmationRequest(parentTs))).status,409);
  h.fail('missing-parent');assert.equal((await h.cancel(cancellationRequest(parentTs))).status,200);
  assert.equal(h.db.prepare('SELECT status FROM tower_ntrip_approvals').get().status,'cancelled');
  assert.deepEqual(h.calls.filter(c=>c.method==='chat.delete').map(c=>c.payload.ts),[parentTs,parentTs]);
  assert.equal(h.db.prepare('SELECT COUNT(*) n FROM slack_lock_code_messages').get().n,0);
 }finally{h.db.close()}
});

test('cancellation cannot delete a released-code request or an observed lowering',async()=>{
 const h=harness();try{
  h.code();h.healthy();let {parentTs}=await(await h.post(request())).json();await h.confirm(confirmationRequest(parentTs));
  assert.equal((await h.cancel(cancellationRequest(parentTs))).status,409);assert.equal(h.calls.filter(c=>c.method==='chat.delete').length,0);
  ({parentTs}=await(await h.post(request())).json());h.db.prepare('UPDATE tower_lowering_threads SET lowered_at=? WHERE parent_ts=?').run(h.now(),parentTs);
  assert.equal((await h.cancel(cancellationRequest(parentTs))).status,409);assert.equal(h.calls.filter(c=>c.method==='chat.delete').length,0);
 }finally{h.db.close()}
});

test('racing approval and cancellation can never both release a code and delete the request',async()=>{
 const h=harness();try{
  h.code();h.healthy();const {parentTs}=await(await h.post(request())).json();
  const [cancel,confirm]=await Promise.all([h.cancel(cancellationRequest(parentTs)),h.confirm(confirmationRequest(parentTs))]);
  const deleted=h.calls.some(c=>c.method==='chat.delete'),released=h.calls.some(c=>c.method==='chat.postMessage'&&c.payload.thread_ts===parentTs);
  assert.equal(deleted&&released,false);assert.equal(deleted||released,true);assert.ok(cancel.status===409||confirm.status===409);
 }finally{h.db.close()}
});

test('cancelled newest request does not capture later alerts or fall back to an older request thread',async()=>{
 const h=harness();try{
  await h.post(request());h.advance(10);const {parentTs}=await(await h.post(request())).json();await h.cancel(cancellationRequest(parentTs));h.advance(100);
  const count=h.calls.length;assert.equal(await h.sendLoweredNoticeInRequestThread(body.towerId,h.now(),'lowered'),false);assert.equal(h.calls.length,count);
  await h.checkTowerAlerts([{tower:body.towerId,site:body.siteName,lowered:true,at:h.now()}]);
  assert.equal(h.calls.length,count);
 }finally{h.db.close()}
});

test('expired approvals stay cancellable and interrupted cancellation can be safely resumed',async()=>{
 const h=harness();try{
  h.signInAs('new.viewer@flyzipline.com');const {parentTs}=await(await h.post(request())).json();h.advance(25*60*60_000);
  let list=await(await h.list()).json();assert.equal(list.requests[0].confirmable,false);assert.equal(list.requests[0].canCancel,true);
  h.db.prepare("UPDATE tower_ntrip_approvals SET status='cancelling',cancelled_at=? WHERE parent_ts=?").run(h.now(),parentTs);
  assert.equal((await h.cancel(cancellationRequest(parentTs))).status,409);assert.equal(h.calls.length,1);
  h.advance(61_000);list=await(await h.list()).json();assert.equal(list.requests[0].canCancel,true);
  assert.equal((await h.cancel(cancellationRequest(parentTs))).status,200);assert.equal(h.calls.at(-1).payload.ts,parentTs);
 }finally{h.db.close()}
});

test('request alone never releases a code; Slack button opens its specific pending approval',async()=>{
 const h=harness();try{
  h.code();h.healthy();const result=await(await h.post(request())).json();
  assert.equal(result.awaitingConfirmation,true);assert.equal(result.codeSent,false);assert.equal(h.calls.length,1);
  assert.match(h.calls[0].payload.text,/<!subteam\^S0CF5RJNGP5\|rtk-resurveyors>/);
  assert.doesNotMatch(h.calls[0].payload.text,/S0BJF5XERRN|dfw-gsso-oncall/);
  const approval=h.db.prepare('SELECT * FROM tower_ntrip_approvals').get();
  assert.equal(approval.status,'pending');assert.equal(approval.parent_ts,result.parentTs);
  assert.equal(h.calls[0].payload.blocks[1].elements[0].url,'https://walmart-dds-towers.zipline.chatgpt.site/?ntripRequest='+approval.id);
  assert.equal(h.db.prepare('SELECT COUNT(*) n FROM slack_lock_code_messages').get().n,0);
  assert.ok(!JSON.stringify(await(await h.list()).json()).includes('fixture-lock'));
 }finally{h.db.close()}
});

test('only verified group members can confirm; GET, forged inputs and cross-origin requests never release',async()=>{
 const h=harness();try{
  h.code();h.healthy();const {parentTs}=await(await h.post(request())).json();
  for(const email of ['eddy.ceniceros@flyzipline.com','nestor.arteaga@flyzipline.com','fake@flyzipline.com']){
   h.signInAs(email);assert.equal((await h.confirm(confirmationRequest(parentTs))).status,403);
   assert.equal((await(await h.list()).json()).canConfirm,false);
   await assert.rejects(h.confirmNtripDisabled(parentTs,email));
  }
  h.signInAs('hannah.shu@flyzipline.com');await h.list();assert.equal(h.calls.length,1);
  assert.equal((await h.confirm(confirmationRequest(parentTs,{},'https://evil.test'))).status,403);
  assert.equal((await h.confirm(confirmationRequest(parentTs,{confirmedBy:'fake'}))).status,400);
  assert.equal((await h.confirm(confirmationRequest(parentTs,{ntripDisabled:false}))).status,400);
  h.anonymous();assert.equal((await h.confirm(confirmationRequest(parentTs))).status,401);assert.equal(h.calls.length,1);
 }finally{h.db.close()}
});

test('each current group member releases once into the original thread with audit and three-hour expiry',async()=>{
 const h=harness();try{
  h.code();h.healthy();
  for(const email of ['hannah.shu@flyzipline.com','justin.barlage@flyzipline.com','tom.pooler@flyzipline.com','vicente.ibarra@flyzipline.com','pavani.tenneti@flyzipline.com']){
   h.signInAs(email);const {parentTs}=await(await h.post(request())).json();const before=h.calls.length;
   const results=await Promise.all([h.confirm(confirmationRequest(parentTs)),h.confirm(confirmationRequest(parentTs))]);
   assert.ok(results.some(response=>response.status===200));assert.equal(h.calls.length,before+2);
   const code=h.calls.slice(before).find(c=>c.method==='chat.postMessage');assert.equal(code.payload.thread_ts,parentTs);assert.equal(code.payload.blocks.find(b=>b.text.type==='plain_text').text.type,'plain_text');
   const update=h.calls.at(-1);assert.equal(update.method,'chat.update');assert.equal(update.payload.ts,parentTs);assert.equal(update.payload.blocks.some(b=>b.type==='actions'),false);assert.match(update.payload.text,/NTRIP disabled — confirmed/);assert.match(update.payload.text,/Requested by: <@/);assert.ok(!JSON.stringify(update).includes('fixture-lock'));
   const approval=h.db.prepare('SELECT * FROM tower_ntrip_approvals WHERE parent_ts=?').get(parentTs);
   assert.equal(approval.status,'sent');assert.equal(approval.confirmed_by,email);assert.equal(approval.confirmed_at,h.now());
   assert.equal((await h.confirm(confirmationRequest(parentTs))).status,200);assert.equal(h.calls.length,before+3);assert.equal(h.calls.slice(before).filter(c=>c.method==='chat.postMessage').length,1);
   const job=h.db.prepare('SELECT * FROM slack_lock_code_messages WHERE parent_ts=?').get(parentTs);assert.equal(job.expires_at-h.now(),3*60*60_000);
  }
 }finally{h.db.close()}
});

test('expired approvals and uncertain Slack deliveries cannot be replayed',async()=>{
 const h=harness();try{
  h.code();h.healthy();let {parentTs}=await(await h.post(request())).json();h.advance(24*60*60_000+1);
  assert.equal((await h.confirm(confirmationRequest(parentTs))).status,409);assert.equal(h.calls.length,1);
  h.healthy();({parentTs}=await(await h.post(request())).json());h.fail('chat.postMessage');
  await h.confirm(confirmationRequest(parentTs));const count=h.calls.length;h.fail('');
  assert.equal((await h.confirm(confirmationRequest(parentTs))).status,409);assert.equal(h.calls.length,count);
  assert.equal(h.db.prepare('SELECT status FROM tower_ntrip_approvals WHERE parent_ts=?').get(parentTs).status,'uncertain');
 }finally{h.db.close()}
});

test('test-channel routing posts requests and code only in the test channel and disables the original webhook fallback',async()=>{
 const h=harness('C0CF79RJJCD');try{
  h.code();h.healthy();const result=await(await h.postThenConfirm(request())).json();assert.equal(result.codeSent,true);
  assert.equal(h.calls.length,3);assert.ok(h.calls.every(c=>c.payload.channel==='C0CF79RJJCD'));
  h.fail('invalid_auth');const before=h.calls.length;assert.equal((await h.post(request())).status,502);
  assert.equal(h.calls.length,before+1);assert.equal(h.calls.at(-1).method,'chat.postMessage');
 }finally{h.db.close()}
});

test('switching channel blocks old approvals but preserves cancellation and expired-code cleanup in their stored channel',async()=>{
 const h=harness('C0CF79RJJCD');try{
  h.code();h.healthy();const {parentTs}=await(await h.post(request())).json();
  h.db.prepare("UPDATE tower_lowering_threads SET channel_id='C0C4DH5MTHB'").run();
  assert.equal((await h.confirm(confirmationRequest(parentTs))).status,409);assert.equal(h.calls.length,1);
  assert.equal(h.db.prepare('SELECT status FROM tower_ntrip_approvals').get().status,'pending');
  assert.equal((await h.cancel(cancellationRequest(parentTs))).status,200);assert.equal(h.calls.at(-1).payload.channel,'C0C4DH5MTHB');
  await h.postThenConfirm(request());h.db.prepare("UPDATE slack_lock_code_messages SET channel_id='C0C4DH5MTHB'").run();
  h.advance(3*60*60_000+1);const cleanup=await h.cleanupExpiredLockCodes();assert.equal(cleanup.deleted,1);
  assert.equal(h.calls.at(-1).method,'chat.delete');assert.equal(h.calls.at(-1).payload.channel,'C0C4DH5MTHB');
 }finally{h.db.close()}
});

test('old lowering threads and due followups move new posts to the active channel without cross-channel thread IDs',async()=>{
 const h=harness('C0CF79RJJCD');try{
  const {parentTs}=await(await h.post(request())).json();h.db.prepare("UPDATE tower_lowering_threads SET channel_id='C0C4DH5MTHB'").run();
  await h.sendTowerLoweredNotice(body.towerId,h.now()+1,'Lowered fixture');
  assert.equal(h.calls.at(-1).payload.channel,'C0CF79RJJCD');assert.equal(h.calls.at(-1).payload.thread_ts,undefined);
  await h.sendRaisedSurveyReminder(body.towerId,body.siteName,h.now()+2,null,'Survey fixture');
  assert.equal(h.db.prepare('SELECT channel_id FROM tower_survey_followups').get().channel_id,'C0CF79RJJCD');
  h.db.prepare("UPDATE tower_survey_followups SET channel_id='C0C4DH5MTHB',parent_ts=?").run(parentTs);
  h.db.prepare('UPDATE tower_survey_followups SET claimed_at=reminded_at').run();h.advance(24*60*60_000+1);assert.equal(await h.sendDueSurveyFollowups(),1);
  assert.equal(h.calls.at(-1).payload.channel,'C0CF79RJJCD');assert.equal(h.calls.at(-1).payload.thread_ts,undefined);
 }finally{h.db.close()}
});

function harness(channel = 'C0C4DH5MTHB') {
  const db = new DatabaseSync(':memory:');
  for (const name of ['0000_young_harrier.sql','0003_tower_alert_monitor.sql','0006_slack_lock_code_cleanup.sql','0007_tower_lowering_threads.sql','0008_tower_survey_followups.sql','0009_ntrip_approvals.sql','0010_dashboard_editor_grants.sql','0011_lowering_request_cancellation.sql','0012_slack_followup_channel.sql','0013_brainy_silvermane.sql','0014_survey_completion.sql','0016_certain_vampiro.sql','0017_breezy_calypso.sql']) db.exec(fs.readFileSync(new URL('../drizzle/'+name,import.meta.url),'utf8'));
  let user={userId:'id:hannah.shu@flyzipline.com',displayName:'Dashboard Viewer',email:'hannah.shu@flyzipline.com'}, now=Date.now(), serial=0, failure='';
  const calls=[],lookups=[],directoryCalls=[],accessCalls=[];
  let groupMembers=["U0BUG9BS6Q3","U0A2A8F74MB","U0BLVJCGWFK","U0BLPEF0ETU","U0VICENTE1","U0AS8CQSE02"];
  let directoryRows=[['p2-tower-264','US/DFW/Anna/Walmart-6963'],['p2-tower-265','US/DFW/Anna/Walmart-6963']];
  const env={DB:{prepare(sql){const statement=db.prepare(sql);const wrap=(args=[])=>({bind(...values){return wrap(values)},async first(){return statement.get(...args)||null},async all(){return {results:statement.all(...args)}},async run(){return {meta:{changes:Number(statement.run(...args).changes)}}}});return wrap();}},SECRET_SLACK_BOT_TOKEN:{get:async()=> 'xoxb-fixture-only'},SECRET_SLACK_WEBHOOK_URL:{get:async()=> 'https://hooks.slack.com/services/fixture-only'}};
  class Clock extends Date { static now(){return now;} }
  const modules={};
  function load(path){const exports={};let input=fs.readFileSync(new URL(path,import.meta.url),'utf8');if(path==='../lib/slack-lock-codes.ts')input=input.replace(/const CHANNEL: string = "[^"]+";/,`const CHANNEL: string = "${channel}";`);const source=ts.transpileModule(input,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
    vm.runInNewContext(source,{exports,Error,Response,URL,URLSearchParams,AbortSignal,crypto,Date:Clock,fetch:async(url,options)=>{
      assert.equal(options.redirect,'manual');const parsed=new URL(url),method=parsed.pathname.split('/').at(-1);
      if(options.method==='GET' && ['auth.test','usergroups.users.list'].includes(method)) {
        accessCalls.push({method,url});
        if(method==='auth.test')return Response.json({ok:true,team_id:failure==='wrong-token-team'?'T-OTHER':'T1NMQSRKN',bot_id:'B-FIXTURE'});
        assert.equal(parsed.searchParams.get('usergroup'),'S0CF5RJNGP5');assert.equal(parsed.searchParams.get('team_id'),'T1NMQSRKN');
        if(failure===method)return Response.json({ok:false,error:'missing_scope'});
        return Response.json({ok:true,users:failure==='bad-group'?[123]:groupMembers});
      }
      if(method==='users.lookupByEmail') {
        assert.equal(options.method,'GET');const email=parsed.searchParams.get('email');lookups.push(email);
        if(failure===method)return Response.json({ok:false,error:'missing_scope'});
        return Response.json({ok:true,user:{id:modules.requesters.requesterSlackId(email)||(email==='vicente.ibarra@flyzipline.com'?'U0VICENTE1':'U0NEWUSER123'),team_id:failure==='wrong-team'?'T-OTHER':'T1NMQSRKN',deleted:failure==='deleted',is_bot:failure==='bot',profile:{email:failure==='wrong-email'?'wrong@flyzipline.com':email}}});
      }
      const payload=JSON.parse(options.body);calls.push({method,payload});
      if(url.startsWith('https://hooks.slack.com/'))return new Response('ok');
      if(failure==='invalid_auth' && method==='chat.postMessage')return Response.json({ok:false,error:'invalid_auth'});
      if(failure==='missing-parent' && method==='chat.delete')return Response.json({ok:false,error:'message_not_found'});if(method===failure)return Response.json({ok:false,error:'ratelimited'});
      if(method==='auth.test')return Response.json({ok:true,team_id:'T1NMQSRKN',bot_id:'B-FIXTURE'});
      if(method==='reactions.add' && failure==='already-reacted')return Response.json({ok:false,error:'already_reacted'});
      if(method==='reactions.add' && failure==='reaction-scope')return Response.json({ok:false,error:'missing_scope'});
      if(method==='chat.update')return Response.json({ok:true,channel:payload.channel,ts:payload.ts});
      return Response.json({ok:true,channel:payload.channel,ts:'1700000000.'+String(++serial).padStart(6,'0')});
    },require(name){if(name==='./dashboard-editors'||name==='@/lib/dashboard-editors')return modules.editors;if(name==='@/lib/dashboard-access')return modules.dashboardAccess;if(name==='./ntrip-access'||name==='@/lib/ntrip-access')return modules.access;if(name==='cloudflare:workers')return {env};if(name==='@/app/chatgpt-auth')return {getChatGPTUser:async()=>user};if(name==='@/lib/slack-lock-codes'||name==='./slack-lock-codes')return modules.slack;if(name==='@/lib/slack-requesters'||name==='./slack-requesters')return modules.requesters;if(name==='./tower-observations')return modules.observations;if(name==='./connectors')return {connectorsForRequest(){return {async invoke(id,action,args){directoryCalls.push(args.sql);if(failure==='tower-directory')return {status:'binding_unavailable'};return {status:'success',result:{content:[{type:'text',text:JSON.stringify({result_set:{data:directoryRows,resultSetMetaData:{numRows:directoryRows.length,rowType:[{name:'TOWER_ID'},{name:'SITE_NAME'}]}}})}]}};}}}};if(name==='./rtk-tower-sql')return {RTK_TOWERS_SQL:'fixture directory'};if(name==='@/lib/lowering-eligibility')return modules.eligibility;if(name==='./connector-context')return {connectorDiagnostics(){return {}}};if(name==='./tower-monitor-sql')return {TOWER_MONITOR_SQL:''};throw new Error(name);}});return exports;}
  modules.dashboardAccess=load('../lib/dashboard-access.ts');modules.requesters=load('../lib/slack-requesters.ts');modules.access=load('../lib/ntrip-access.ts');modules.editors=load('../lib/dashboard-editors.ts');modules.slack=load('../lib/slack-lock-codes.ts');modules.eligibility=load('../lib/lowering-eligibility.ts');const route=load('../app/api/tower-lowering-requests/route.ts');const confirmations=load('../app/api/ntrip-confirmations/route.ts');const cancellation=load('../app/api/tower-lowering-requests/cancel/route.ts');const surveyClaims=load('../app/api/survey-claims/route.ts');const surveyTest=load('../app/api/survey-claims/test/route.ts');
  modules.observations=load('../lib/tower-observations.ts');const monitor=load('../lib/tower-monitor.ts');
  return {db,calls,lookups,directoryCalls,accessCalls,members(ids){groupMembers=ids},...modules.access,...modules.editors,directory(rows){directoryRows=rows},...modules.eligibility,...modules.requesters,...modules.slack,...monitor,readSurveyTest:surveyTest.GET,createSurveyTest:surveyTest.POST,claim:surveyClaims.POST,readClaim:surveyClaims.GET,cancel:cancellation.POST,post:route.POST,confirm:confirmations.POST,list:confirmations.GET,async postThenConfirm(req){
 const response=await route.POST(req);if(response.status!==200)return response;
 const result=await response.json();if(!result.awaitingConfirmation)return Response.json(result);
 const released=await modules.slack.confirmNtripDisabled(result.parentTs,'hannah.shu@flyzipline.com');
 return Response.json({...result,...released});
},signInAs(email){user={userId:'id:'+email.trim().toLowerCase(),displayName:'Dashboard Viewer',email}},now(){return now},anonymous(){user=null},advance(ms){now+=ms},fail(method){failure=method},healthy(){db.prepare('INSERT OR REPLACE INTO slack_lock_code_cleanup VALUES (1,?,NULL)').run(now)},code(){db.prepare('INSERT INTO tower_overrides (tower_id,lock_code,updated_at) VALUES (?,?,?)').run('p2-tower-264','fixture-lock','test')}};
}
const body={towerId:'p2-tower-264',siteName:'/USA/DFW/Anna/Walmart-6963'};

const request=(value=body,origin='https://site.test')=>new Request('https://site.test/api/tower-lowering-requests',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(value)});

test('every RTK status and saved survey state can request lowering, including single-tower sites',async()=>{
 const h=harness();try{
  h.directory([['p2-tower-264','US/DFW/Anna/Walmart-6963']]);
  for(const status of ['Active','Down','In progress','Not active, survey completed','Unknown']){
   h.db.prepare("INSERT OR REPLACE INTO tower_overrides(tower_id,rtk_status,survey_activation,updated_at) VALUES (?,?,'Survey completed / Not active','fixture')").run(body.towerId,status);
   assert.equal((await h.post(request())).status,200);
  }
  assert.equal(h.calls.filter(c=>c.method==='chat.postMessage').length,5);
 }finally{h.db.close();}
});

test('requests still require a verifiable current tower and use its authoritative site',async()=>{
 const h=harness();try{
  h.fail('tower-directory');assert.equal((await h.post(request())).status,502);h.fail('');
  for(const rows of [[],[['p2-tower-264','US/DFW/Anna/Walmart-6963'],['p2-tower-264','US/DFW/Bedford/Walmart-1178']],[['bad','US/DFW/Anna/Walmart-6963']]]){
   h.directory(rows);assert.equal((await h.post(request())).status,502);
  }
  h.directory([['p2-tower-139','US/DFW/Bedford/Walmart-1178']]);assert.equal((await h.post(request())).status,409);
  assert.equal(h.calls.length,0);assert.equal(h.lookups.length,0);
  h.directory([['p2-tower-264','US/DFW/Anna/Walmart-6963']]);
  assert.equal((await h.post(request({...body,siteName:'US/DFW/Bedford/Walmart-1178'}))).status,200);
  assert.match(h.calls[0].payload.text,/Anna/);assert.doesNotMatch(h.calls[0].payload.text,/Bedford/);
 }finally{h.db.close();}
});

test('status changes do not strand an existing request: authorized confirmation and cancellation remain available',async()=>{
 const h=harness();try{
  h.code();h.healthy();const first=await(await h.post(request())).json();
  h.db.prepare("UPDATE tower_overrides SET rtk_status='In progress' WHERE tower_id=?").run(body.towerId);
  assert.equal((await h.confirm(confirmationRequest(first.parentTs))).status,200);
  h.db.prepare("UPDATE tower_overrides SET rtk_status='Active' WHERE tower_id=?").run(body.towerId);
  const second=await(await h.post(request())).json();
  h.db.prepare("UPDATE tower_overrides SET rtk_status='Down' WHERE tower_id=?").run(body.towerId);
  assert.equal((await h.cancel(cancellationRequest(second.parentTs))).status,200);
 }finally{h.db.close()}
});

test('all listed towers have an enabled lowering button regardless of site or survey status; sending prevents double clicks',()=>{
 const source=fs.readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const functions=source.slice(source.indexOf('function canRequestTowerLowering('),source.indexOf('\nasync function cancelLoweringRequest(',source.indexOf('function canRequestTowerLowering(')));
 const context=vm.createContext({ntripRequests:[],pendingLoweringRequests:new Set(),escapeHtml:s=>String(s)});vm.runInContext(functions,context);
 const site={id:'tower',towerId:body.towerId,siteName:body.siteName,surveyActivation:'Survey completed / Not active',units:[]};
 for(const status of ['Active','Down','In progress','Not active, survey completed',undefined]){
  site.units=[{status}];assert.equal(context.canRequestTowerLowering(site),true);
  assert.doesNotMatch(context.loweringControls(site),/class="lowering-request-button"[^>]*disabled/);
 }
 context.pendingLoweringRequests.add(site.towerId);assert.match(context.loweringControls(site),/class="lowering-request-button"[^>]*disabled/);
});

test('Jason is mentioned using his verified Slack ID even while email lookup lacks approval',async()=>{
 const h=harness();try{
  h.signInAs('jason.proud@flyzipline.com');h.fail('users.lookupByEmail');
  assert.equal((await h.post(request())).status,200);
  assert.match(h.calls[0].payload.text,/Requested by: <@U0BKBFHLB0B>/);
 }finally{h.db.close()}
});

test('anonymous, cross-origin, malformed and client-supplied code requests never reach Slack',async()=>{
 const h=harness();try{assert.equal((await h.postThenConfirm(request(body,'https://elsewhere.test'))).status,403);for(const input of [null,[],{...body,towerId:'bad'},{...body,siteName:'Anna'},{...body,requester:'fake'},{...body,lockCode:'injected'}])assert.equal((await h.postThenConfirm(request(input))).status,400);h.anonymous();assert.equal((await h.postThenConfirm(request())).status,401);assert.equal(h.calls.length,0);}finally{h.db.close()}
});
test('viewer request creates a bot parent and code reply in that same thread; code stays out of browser and queue',async()=>{
 const h=harness();try{h.code();h.healthy();const response=await h.postThenConfirm(request());assert.equal(response.status,200);const result=await response.json();assert.equal(result.codeSent,true);assert.ok(!JSON.stringify(result).includes('fixture-lock'));assert.equal(h.calls.length,3);const [parent,reply]=h.calls;assert.ok(parent.payload.text.startsWith('Tower lowering request\n\n'));assert.ok(!parent.payload.text.includes('THIS IS A TEST'));assert.ok(!parent.payload.text.includes('Replying in Slack'));assert.ok(!reply.payload.text.includes('THIS IS A TEST'));assert.match(parent.payload.text,/Requested by: <@U0BUG9BS6Q3>/);assert.ok(!parent.payload.text.includes('fixture-lock'));assert.equal(reply.payload.thread_ts,'1700000000.000001');assert.equal(reply.payload.reply_broadcast,false);assert.equal(reply.payload.blocks.find(b=>b.text.type==='plain_text').text.type,'plain_text');assert.match(reply.payload.text,/fixture-lock/);const job=h.db.prepare('SELECT * FROM slack_lock_code_messages').get();assert.equal(job.parent_ts,reply.payload.thread_ts);assert.equal(job.code_message_ts,'1700000000.000002');assert.equal(job.expires_at-job.created_at,3*60*60_000);assert.ok(!JSON.stringify(job).includes('fixture-lock'));}finally{h.db.close()}
});
test('missing code sends a helpful thread reply instead of an invented code',async()=>{
 const h=harness();try{h.healthy();const result=await(await h.postThenConfirm(request())).json();assert.equal(result.codeSent,false);assert.match(h.calls[1].payload.text,/No lock code is saved/);assert.equal(h.db.prepare('SELECT COUNT(*) n FROM slack_lock_code_messages').get().n,0);}finally{h.db.close()}
});

test('requester mention follows authenticated email, preserves plain code replies, and escapes injected mentions',async()=>{
 const h=harness();try{
  h.code();h.healthy();h.signInAs(' MARK.TRUTY@FLYZIPLINE.COM ');
  const response=await h.postThenConfirm(request({...body,siteName:'/US/<@U0UNWANTED>/Walmart-6963'}));assert.equal(response.status,200);
  const [parent,code]=h.calls;assert.match(parent.payload.text,/Requested by: <@U0B77GTV1CG>/);
  assert.match(parent.payload.text,/<!subteam\^S0CF5RJNGP5\|rtk-resurveyors>/);assert.equal(parent.payload.mrkdwn,true);
  assert.ok(!parent.payload.text.includes('U0UNWANTED'));assert.match(parent.payload.text,/US\/DFW\/Anna\/Walmart-6963/);assert.equal(parent.payload.blocks[0].text.type,'mrkdwn');
  assert.equal(code.payload.blocks.find(b=>b.text.type==='plain_text').text.type,'plain_text');assert.equal(code.payload.thread_ts,'1700000000.000001');
  const before=h.calls.length;const invalid=await h.postThenConfirm(request({...body,requesterId:'U0UNWANTED'}));assert.equal(invalid.status,400);assert.equal(h.calls.length,before);
 }finally{h.db.close()}
});

test('unmapped viewers still request lowering with a visible no-ping warning',async()=>{
 const h=harness();try{
  h.signInAs('new.viewer@flyzipline.com');h.fail('users.lookupByEmail');const result=await(await h.post(request())).json();
  assert.equal(result.sent,true);assert.match(result.warning,/without a Slack ping/);
  assert.match(h.calls[0].payload.text,/Requested by: Dashboard Viewer/);assert.equal(h.calls[0].payload.blocks[0].text.type,'mrkdwn');
  assert.match(h.calls[0].payload.text,/<!subteam\^S0CF5RJNGP5\|rtk-resurveyors>/);
 }finally{h.db.close()}
});

test('new requesters resolve through Slack without a saved mapping, including mixed-case Nestor email',async()=>{
 const h=harness();try{
  h.signInAs('new.viewer@flyzipline.com');await h.postThenConfirm(request());assert.match(h.calls[0].payload.text,/Requested by: <@U0NEWUSER123>/);
  assert.deepEqual(h.lookups,['new.viewer@flyzipline.com','hannah.shu@flyzipline.com']);assert.equal(h.calls[0].payload.blocks[0].text.type,'mrkdwn');
  h.signInAs('Nestor.Arteaga@flyzipline.com');await h.postThenConfirm(request());assert.match(h.calls[2].payload.text,/Requested by: <@U0AQBGN6ENR>/);
  assert.deepEqual(h.lookups.slice(-2),['nestor.arteaga@flyzipline.com','hannah.shu@flyzipline.com']);
 }finally{h.db.close()}
});

test('wrong account, workspace, deactivated user and bot lookup responses never become requester pings',async()=>{
 const h=harness();try{
  for(const failure of ['wrong-email','wrong-team','deleted','bot']) {h.fail(failure);await assert.rejects(h.lookupRequesterSlackId('new.viewer@flyzipline.com'));assert.equal(await h.resolveRequesterSlackId('new.viewer@flyzipline.com'),undefined);}
  h.fail('users.lookupByEmail');assert.equal(await h.resolveRequesterSlackId('Nestor.Arteaga@flyzipline.com'),'U0AQBGN6ENR');
  const count=h.calls.length;const status=await h.requesterMentionStatus();assert.equal(status.automaticLookup,false);assert.equal(h.calls.length,count);
 }finally{h.db.close()}
});
test('no cleanup heartbeat or a stale heartbeat withholds the code while preserving the request',async()=>{
 const h=harness();try{h.code();let r=await(await h.postThenConfirm(request())).json();assert.equal(r.codeSent,false);assert.equal(h.calls.length,1);h.healthy();h.advance(91*60_000);r=await(await h.postThenConfirm(request())).json();assert.equal(r.codeSent,false);assert.equal(h.calls.length,2);}finally{h.db.close()}
});
test('cleanup never deletes early or deletes the parent and is idempotent',async()=>{
 const h=harness();try{h.code();h.healthy();await h.postThenConfirm(request());await h.cleanupExpiredLockCodes();assert.equal(h.calls.filter(c=>c.method==='chat.delete').length,0);h.advance(3*60*60_000+1);let r=await h.cleanupExpiredLockCodes();assert.equal(r.deleted,1);const deleted=h.calls.filter(c=>c.method==='chat.delete');assert.equal(deleted.length,1);assert.equal(deleted[0].payload.ts,'1700000000.000002');assert.equal(deleted[0].payload.channel,'C0C4DH5MTHB');r=await h.cleanupExpiredLockCodes();assert.equal(r.deleted,0);assert.equal(h.calls.filter(c=>c.method==='chat.delete').length,1);}finally{h.db.close()}
});
test('failed deletion stays queued, blocks new code release, and retries on a later check',async()=>{
 const h=harness();try{h.code();h.healthy();await h.postThenConfirm(request());h.advance(3*60*60_000+1);h.fail('chat.delete');let r=await h.cleanupExpiredLockCodes();assert.equal(r.failed,1);assert.equal(r.healthy,false);assert.equal(h.db.prepare('SELECT deleted_at FROM slack_lock_code_messages').get().deleted_at,null);const calls=h.calls.length;const result=await(await h.postThenConfirm(request())).json();assert.equal(result.codeSent,false);assert.equal(h.calls.length,calls+1);h.fail('');r=await h.cleanupExpiredLockCodes();assert.equal(r.deleted,1);assert.equal(r.healthy,true);}finally{h.db.close()}
});
test('cleanup status is read-only and contains no lock codes',async()=>{
 const h=harness();try{h.code();h.healthy();const state=await h.lockCodeCleanupStatus();assert.equal(h.calls.length,0);assert.equal(state.healthy,true);assert.ok(!JSON.stringify(state).includes('fixture-lock'));}finally{h.db.close()}
});

test('invalid bot authentication preserves the webhook request and never posts a code',async()=>{const h=harness();try{h.code();h.healthy();h.fail('invalid_auth');const response=await h.postThenConfirm(request());assert.equal(response.status,200);const result=await response.json();assert.equal(result.sent,true);assert.equal(result.codeSent,false);assert.match(result.warning,/token is corrected/);assert.equal(h.calls.length,2);assert.ok(!h.calls[1].payload.text.includes('fixture-lock'));assert.equal(h.db.prepare('SELECT COUNT(*) n FROM slack_lock_code_messages').get().n,0);}finally{h.db.close()}});

test('monitor silently tracks lowering under the latest request, and mentions only RTK Resurveyors for survey reminders',async()=>{
 const h=harness();try{
  h.code();h.healthy();await h.postThenConfirm(request());h.advance(10);await h.postThenConfirm(request());h.advance(1000);
  const observation=(lowered)=>({tower:body.towerId,site:'US/DFW/Anna/Walmart-6963',lowered,at:h.now()});
  const lowered=observation(true);let result=await h.checkTowerAlerts([lowered]);
  assert.equal(result.loweredSent.length,0);assert.equal(h.calls.length,6);
  await h.checkTowerAlerts([lowered]);assert.equal(h.calls.length,6);
  h.advance(1000);await h.checkTowerAlerts([observation(false)]);
  h.advance(31*60_000);result=await h.checkTowerAlerts([observation(false)]);
  assert.equal(result.sent.length,1);assert.match(h.calls.at(-1).payload.text,/<!subteam\^S0CF5RJNGP5\|rtk-resurveyors>/);assert.doesNotMatch(h.calls.at(-1).payload.text,/<@[UW][A-Z0-9]+>/);
  assert.equal(h.calls.at(-1).payload.thread_ts,'1700000000.000003');
  assert.equal(h.calls.at(-1).payload.blocks[0].text.type,'mrkdwn');
  const reminderAt=h.now();const queue=h.db.prepare('SELECT * FROM tower_survey_followups').get();
  assert.equal(queue.due_at,reminderAt+24*60*60_000);assert.equal(queue.parent_ts,'1700000000.000003');
  assert.ok(!JSON.stringify(queue).includes('fixture-lock'));
  h.db.prepare('UPDATE tower_survey_followups SET claimed_at=reminded_at').run();const count=h.calls.length;h.advance(24*60*60_000-1);await h.sendDueSurveyFollowups();assert.equal(h.calls.length,count);
  h.advance(1);result=await h.checkTowerAlerts([observation(false)]);
  assert.equal(result.surveyFollowupsSent,1);assert.equal(h.calls.at(-1).payload.thread_ts,queue.parent_ts);
  assert.match(h.calls.at(-1).payload.text,/Please confirm completion/);assert.match(h.calls.at(-1).payload.text,/<!subteam\^S0CF5RJNGP5\|rtk-resurveyors>/);assert.doesNotMatch(h.calls.at(-1).payload.text,/<@[UW][A-Z0-9]+>/);
  await h.checkTowerAlerts([observation(false)]);assert.equal(h.calls.length,count+1);
  assert.equal((await h.surveyFollowupStatus()).pending,0);
 }finally{h.db.close()}
});

test('unrequested lowering is silent and still produces one resurvey and threaded 24h followup',async()=>{
 const h=harness();try{
  const row=lowered=>({tower:body.towerId,site:'US/DFW/Anna/Walmart-6963',lowered,at:h.now()});
  const lowered=row(true);await h.checkTowerAlerts([lowered]);await h.checkTowerAlerts([lowered]);assert.equal(h.calls.length,0);
  h.advance(1000);await h.checkTowerAlerts([row(false)]);h.advance(29*60_000);await h.checkTowerAlerts([row(false)]);assert.equal(h.calls.length,0);
  h.advance(60_000);const raised=row(false);const result=await h.checkTowerAlerts([raised]);assert.equal(result.sent.length,1);assert.equal(result.loweredSent.length,0);assert.equal(h.calls.length,1);assert.equal(h.calls[0].payload.thread_ts,undefined);assert.match(h.calls[0].payload.text,/resurveyed/);
  await h.checkTowerAlerts([raised]);assert.equal(h.calls.length,1);h.db.prepare('UPDATE tower_survey_followups SET claimed_at=reminded_at').run();h.advance(24*60*60_000);assert.equal(await h.sendDueSurveyFollowups(),1);assert.equal(h.calls[1].payload.thread_ts,'1700000000.000001');assert.equal(await h.sendDueSurveyFollowups(),0);
 }finally{h.db.close()}
});

test('separate unrequested cycles each get one survey root without lowered messages',async()=>{
 const h=harness();try{
  const row=lowered=>({tower:body.towerId,site:'US/DFW/Anna/Walmart-6963',lowered,at:h.now()});
  for(let i=0;i<2;i++){await h.checkTowerAlerts([row(true)]);assert.equal(h.calls.length,i);h.advance(1000);await h.checkTowerAlerts([row(false)]);h.advance(31*60_000);await h.checkTowerAlerts([row(false)]);assert.equal(h.calls.length,i+1);assert.equal(h.calls.at(-1).payload.thread_ts,undefined);h.advance(1000);}
  h.db.prepare('UPDATE tower_survey_followups SET claimed_at=reminded_at').run();h.advance(24*60*60_000);assert.equal(await h.sendDueSurveyFollowups(),2);assert.deepEqual(h.calls.slice(2).map(c=>c.payload.thread_ts),['1700000000.000001','1700000000.000002']);
 }finally{h.db.close()}
});

test('Slack failure cannot block silent lowering; failed resurvey safely retries once',async()=>{
 const h=harness();try{
  const row=lowered=>({tower:body.towerId,site:'US/DFW/Anna/Walmart-6963',lowered,at:h.now()});
  h.fail('chat.postMessage');await h.checkTowerAlerts([row(true)]);assert.equal(h.calls.length,0);h.advance(1000);await h.checkTowerAlerts([row(false)]);h.advance(31*60_000);const raised=row(false);await assert.rejects(h.checkTowerAlerts([raised]));
  h.fail('');await h.checkTowerAlerts([raised]);await h.checkTowerAlerts([raised]);assert.equal(h.calls.length,2);assert.equal(h.db.prepare('SELECT COUNT(*) n FROM tower_survey_followups').get().n,1);
 }finally{h.db.close()}
});

test('standalone survey reminder gets its own follow-up thread; failed follow-up retries without losing the job',async()=>{
 const h=harness();try{
  await h.sendRaisedSurveyReminder('p2-tower-999','US/DFW/Anna/Walmart-6963',h.now(),null,'<!subteam^S0CF5RJNGP5|rtk-resurveyors> survey tower 999');
  assert.equal(h.calls[0].payload.thread_ts,undefined);const job=h.db.prepare('SELECT * FROM tower_survey_followups').get();assert.equal(job.parent_ts,'1700000000.000001');
  await h.sendRaisedSurveyReminder('p2-tower-999','US/DFW/Anna/Walmart-6963',h.now(),null,'duplicate');assert.equal(h.calls.length,1);
  h.db.prepare('UPDATE tower_survey_followups SET claimed_at=reminded_at').run();h.advance(24*60*60_000);h.fail('chat.postMessage');await assert.rejects(h.sendDueSurveyFollowups());assert.equal((await h.surveyFollowupStatus()).pending,1);
  h.fail('');assert.equal(await h.sendDueSurveyFollowups(),1);assert.equal(h.calls.at(-1).payload.thread_ts,job.parent_ts);
  assert.equal(await h.sendDueSurveyFollowups(),0);
 }finally{h.db.close()}
});

test('unmatched, older, and later lowering cycles keep the standalone alert; thread delivery errors stay pending',async()=>{
 const h=harness();try{
  const before=h.now()-1000;await h.postThenConfirm(request());h.advance(1000);
  assert.equal(await h.sendLoweredNoticeInRequestThread(body.towerId,before,'old event'),false);
  assert.equal(await h.sendLoweredNoticeInRequestThread('p2-tower-999',h.now(),'other tower'),false);
  h.fail('chat.postMessage');await assert.rejects(h.sendLoweredNoticeInRequestThread(body.towerId,h.now(),'lowered'));
  assert.equal(h.db.prepare('SELECT lowered_at FROM tower_lowering_threads').get().lowered_at,null);
  h.fail('');const at=h.now();assert.equal(await h.sendLoweredNoticeInRequestThread(body.towerId,at,'lowered'),true);
  const count=h.calls.length;assert.equal(await h.sendLoweredNoticeInRequestThread(body.towerId,at,'lowered'),true);assert.equal(h.calls.length,count);
  assert.equal(await h.sendLoweredNoticeInRequestThread(body.towerId,at+1000,'later cycle'),false);
  const beforeSilent=h.calls.length;await h.checkTowerAlerts([{tower:'p2-tower-999',site:'US/DFW/Anna/Walmart-6963',lowered:true,at}]);assert.equal(h.calls.length,beforeSilent);
 }finally{h.db.close()}
});

const surveyRequest=(id,extra={},origin='https://site.test')=>new Request('https://site.test/api/survey-claims',{method:'POST',headers:{origin},body:JSON.stringify({id,confirm:true,...extra})});
async function surveyFixture(h){await h.sendRaisedSurveyReminder(body.towerId,body.siteName,h.now(),null,'<!subteam^S0CF5RJNGP5|rtk-resurveyors> Survey needed');return h.db.prepare('SELECT * FROM tower_survey_followups ORDER BY reminded_at DESC LIMIT 1').get();}

test('survey reminder links to explicit dashboard claiming; GET and invalid claims never assign or post',async()=>{
 const h=harness();try{
  const row=await surveyFixture(h);const link=h.calls[0].payload.blocks[1].elements[0];assert.equal(link.text.text,'I’ll do this survey');assert.equal(new URL(link.url).searchParams.get('surveyClaim'),row.id);
  const url=new Request('https://site.test/api/survey-claims?id='+encodeURIComponent(row.id));const before=h.calls.length;
  assert.equal((await(await h.readClaim(url)).json()).canClaim,true);assert.equal(h.calls.length,before);assert.equal(h.db.prepare('SELECT claimed_by FROM tower_survey_followups').get().claimed_by,null);
  assert.equal((await h.claim(surveyRequest(row.id,{},'https://evil.test'))).status,403);
  assert.equal((await h.claim(surveyRequest(row.id,{slackId:'U0OTHER123'}))).status,400);
  assert.equal((await h.claim(surveyRequest(row.id,{confirm:false}))).status,400);
  assert.equal((await h.claim(surveyRequest('not-a-survey'))).status,400);
  h.anonymous();assert.equal((await h.claim(surveyRequest(row.id))).status,401);assert.equal((await h.readClaim(url)).status,401);assert.equal(h.calls.length,before);
 }finally{h.db.close()}
});

test('a viewer claims once and is mentioned in the thread, while completion follow-ups always tag RTK Resurveyors',async()=>{
 const h=harness();try{
  const row=await surveyFixture(h);h.signInAs('gio.baena@flyzipline.com');
  const response=await h.claim(surveyRequest(row.id));assert.equal(response.status,200);assert.equal((await response.json()).claimed,true);
  const saved=h.db.prepare('SELECT * FROM tower_survey_followups').get();assert.equal(saved.claimed_by,'id:gio.baena@flyzipline.com');assert.equal(saved.claimed_slack_id,'U0AS8CQSE02');assert.equal(saved.claim_notice_state,'sent');
  const notice=h.calls.find(c=>c.method==='chat.postMessage'&&/Surveyor =/.test(c.payload.text));assert.equal(notice.payload.thread_ts,row.parent_ts);assert.match(notice.payload.text,/<@U0AS8CQSE02>/);assert.match(notice.payload.text,/<!subteam\^S0CH9607S1L\|dallas-mx-leads>/);assert.match(notice.payload.text,/create a work order and assign it to <@U0AS8CQSE02>/);
  const update=h.calls.find(c=>c.method==='chat.update');assert.doesNotMatch(update.payload.text,/Surveyor =|dallas-mx-leads|create a work order|Surveying in progress/);assert.equal(update.payload.ts,row.reminder_ts);assert.equal(update.payload.channel,row.channel_id);assert.equal(update.payload.blocks.some(b=>b.type==='actions'),false);assert.equal(update.payload.text,row.reminder_text);assert.equal(update.payload.blocks.length,1);assert.ok(h.calls.indexOf(notice)<h.calls.indexOf(update));assert.equal(h.calls.filter(c=>/Surveyor =/.test(c.payload.text||'')).length,1);
  const posts=h.calls.filter(c=>c.method==='chat.postMessage').length;await h.claim(surveyRequest(row.id));assert.equal(h.calls.filter(c=>c.method==='chat.postMessage').length,posts);
  h.signInAs('other@flyzipline.com');assert.equal((await h.claim(surveyRequest(row.id))).status,403);assert.equal(h.db.prepare('SELECT claimed_by FROM tower_survey_followups').get().claimed_by,'id:gio.baena@flyzipline.com');
  const info=await(await h.readClaim(new Request('https://site.test/api/survey-claims?id='+encodeURIComponent(row.id)))).json();assert.equal(info.canClaim,false);assert.equal(info.isMine,false);assert.equal('claimed_by' in info,false);assert.equal('email' in info,false);
  h.advance(24*60*60_000);assert.equal(await h.sendDueSurveyFollowups(),1);assert.match(h.calls.at(-1).payload.text,/<!subteam\^S0CF5RJNGP5\|rtk-resurveyors>/);assert.doesNotMatch(h.calls.at(-1).payload.text,/<@[UW][A-Z0-9]+>|S0CH9607S1L|dallas-mx-leads/);assert.equal(h.calls.at(-1).payload.thread_ts,row.parent_ts);
 }finally{h.db.close()}
});

test('simultaneous survey volunteers cannot both claim or create duplicate thread notices',async()=>{
 const h=harness();try{
  const row=await surveyFixture(h);
  const results=await Promise.allSettled([h.claimSurvey(row.id,{userId:'id:a',email:'hannah.shu@flyzipline.com',displayName:'A',slackId:'U0BUG9BS6Q3'}),h.claimSurvey(row.id,{userId:'id:b',email:'gio.baena@flyzipline.com',displayName:'B',slackId:'U0AS8CQSE02'})]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(h.calls.filter(c=>c.method==='chat.postMessage'&&/Surveyor =/.test(c.payload.text)).length,1);
 }finally{h.db.close()}
});

test('unmatched Slack identity leaves a survey unclaimed and old-channel claim links cannot post in a new channel',async()=>{
 const h=harness();try{
  const row=await surveyFixture(h);h.signInAs('unknown@flyzipline.com');h.fail('users.lookupByEmail');assert.equal((await h.claim(surveyRequest(row.id))).status,503);assert.equal(h.db.prepare('SELECT claimed_by FROM tower_survey_followups').get().claimed_by,null);
  h.fail('');h.signInAs('hannah.shu@flyzipline.com');h.db.prepare("UPDATE tower_survey_followups SET channel_id='C0CF79RJJCD'").run();assert.equal((await h.claim(surveyRequest(row.id))).status,409);assert.equal(h.calls.length,1);
 }finally{h.db.close()}
});

test('uncertain claim delivery retains the owner, blocks other claimants, and never reposts on retry',async()=>{
 const h=harness();try{
  const row=await surveyFixture(h);h.fail('chat.postMessage');const result=await(await h.claim(surveyRequest(row.id))).json();assert.equal(result.claimed,true);assert.match(result.warning,/could not be confirmed/);
  assert.equal(h.db.prepare('SELECT claim_notice_state FROM tower_survey_followups').get().claim_notice_state,'uncertain');const count=h.calls.length;h.fail('');await h.claim(surveyRequest(row.id));assert.equal(h.calls.length,count);
  h.signInAs('gio.baena@flyzipline.com');assert.equal((await h.claim(surveyRequest(row.id))).status,409);assert.equal(h.calls.length,count);
 }finally{h.db.close()}
});

test('rejected claim notification can be retried only by its owner, and reminder update failures never repost the notice',async()=>{
 const h=harness();try{
  const row=await surveyFixture(h);h.fail('invalid_auth');let result=await(await h.claim(surveyRequest(row.id))).json();assert.equal(result.claimed,true);assert.equal(h.db.prepare('SELECT claim_notice_state FROM tower_survey_followups').get().claim_notice_state,'retryable');
  h.fail('chat.update');result=await(await h.claim(surveyRequest(row.id))).json();assert.match(result.warning,/reminder label/);assert.equal(h.db.prepare('SELECT claim_notice_state FROM tower_survey_followups').get().claim_notice_state,'sent');
  const posts=h.calls.filter(c=>c.method==='chat.postMessage'&&/Surveyor =/.test(c.payload.text)).length;h.fail('');await h.claim(surveyRequest(row.id));assert.equal(h.calls.filter(c=>c.method==='chat.postMessage'&&/Surveyor =/.test(c.payload.text)).length,posts);
 }finally{h.db.close()}
});

test('survey claims stay independent for later cycles and migration preserves already queued reminders',async()=>{
 const h=harness();try{
  const first=await surveyFixture(h);await h.claim(surveyRequest(first.id));h.advance(1000);const second=await surveyFixture(h);assert.notEqual(first.id,second.id);assert.equal((await h.getSurveyClaim(second.id,'id:hannah.shu@flyzipline.com')).canClaim,true);
  h.db.prepare('UPDATE tower_survey_followups SET reminder_text=NULL WHERE id=?').run(second.id);h.signInAs('gio.baena@flyzipline.com');assert.equal((await h.claim(surveyRequest(second.id))).status,200);
  assert.equal(h.db.prepare('SELECT COUNT(*) n FROM tower_ntrip_approvals').get().n,0);assert.equal(h.db.prepare('SELECT COUNT(*) n FROM slack_lock_code_messages').get().n,0);
 }finally{h.db.close()}
});

test('the additive survey migration preserves existing queued cycle data with unclaimed defaults',()=>{
 const db=new DatabaseSync(':memory:');try{
  db.exec(fs.readFileSync(new URL('../drizzle/0008_tower_survey_followups.sql',import.meta.url),'utf8'));db.exec(fs.readFileSync(new URL('../drizzle/0012_slack_followup_channel.sql',import.meta.url),'utf8'));
  db.prepare('INSERT INTO tower_survey_followups (id,tower_id,site_name,parent_ts,reminder_ts,reminded_at,due_at) VALUES (?,?,?,?,?,?,?)').run('old','p2-tower-264','Anna','1700000000.1','1700000000.2',123,456);
  const before=db.prepare('SELECT * FROM tower_survey_followups').get();db.exec(fs.readFileSync(new URL('../drizzle/0013_brainy_silvermane.sql',import.meta.url),'utf8'));const after=db.prepare('SELECT * FROM tower_survey_followups').get();
  for(const key of Object.keys(before))assert.equal(after[key],before[key]);assert.equal(after.claimed_by,null);assert.equal(after.claim_notice_state,null);assert.equal(after.reminder_text,null);
 }finally{db.close()}
});

const testId='aabbccdd-1234-4321-abcd-123456789abc';
const testSurveyRequest=(action='create',extra={})=>new Request('https://site.test/api/survey-claims/test',{method:'POST',headers:{origin:'https://site.test'},body:JSON.stringify({requestId:testId,action,...extra})});
test('owner test survey stays in the test channel, excludes operational queues and preserves the real monitor',async()=>{
 const h=harness();try{
  await surveyFixture(h);h.db.prepare('UPDATE tower_survey_followups SET claimed_at=reminded_at').run();const real=h.db.prepare('SELECT * FROM tower_survey_followups').get();const initial=h.calls.length;
  const response=await h.createSurveyTest(testSurveyRequest());assert.equal(response.status,200,await response.clone().text());const fixture=await response.json();assert.equal(fixture.testOnly,true);assert.match(fixture.id,/^test-survey:/);assert.match(fixture.slackUrl,/C0CF79RJJCD/);
  const parent=h.calls.at(-1);assert.equal(parent.payload.channel,'C0CF79RJJCD');assert.match(parent.payload.text,/THIS IS A TEST/);assert.doesNotMatch(parent.payload.text,/<@|<!subteam/);assert.equal(new URL(parent.payload.blocks[1].elements[0].url).searchParams.get('surveyClaim'),fixture.id);
  await h.createSurveyTest(testSurveyRequest());assert.equal(h.calls.length,initial+1);assert.equal((await h.surveyFollowupStatus()).pending,1);
  const claim=await h.claim(surveyRequest(fixture.id));assert.equal(claim.status,200);assert.ok(h.calls.slice(initial).every(call=>call.payload.channel==='C0CF79RJJCD'));assert.match(h.calls.at(-2).payload.text,/THIS IS A TEST/);assert.match(h.calls.at(-2).payload.text,/do not create a real work order/);
  const noticeCount=h.calls.length;assert.equal((await h.createSurveyTest(testSurveyRequest('followup'))).status,200);assert.match(h.calls.at(-1).payload.text,/THIS IS A TEST.*@rtk-resurveyors/);assert.equal(h.calls.at(-1).payload.thread_ts,parent.payload.thread_ts||h.db.prepare('SELECT parent_ts FROM tower_survey_followups WHERE id=?').get(fixture.id).parent_ts);
  await h.createSurveyTest(testSurveyRequest('followup'));assert.equal(h.calls.length,noticeCount+1);
  h.advance(25*60*60_000);assert.equal(await h.sendDueSurveyFollowups(),1);assert.equal(h.calls.at(-1).payload.channel,'C0C4DH5MTHB');
  assert.equal(h.db.prepare('SELECT due_at FROM tower_survey_followups WHERE id=?').get(real.id).due_at,real.due_at);assert.equal(h.db.prepare('SELECT COUNT(*) n FROM tower_alert_monitor').get().n,0);assert.equal(h.db.prepare('SELECT COUNT(*) n FROM tower_overrides').get().n,0);
 }finally{h.db.close()}
});
test('test fixture creation is owner-only and rejects custom destinations and real survey IDs',async()=>{
 const h=harness();try{
  h.anonymous();assert.equal((await h.createSurveyTest(testSurveyRequest())).status,403);h.signInAs('gio.baena@flyzipline.com');assert.equal((await h.createSurveyTest(testSurveyRequest())).status,403);
  h.signInAs('hannah.shu@flyzipline.com');assert.equal((await h.createSurveyTest(testSurveyRequest('create',{channel:'C0C4DH5MTHB'}))).status,400);assert.equal((await h.createSurveyTest(testSurveyRequest('create',{requestId:'p2-tower-264:1700000000000'}))).status,400);assert.equal((await h.createSurveyTest(testSurveyRequest('followup'))).status,409);assert.equal(h.calls.length,0);
 }finally{h.db.close()}
});
test('an uncertain test parent cannot be duplicated and a test row cannot claim an original-channel message',async()=>{
 const h=harness();try{
  h.fail('chat.postMessage');assert.equal((await h.createSurveyTest(testSurveyRequest())).status,409);const before=h.calls.length;h.fail('');assert.equal((await h.createSurveyTest(testSurveyRequest())).status,409);assert.equal(h.calls.length,before);
  h.db.prepare('DELETE FROM tower_survey_followups').run();const fixture=await(await h.createSurveyTest(testSurveyRequest())).json();h.db.prepare("UPDATE tower_survey_followups SET channel_id='C0C4DH5MTHB' WHERE id=?").run(fixture.id);const count=h.calls.length;assert.equal((await h.claim(surveyRequest(fixture.id))).status,409);assert.equal(h.calls.length,count);
 }finally{h.db.close()}
});

test('owner browser test form is read-only until an explicit same-origin submit and cannot duplicate a test',async()=>{
 const h=harness();try{
  const req=new Request('https://site.test/api/survey-claims/test?requestId='+testId);const page=await h.readSurveyTest(req);assert.equal(page.status,200);assert.match(await page.text(),/Post test survey in #rtk-bot-test/);assert.equal(h.calls.length,0);
  const form=()=>new Request('https://site.test/api/survey-claims/test',{method:'POST',headers:{origin:'https://site.test','content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({requestId:testId,action:'create'})});
  assert.equal((await h.createSurveyTest(form())).status,303);assert.equal(h.calls.length,1);assert.equal(h.calls[0].payload.channel,'C0CF79RJJCD');assert.equal((await h.createSurveyTest(form())).status,303);assert.equal(h.calls.length,1);
  h.signInAs('other@flyzipline.com');assert.equal((await h.readSurveyTest(req)).status,403);assert.equal((await h.createSurveyTest(form())).status,403);
 }finally{h.db.close()}
});

test('Slack workflow links survive the Site iframe wrapper without mutating parent state',()=>{
 const js=fs.readFileSync(new URL('../public/app.js',import.meta.url),'utf8');const helper=js.slice(js.indexOf('function workflowQueryValue'),js.indexOf('\n}',js.indexOf('function workflowQueryValue'))+2);
 const run=(local,parent)=>vm.runInNewContext(helper+';[workflowQueryValue("surveyClaim"),workflowQueryValue("ntripRequest")]',{URLSearchParams,location:{search:local},window:{parent:{location:{search:parent}}}});
 assert.deepEqual(Array.from(run('','?surveyClaim=test-survey%3Aabc&ntripRequest=request-123')),['test-survey:abc','request-123']);
 assert.deepEqual(Array.from(run('?surveyClaim=local','?surveyClaim=parent')),['local',null]);
 const blocked={};Object.defineProperty(blocked,'location',{get(){throw new Error('cross origin')}});assert.equal(vm.runInNewContext(helper+';workflowQueryValue("surveyClaim")',{URLSearchParams,location:{search:''},window:{parent:blocked}}),null);
 assert.match(js,/const linkedSurveyId = workflowQueryValue\('surveyClaim'\)/);assert.match(js,/const id = workflowQueryValue\('ntripRequest'\)/);
});

test('live RTK Resurveyor membership grants editing and NTRIP access, and removal revokes group-only access',async()=>{
 const h=harness();try{
  h.signInAs('new.member@flyzipline.com');let info=await(await h.list()).json();assert.equal(info.canConfirm,false);h.members(['U0NEWUSER123']);assert.equal(await h.hasDashboardEditAccess('new.member@flyzipline.com'),true);assert.equal(await h.canManageDashboardEditors('new.member@flyzipline.com'),true);info=await(await h.list()).json();assert.equal(info.canConfirm,true);
  h.code();h.healthy();const {parentTs}=await(await h.post(request())).json();assert.equal((await h.confirm(confirmationRequest(parentTs))).status,200);assert.equal(h.db.prepare('SELECT confirmed_by FROM tower_ntrip_approvals').get().confirmed_by,'new.member@flyzipline.com');
  const next=await(await h.post(request())).json();h.members([]);assert.equal(await h.hasDashboardEditAccess('new.member@flyzipline.com'),false);assert.equal((await(await h.list()).json()).canConfirm,false);assert.equal((await h.confirm(confirmationRequest(next.parentTs))).status,403);assert.equal(h.db.prepare('SELECT status FROM tower_ntrip_approvals WHERE parent_ts=?').get(next.parentTs).status,'pending');
  assert.equal(h.db.prepare('SELECT COUNT(*) n FROM dashboard_editor_grants').get().n,0);
 }finally{h.db.close()}
});
test('old named approvers and dashboard editors have no NTRIP bypass after leaving the group',async()=>{
 const h=harness();try{
  h.members([]);h.code();h.healthy();const {parentTs}=await(await h.post(request())).json();
  for(const email of ['hannah.shu@flyzipline.com','pavani.tenneti@flyzipline.com','justin.barlage@flyzipline.com','tom.pooler@flyzipline.com','vicente.ibarra@flyzipline.com','eddy.ceniceros@flyzipline.com']){h.signInAs(email);assert.equal((await(await h.list()).json()).canConfirm,false);assert.equal((await h.confirm(confirmationRequest(parentTs))).status,403);}
  assert.equal(h.db.prepare('SELECT COUNT(*) n FROM slack_lock_code_messages').get().n,0);
 }finally{h.db.close()}
});
test('membership errors, wrong workspace, invalid membership data and failed identity lookup block release without stale fallback',async()=>{
 for(const failure of ['usergroups.users.list','wrong-token-team','bad-group','users.lookupByEmail','wrong-email','wrong-team','deleted','bot']){
  const h=harness();try{
   h.code();h.healthy();const {parentTs}=await(await h.post(request())).json();h.fail(failure);const list=await(await h.list()).json();assert.equal(list.canConfirm,false);assert.ok(list.accessError);assert.equal((await h.confirm(confirmationRequest(parentTs))).status,503);assert.equal(h.db.prepare('SELECT status FROM tower_ntrip_approvals').get().status,'pending');assert.equal(h.db.prepare('SELECT COUNT(*) n FROM slack_lock_code_messages').get().n,0);
  }finally{h.db.close()}
 }
});

test('survey claiming is restricted to current Resurveyors even for editors and stale claim links',async()=>{
 const h=harness();try{
  const row=await surveyFixture(h);h.members([]);const req=new Request('https://site.test/api/survey-claims?id='+encodeURIComponent(row.id));let info=await(await h.readClaim(req)).json();assert.equal(info.canClaim,false);assert.equal(info.isResurveyor,false);assert.equal((await h.claim(surveyRequest(row.id))).status,403);
  h.members(['U0BUG9BS6Q3']);info=await(await h.readClaim(req)).json();assert.equal(info.canClaim,true);h.members([]);assert.equal((await h.claim(surveyRequest(row.id))).status,403);assert.equal(h.db.prepare('SELECT claimed_by FROM tower_survey_followups').get().claimed_by,null);
  const count=h.calls.length;await assert.rejects(h.claimSurvey(row.id,{userId:'id:editor',email:'hannah.shu@flyzipline.com',displayName:'Editor',slackId:'U0BUG9BS6Q3'}));assert.equal(h.calls.length,count);
 }finally{h.db.close()}
});


test('failed confirmed-parent update preserves sent state and retries without another code or expiry reset',async()=>{
 const h=harness();try{
  h.code();h.healthy();const {parentTs}=await(await h.post(request())).json();h.fail('chat.update');
  let response=await h.confirm(confirmationRequest(parentTs));assert.equal(response.status,200);let result=await response.json();assert.equal(result.codeSent,true);assert.match(result.warning,/buttons could not be removed/);
  assert.equal(h.db.prepare('SELECT status FROM tower_ntrip_approvals').get().status,'sent');
  const expiry=h.db.prepare('SELECT expires_at FROM slack_lock_code_messages').get().expires_at;
  h.fail('');h.advance(25*60*60_000);response=await h.confirm(confirmationRequest(parentTs));result=await response.json();assert.equal(result.alreadySent,true);assert.equal(result.warning,undefined);
  assert.equal(h.calls.filter(c=>c.method==='chat.postMessage'&&c.payload.thread_ts===parentTs).length,1);
  assert.equal(h.db.prepare('SELECT expires_at FROM slack_lock_code_messages').get().expires_at,expiry);
  assert.equal(h.calls.at(-1).method,'chat.update');assert.equal(h.calls.at(-1).payload.ts,parentTs);assert.equal(h.calls.at(-1).payload.blocks.some(b=>b.type==='actions'),false);
 }finally{h.db.close()}
});

test('withheld or uncertain code delivery never removes pending Slack request actions',async()=>{
 for(const failure of ['missing-code','stale-cleanup','chat.postMessage']){
  const h=harness();try{
   if(failure!=='missing-code')h.code();if(failure!=='stale-cleanup')h.healthy();
   const {parentTs}=await(await h.post(request())).json();if(failure==='chat.postMessage')h.fail(failure);
   const result=await(await h.confirm(confirmationRequest(parentTs))).json();assert.equal(result.codeSent,false);assert.equal(h.calls.filter(c=>c.method==='chat.update').length,0);
   assert.notEqual(h.db.prepare('SELECT status FROM tower_ntrip_approvals').get().status,'sent');
  }finally{h.db.close()}
 }
});


test('multiple pre-survey lowering timestamps preserve the original request/code thread',async()=>{
 const h=harness();try{
  h.code();h.healthy();const {parentTs}=await(await h.postThenConfirm(request())).json();const before=h.calls.length;
  const row=lowered=>({tower:body.towerId,site:'US/DFW/Anna/Walmart-6963',lowered,at:h.now()});
  for(const value of [true,false,true,false]){h.advance(1000);await h.checkTowerAlerts([row(value)]);}assert.equal(h.calls.length,before);
  h.advance(31*60_000);const raised=row(false);await h.checkTowerAlerts([raised]);await h.checkTowerAlerts([raised]);assert.equal(h.calls.length,before+1);assert.equal(h.calls.at(-1).payload.thread_ts,parentTs);assert.equal(h.db.prepare('SELECT parent_ts FROM tower_survey_followups').get().parent_ts,parentTs);
 }finally{h.db.close()}
});

test('legacy standalone resurvey followup returns to its preceding request without reposting the reminder',async()=>{
 const h=harness();try{
  const {parentTs}=await(await h.postThenConfirm(request())).json();h.advance(1000);const at=h.now(),legacy='1700000010.000001';
  h.db.prepare('UPDATE tower_lowering_threads SET lowered_at=? WHERE parent_ts=?').run(at-1,parentTs);
  h.db.prepare('INSERT INTO tower_lowering_threads (parent_ts,tower_id,channel_id,created_at,lowered_at) VALUES (?,?,?,?,?)').run(legacy,body.towerId,'C0C4DH5MTHB',at+100,at);
  const cycle=body.towerId+':'+(at+1000);h.db.prepare('INSERT INTO tower_survey_followups (id,tower_id,site_name,parent_ts,reminder_ts,reminded_at,due_at,channel_id) VALUES (?,?,?,?,?,?,?,?)').run(cycle,body.towerId,body.siteName,legacy,legacy,at+2000,at+3000,'C0C4DH5MTHB');
  const read=await(await h.readClaim(new Request('https://site.test/api/survey-claims?id='+encodeURIComponent(cycle)))).json();assert.ok(read.slackUrl.endsWith('/p'+parentTs.replace('.','')));
  await h.claim(surveyRequest(cycle));assert.equal(h.calls.at(-2).payload.thread_ts,parentTs);
  const before=h.calls.length;h.advance(24*60*60_000);assert.equal(await h.sendDueSurveyFollowups(),1);assert.equal(h.calls.length,before+1);assert.equal(h.calls.at(-1).payload.thread_ts,parentTs);assert.equal(h.db.prepare('SELECT parent_ts FROM tower_survey_followups').get().parent_ts,parentTs);
 }finally{h.db.close()}
});


test('NTRIP parent attributes the verified confirmer while code reply stays minimal, and retry never changes the actor',async()=>{
 const h=harness();try{
  h.code();h.healthy();const {parentTs}=await(await h.post(request())).json();h.signInAs('gio.baena@flyzipline.com');await h.confirm(confirmationRequest(parentTs));
  const code=h.calls.find(c=>c.method==='chat.postMessage'&&c.payload.thread_ts===parentTs);assert.equal(code.payload.blocks.find(b=>b.text.type==='plain_text').text.type,'plain_text');assert.equal(code.payload.blocks.length,4);assert.doesNotMatch(code.payload.text,/confirmed NTRIP/);assert.equal(code.payload.mrkdwn,false);
  assert.match(h.calls.at(-1).payload.text,/confirmed by <@U0AS8CQSE02>/);assert.match(h.calls.at(-1).payload.text,/<@U0AS8CQSE02>, please change this tower’s RTK Status to “Not active”/);assert.ok(!JSON.stringify(h.calls.at(-1)).includes('fixture-lock'));
  h.signInAs('hannah.shu@flyzipline.com');await h.confirm(confirmationRequest(parentTs));assert.match(h.calls.at(-1).payload.text,/confirmed by <@U0AS8CQSE02>/);assert.equal(h.calls.filter(c=>c.method==='chat.postMessage'&&c.payload.thread_ts===parentTs).length,1);
 }finally{h.db.close()}
});

test('workflow projection is read-only, viewer-visible, excludes secrets and follows observed stages',async()=>{
 const h=harness();try{
  h.code();h.healthy();const {parentTs}=await(await h.post(request())).json();let statuses=await h.towerWorkflowStatus();assert.equal(statuses[body.towerId].label,'Awaiting NTRIP confirmation');
  const calls=h.calls.length;h.signInAs('viewer@flyzipline.com');let list=await(await h.list()).json();assert.equal(list.workflows[body.towerId].label,'Awaiting NTRIP confirmation');assert.equal(list.requests.length,0);assert.equal(h.calls.length,calls);assert.ok(!JSON.stringify(list).includes('fixture-lock'));
  h.signInAs('hannah.shu@flyzipline.com');await h.confirm(confirmationRequest(parentTs));statuses=await h.towerWorkflowStatus();assert.equal(statuses[body.towerId].label,'NTRIP confirmed · code released');assert.match(statuses[body.towerId].detail,/hannah shu/);
  h.advance(1000);await h.checkTowerAlerts([{tower:body.towerId,site:'US/DFW/Anna/Walmart-6963',lowered:true,at:h.now()}]);assert.match((await h.towerWorkflowStatus())[body.towerId].label,/observed lowered/);
  h.advance(1000);await h.checkTowerAlerts([{tower:body.towerId,site:'US/DFW/Anna/Walmart-6963',lowered:false,at:h.now()}]);assert.equal((await h.towerWorkflowStatus())[body.towerId].label,'Raised · awaiting resurvey reminder');
  h.advance(31*60_000);await h.checkTowerAlerts([{tower:body.towerId,site:'US/DFW/Anna/Walmart-6963',lowered:false,at:h.now()}]);statuses=await h.towerWorkflowStatus();assert.equal(statuses[body.towerId].label,'Needs resurvey');assert.equal(statuses[body.towerId].parentTs,parentTs);
  await h.claim(surveyRequest(statuses[body.towerId].surveyId));statuses=await h.towerWorkflowStatus();assert.equal(statuses[body.towerId].label,'Survey claimed');assert.equal(statuses[body.towerId].volunteerSlackId,'U0BUG9BS6Q3');assert.ok(!JSON.stringify(statuses).includes('fixture-lock'));
  const before=h.calls.length;await h.towerWorkflowStatus();assert.equal(h.calls.length,before);
 }finally{h.db.close()}
});

test('workflow handles withheld codes, uncertainty, cancellation, new requests and excludes synthetic surveys',async()=>{
 const h=harness();try{
  let {parentTs}=await(await h.post(request())).json();h.healthy();await h.confirm(confirmationRequest(parentTs));assert.equal((await h.towerWorkflowStatus())[body.towerId].label,'NTRIP confirmed · code withheld');
  h.db.prepare("UPDATE tower_ntrip_approvals SET status='uncertain' WHERE parent_ts=?").run(parentTs);assert.match((await h.towerWorkflowStatus())[body.towerId].label,/uncertain/);
  h.advance(1000);({parentTs}=await(await h.post(request())).json());await h.cancel(cancellationRequest(parentTs));assert.equal((await h.towerWorkflowStatus())[body.towerId].label,'Request cancelled');
  await h.createSurveyTest(testSurveyRequest());assert.equal((await h.towerWorkflowStatus())[body.towerId].label,'Request cancelled');
  h.advance(1000);await h.post(request());assert.equal((await h.towerWorkflowStatus())[body.towerId].label,'Awaiting NTRIP confirmation');
 }finally{h.db.close()}
});

test('workflow rendering escapes text, validates links and never invents survey completion',()=>{
 const s=fs.readFileSync(new URL('../public/app.js',import.meta.url),'utf8');const fragment=s.slice(s.indexOf('function workflowStatus('),s.indexOf('\nfunction loweringControls('));
 const ctx=vm.createContext({towerWorkflows:{tower:{label:'<img src=x onerror=alert(1)>',tone:'bad',detail:'<script>bad</script>',parentTs:'javascript:bad',volunteerSlackId:'bad',updatedAt:0}},workflowLoaded:true,canConfirmNtrip:true,escapeHtml:v=>String(v).replaceAll('<','&lt;').replaceAll('>','&gt;'),slackLogo:()=>''});vm.runInContext(fragment,ctx);
 const html=ctx.workflowStatus({towerId:'tower'});assert.ok(!html.includes('<script>'));assert.ok(!html.includes('<img'));assert.ok(!html.includes('javascript:'));assert.match(html,/workflow-waiting/);assert.ok(!html.includes('complete'));
});


test('code reply reminds the NTRIP confirmer to update RTK status and retains the code deletion notice',async()=>{
 const h=harness();try{
  h.code();h.healthy();h.signInAs('new.viewer@flyzipline.com');const {parentTs}=await(await h.post(request())).json();h.signInAs('gio.baena@flyzipline.com');await h.confirm(confirmationRequest(parentTs));
  const reply=h.calls.find(c=>c.method==='chat.postMessage'&&c.payload.thread_ts===parentTs);assert.equal(reply.payload.blocks[0].text.text,'<@U0NEWUSER123>');assert.equal(reply.payload.blocks[0].text.type,'mrkdwn');
  const code=reply.payload.blocks.find(b=>b.text.type==='plain_text');assert.match(code.text.text,/fixture-lock/);assert.equal(code.text.text,'Lock code: fixture-lock');assert.equal(reply.payload.blocks[2].text.type,'mrkdwn');assert.equal(reply.payload.blocks[2].text.text,'<@U0AS8CQSE02>, please update this tower’s RTK Status to “Not active” in the dashboard now that NTRIP is disabled.');assert.equal(reply.payload.blocks[3].text.type,'plain_text');assert.equal(reply.payload.blocks[3].text.text,'This message will be deleted in 3 hours.');assert.doesNotMatch(code.text.text,/normally|hourly cleanup/);assert.equal(reply.payload.mrkdwn,false);
  assert.equal(reply.payload.blocks.length,4);assert.equal(reply.payload.text,'<@U0NEWUSER123>\n\nLock code: fixture-lock\n\n<@U0AS8CQSE02>, please update this tower’s RTK Status to “Not active” in the dashboard now that NTRIP is disabled.\n\nThis message will be deleted in 3 hours.');
  const count=h.calls.filter(c=>c.method==='chat.postMessage').length;await h.confirm(confirmationRequest(parentTs));assert.equal(h.calls.filter(c=>c.method==='chat.postMessage').length,count);
 }finally{h.db.close()}
});

test('unmatched requester uses an escaped name in the code reply rather than a guessed Slack mention',async()=>{
 const h=harness();try{
  h.code();h.healthy();h.signInAs('unknown.viewer@flyzipline.com');const {parentTs}=await(await h.post(request())).json();h.db.prepare('UPDATE tower_ntrip_approvals SET requester=? WHERE parent_ts=?').run('<!channel> Viewer',parentTs);h.signInAs('hannah.shu@flyzipline.com');h.db.prepare('UPDATE tower_ntrip_approvals SET requester_email=NULL WHERE parent_ts=?').run(parentTs);await h.confirm(confirmationRequest(parentTs));
  const reply=h.calls.find(c=>c.method==='chat.postMessage'&&c.payload.thread_ts===parentTs);assert.match(reply.payload.blocks[0].text.text,/&lt;!channel&gt; Viewer/);assert.doesNotMatch(reply.payload.blocks[0].text.text,/<!channel>|<@[UW]/);
 }finally{h.db.close()}
});


const completeRequest=(id,extra={},origin='https://site.test')=>new Request('https://site.test/api/survey-claims',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({id,confirm:true,action:'complete',...extra})});

test('completion countdown starts at the claim, never the earlier reminder or a later retry',async()=>{
 const h=harness();try{
  const row=await surveyFixture(h);h.advance(24*60*60_000);assert.equal(await h.sendDueSurveyFollowups(),0);assert.equal((await h.surveyFollowupStatus()).pending,0);
  await h.claim(surveyRequest(row.id));const claimedAt=h.now(),due=h.db.prepare('SELECT due_at FROM tower_survey_followups').get().due_at;assert.equal(due,claimedAt+24*60*60_000);
  h.advance(20*60*60_000);await h.claim(surveyRequest(row.id));assert.equal(await h.sendDueSurveyFollowups(),0);assert.equal(h.db.prepare('SELECT due_at FROM tower_survey_followups').get().due_at,due);
  h.advance(4*60*60_000-1);assert.equal(await h.sendDueSurveyFollowups(),0);h.advance(1);assert.equal(await h.sendDueSurveyFollowups(),1);
  const follow=h.calls.at(-1);assert.match(follow.payload.text,/24 hours since this RTK survey was claimed/);assert.match(follow.payload.text,/<!subteam\^S0CF5RJNGP5/);assert.doesNotMatch(follow.payload.text,/dallas-mx-leads/);assert.equal(new URL(follow.payload.blocks.find(b=>b.type==='actions').elements[0].url).searchParams.get('surveyComplete'),row.id);
  assert.equal(await h.sendDueSurveyFollowups(),0);
 }finally{h.db.close()}
});

test('legacy pending due time cannot send before 24 hours since the saved claim',async()=>{
 const h=harness();try{
  const row=await surveyFixture(h);h.advance(4*60*60_000);await h.claim(surveyRequest(row.id));h.db.prepare('UPDATE tower_survey_followups SET due_at=reminded_at+86400000').run();
  h.advance(20*60*60_000);assert.equal(await h.sendDueSurveyFollowups(),0);h.advance(4*60*60_000);assert.equal(await h.sendDueSurveyFollowups(),1);
 }finally{h.db.close()}
});

test('survey completion is group-only, explicit and authenticated; GET and forged identities never close',async()=>{
 const h=harness();try{
  const row=await surveyFixture(h),before=h.calls.length;h.signInAs('eddy.ceniceros@flyzipline.com');const read=await(await h.readClaim(new Request('https://site.test/api/survey-claims?id='+encodeURIComponent(row.id)))).json();assert.equal(read.canComplete,false);assert.equal((await h.claim(completeRequest(row.id))).status,403);
  h.signInAs('hannah.shu@flyzipline.com');assert.equal((await h.claim(completeRequest(row.id,{},'https://evil.test'))).status,403);assert.equal((await h.claim(completeRequest(row.id,{slackId:'U0AS8CQSE02'}))).status,400);
  await assert.rejects(h.completeSurvey(row.id,{userId:'fake',email:'hannah.shu@flyzipline.com',displayName:'Fake',slackId:'U0AS8CQSE02'}));
  h.anonymous();assert.equal((await h.claim(completeRequest(row.id))).status,401);assert.equal(h.db.prepare('SELECT completed_by FROM tower_survey_followups').get().completed_by,null);assert.equal(h.calls.length,before);
 }finally{h.db.close()}
});

test('any current resurveyor closes once in the original thread; RTK status stays manual and old buttons stop working',async()=>{
 const h=harness();try{
  const row=await surveyFixture(h);await h.claim(surveyRequest(row.id));h.code();h.db.prepare("UPDATE tower_overrides SET rtk_status='In progress'").run();h.advance(24*60*60_000);await h.sendDueSurveyFollowups();const before=h.calls.length;
  h.signInAs('gio.baena@flyzipline.com');const response=await h.claim(completeRequest(row.id));assert.equal(response.status,200);assert.equal((await response.json()).completed,true);
  const stored=h.db.prepare('SELECT * FROM tower_survey_followups').get();assert.equal(stored.completed_by,'id:gio.baena@flyzipline.com');assert.equal(stored.completed_slack_id,'U0AS8CQSE02');assert.equal(stored.completion_notice_state,'sent');
  const posts=h.calls.slice(before).filter(c=>c.method==='chat.postMessage');assert.equal(posts.length,1);assert.equal(posts[0].payload.thread_ts,row.parent_ts);assert.match(posts[0].payload.text,/\*Survey completed\*/);assert.ok(!posts[0].payload.text.includes("✅"));assert.deepEqual(h.calls.slice(before).find(c=>c.method==='reactions.add').payload,{channel:row.channel_id,timestamp:row.parent_ts,name:'white_check_mark'});assert.match(posts[0].payload.text,/<@U0AS8CQSE02> completed and closed/);assert.match(posts[0].payload.text,/Not active, survey completed/);
  assert.equal(h.calls.slice(before).filter(c=>c.method==='chat.update').length,2);for(const c of h.calls.slice(before).filter(c=>c.method==='chat.update'))assert.equal(c.payload.blocks.some(b=>b.type==='actions'),false);
  assert.equal(h.db.prepare('SELECT rtk_status FROM tower_overrides').get().rtk_status,'In progress');assert.equal((await h.towerWorkflowStatus())[body.towerId].label,'Survey completed / closed');
  const read=await(await h.readClaim(new Request('https://site.test/api/survey-claims?id='+encodeURIComponent(row.id)))).json();assert.equal(read.canComplete,false);assert.equal(read.canClaim,false);assert.equal(read.completedName,'Dashboard Viewer');
  const count=h.calls.filter(c=>c.method==='chat.postMessage').length;await h.claim(completeRequest(row.id));assert.equal(h.calls.filter(c=>c.method==='chat.postMessage').length,count);assert.equal((await h.claim(surveyRequest(row.id))).status,409);assert.equal(await h.sendDueSurveyFollowups(),0);
 }finally{h.db.close()}
});

test('concurrent closers cannot create two completion announcements',async()=>{
 const h=harness();try{
  const row=await surveyFixture(h);const before=h.calls.length;
  const outcomes=await Promise.allSettled([h.completeSurvey(row.id,{userId:'a',email:'hannah.shu@flyzipline.com',displayName:'A',slackId:'U0BUG9BS6Q3'}),h.completeSurvey(row.id,{userId:'b',email:'gio.baena@flyzipline.com',displayName:'B',slackId:'U0AS8CQSE02'})]);
  assert.ok(outcomes.some(o=>o.status==='fulfilled'));assert.equal(h.calls.slice(before).filter(c=>c.method==='chat.postMessage').length,1);
 }finally{h.db.close()}
});

test('uncertain completion delivery stays closed and never blindly reposts; rejected delivery retries only for its closer',async()=>{
 for(const failure of ['chat.postMessage','invalid_auth']){
  const h=harness();try{
   const row=await surveyFixture(h);h.fail(failure);assert.equal((await h.claim(completeRequest(row.id))).status,200);assert.equal(h.db.prepare('SELECT completion_notice_state FROM tower_survey_followups').get().completion_notice_state,failure==='invalid_auth'?'retryable':'uncertain');
   const before=h.calls.length;h.fail('');h.signInAs('gio.baena@flyzipline.com');await h.claim(completeRequest(row.id));assert.equal(h.calls.length,before);
   h.signInAs('hannah.shu@flyzipline.com');await h.claim(completeRequest(row.id));assert.equal(h.calls.filter(c=>c.method==='chat.postMessage'&&/completed and closed/.test(c.payload.text)).length,failure==='invalid_auth'?2:1);
   assert.equal(await h.sendDueSurveyFollowups(),0);
  }finally{h.db.close()}
 }
});

test('closure message-update failure does not repeat its announcement, and starting-survey notice reminds the volunteer to set status',async()=>{
 const h=harness();try{
  const row=await surveyFixture(h);await h.claim(surveyRequest(row.id));assert.match(h.calls.find(c=>c.method==='chat.postMessage'&&/Surveyor =/.test(c.payload.text)).payload.text,/Surveying in progress/);
  h.fail('chat.update');const result=await(await h.claim(completeRequest(row.id))).json();assert.equal(result.completed,true);assert.match(result.warning,/buttons/);assert.equal(h.db.prepare('SELECT completion_notice_state FROM tower_survey_followups').get().completion_notice_state,'sent');
  const before=h.calls.filter(c=>c.method==='chat.postMessage').length;h.fail('');await h.claim(completeRequest(row.id));assert.equal(h.calls.filter(c=>c.method==='chat.postMessage').length,before);
 }finally{h.db.close()}
});

test('completion migration preserves existing queued reminders and adds null closure fields',()=>{
 const db=new DatabaseSync(':memory:');try{
  for(const name of ['0008_tower_survey_followups.sql','0012_slack_followup_channel.sql','0013_brainy_silvermane.sql'])db.exec(fs.readFileSync(new URL('../drizzle/'+name,import.meta.url),'utf8'));
  db.prepare('INSERT INTO tower_survey_followups (id,tower_id,site_name,parent_ts,reminder_ts,reminded_at,due_at,claimed_at) VALUES (?,?,?,?,?,?,?,?)').run('saved','p2-tower-100','Kaufman','1700000000.1','1700000000.2',100,200,150);const before=db.prepare('SELECT * FROM tower_survey_followups').get();db.exec(fs.readFileSync(new URL('../drizzle/0014_survey_completion.sql',import.meta.url),'utf8'));const after=db.prepare('SELECT * FROM tower_survey_followups').get();for(const [k,v]of Object.entries(before))assert.equal(after[k],v);assert.equal(after.completed_at,null);assert.equal(after.completion_notice_state,null);
 }finally{db.close()}
});

 test('completion reaction failures preserve closure and button removal; repair never reposts completion',async()=>{
  for(const failure of ['reactions.add','reaction-scope','already-reacted']){
   const h=harness();try{
    const row=await surveyFixture(h);h.fail(failure);const result=await(await h.claim(completeRequest(row.id))).json();
    assert.equal(result.completed,true);assert.equal(h.db.prepare('SELECT completion_notice_state FROM tower_survey_followups').get().completion_notice_state,'sent');
    assert.ok(h.calls.some(c=>c.method==='chat.update'));
    if(failure==='already-reacted')assert.equal(result.warning,undefined);else assert.match(result.warning,/reaction/);
    if(failure==='reaction-scope')assert.match(result.warning,/reactions:write/);
    const posts=h.calls.filter(c=>c.method==='chat.postMessage').length;h.fail('');await h.claim(completeRequest(row.id));
    assert.equal(h.calls.filter(c=>c.method==='chat.postMessage').length,posts);
    assert.equal(h.calls.filter(c=>c.method==='reactions.add').length,2);
   }finally{h.db.close()}
  }
 });

function monitorPayload(h){return JSON.stringify({query_id:'fixture-cleanup-fallback',result_set:{data:[['p2-tower-264','US/DFW/Anna/Walmart-6963',false,new Date(h.now()).toISOString()]],resultSetMetaData:{numRows:1,rowType:['TOWER_ID','SITE_NAME','IS_LOWERED','OBSERVED_AT'].map(name=>({name}))}}});}
test('cloud observation submission restores cleanup health and deletes only expired queued code replies',async()=>{
 const h=harness();try{
  h.code();h.healthy();const {parentTs}=await(await h.postThenConfirm(request())).json();h.advance(3*60*60_000+1);
  const result=await h.submitTowerObservations(monitorPayload(h));assert.equal(result.lockCodeCleanup.healthy,true);assert.equal(result.lockCodeCleanup.deleted,1);
  const deletions=h.calls.filter(c=>c.method==='chat.delete');assert.equal(deletions.length,1);assert.notEqual(deletions[0].payload.ts,parentTs);assert.equal((await h.lockCodeCleanupStatus()).healthy,true);
  const row=h.db.prepare('SELECT * FROM tower_ntrip_approvals').get();assert.equal(row.status,'sent');
  const again=await h.submitTowerObservations(monitorPayload(h));assert.equal(again.lockCodeCleanup.deleted,0);assert.equal(h.calls.filter(c=>c.method==='chat.delete').length,1);
 }finally{h.db.close()}
});
test('cleanup failure does not lose observations or permit code release; invalid data has no maintenance side effects',async()=>{
 const h=harness();try{
  await assert.rejects(h.submitTowerObservations('{}'));assert.equal(h.calls.length,0);
  h.fail('auth.test');const result=await h.submitTowerObservations(monitorPayload(h));assert.equal(result.lockCodeCleanup.healthy,false);assert.match(result.lockCodeCleanup.error,/Slack/);assert.ok(result.checkedAt);assert.equal((await h.lockCodeCleanupStatus()).healthy,false);
  h.fail('');h.code();const requestResult=await(await h.postThenConfirm(request())).json();assert.equal(requestResult.codeSent,false);
 }finally{h.db.close()}
});
test('withheld confirmations stay visible and retry in their original thread after cleanup recovers',async()=>{
 const h=harness();try{
  h.code();const {parentTs}=await(await h.post(request())).json();let result=await(await h.confirm(confirmationRequest(parentTs))).json();assert.equal(result.codeSent,false);
  const pending=(await(await h.list()).json()).requests.find(r=>r.parentTs===parentTs);assert.equal(typeof pending.confirmedAt,'number');
  await h.submitTowerObservations(monitorPayload(h));result=await(await h.confirm(confirmationRequest(parentTs))).json();assert.equal(result.codeSent,true);
  const replies=h.calls.filter(c=>c.method==='chat.postMessage'&&c.payload.thread_ts===parentTs);assert.equal(replies.length,1);assert.match(replies[0].payload.text,/fixture-lock/);
 }finally{h.db.close()}
});
