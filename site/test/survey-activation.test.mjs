import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {DatabaseSync} from 'node:sqlite';
const choices=['Survey completed / Not active','Survey not completed / Active','Survey not completed / Not active'];
function harness(){
 const db=new DatabaseSync(':memory:');
 for(const file of fs.readdirSync(new URL('../drizzle/',import.meta.url)).filter(f=>f.endsWith('.sql')).sort())db.exec(fs.readFileSync(new URL('../drizzle/'+file,import.meta.url),'utf8'));
 let editor=true,signedIn=true;
 const storage={prepare(sql){const statement=db.prepare(sql);function bound(args=[]){return {bind(...a){return bound(a);},async run(){return statement.run(...args);},async first(){return statement.get(...args)||null;},async all(){return {results:statement.all(...args)};}};}return bound();}};
 const modules={'cloudflare:workers':{env:{DB:storage}},'@/app/chatgpt-auth':{getChatGPTUser:async()=>signedIn?{email:'fixture@flyzipline.com'}:null},'@/lib/dashboard-editors':{hasDashboardEditAccess:async()=>editor},'@/lib/rtk-computers':{RTK_COMPUTERS:{}},'node:net':{isIP:()=>4}};
 function load(path){const exports={};vm.runInNewContext(ts.transpile(fs.readFileSync(new URL(path,import.meta.url),'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}),{exports,require:name=>modules[name],Response,URL});return exports;}
 const patch=load('../app/api/live-tower-overrides/[towerId]/route.ts').PATCH,get=load('../app/api/live-tower-overrides/route.ts').GET;
 return {db,get,setEditor:v=>editor=v,setSignedIn:v=>signedIn=v,patch:(body,origin='https://fixture.test')=>patch(new Request('https://fixture.test/api/live-tower-overrides/p2-tower-264',{method:'PATCH',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)}),{params:Promise.resolve({towerId:'p2-tower-264'})})};
}
test('all three survey states persist independently and are readable by viewers without lock codes',async()=>{
 const h=harness();try{
  h.db.prepare("INSERT INTO tower_overrides(tower_id,lock_code,rtk_status,ntrip_status,updated_at) VALUES ('p2-tower-264','fixture-secret','Active','Enabled',CURRENT_TIMESTAMP)").run();
  for(const value of choices){assert.equal((await h.patch({surveyActivation:value})).status,200);assert.equal((await(await h.get()).json()).overrides['p2-tower-264'].surveyActivation,value);}
  const row=h.db.prepare("SELECT * FROM tower_overrides WHERE tower_id='p2-tower-264'").get();assert.equal(row.rtk_status,'Active');assert.equal(row.ntrip_status,'Enabled');assert.equal(row.lock_code,'fixture-secret');
  assert.equal((await h.patch({rtkStatus:'Down'})).status,200);assert.equal(h.db.prepare("SELECT survey_activation FROM tower_overrides WHERE tower_id='p2-tower-264'").get().survey_activation,choices[2]);
  h.setEditor(false);const item=(await(await h.get()).json()).overrides['p2-tower-264'];assert.equal(item.surveyActivation,choices[2]);assert.equal(Object.hasOwn(item,'lockCode'),false);
 }finally{h.db.close();}
});
test('unauthorized or invalid changes cannot create a survey status',async()=>{
 const h=harness();try{
  h.setEditor(false);assert.equal((await h.patch({surveyActivation:choices[0]})).status,403);
  h.setEditor(true);h.setSignedIn(false);assert.equal((await h.patch({surveyActivation:choices[0]})).status,401);
  h.setSignedIn(true);assert.equal((await h.patch({surveyActivation:choices[0]},'https://other.test')).status,403);
  assert.equal((await h.patch({surveyActivation:'activate everything'})).status,400);
  assert.equal((await h.patch({surveyActivation:'Survey completed / Active'})).status,400);
  assert.equal(h.db.prepare("SELECT COUNT(*) AS n FROM tower_overrides WHERE tower_id='p2-tower-264'").get().n,0);
 }finally{h.db.close();}
});
test('viewer rendering is read only, editor choices are available, and unknown data is not inferred',()=>{
 const source=fs.readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const fragment=source.slice(source.indexOf('function surveyActivationControl('),source.indexOf('async function saveSurveyActivation('));
 const context=vm.createContext({SURVEY_ACTIVATION_CHOICES:['Not recorded',...choices],canEditDashboard:false,pendingUnits:new Set(),escapeHtml:s=>String(s)});vm.runInContext(fragment,context);
 const site={id:'anna',towerId:'p2-tower-264',units:[{status:'Active'}]};assert.match(context.surveyActivationControl(site,0),/Not recorded/);assert.doesNotMatch(context.surveyActivationControl(site,0),/<button|role="option"/);
 site.surveyActivation='Survey completed / Active';assert.match(context.surveyActivationControl(site,0),/Review required/);
 context.canEditDashboard=true;assert.doesNotMatch(context.surveyActivationControl(site,0),/data-survey-activation="Survey completed \/ Active"/);assert.equal((context.surveyActivationControl(site,0).match(/role="option"/g)||[]).length,4);
});

test('an old refresh cannot overwrite a newly saved survey selection; failures roll back',async()=>{
 const source=fs.readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const save=source.slice(source.indexOf('async function saveSurveyActivation('),source.indexOf('function isEnnisTower('));
 const refresh=source.slice(source.indexOf('async function refreshLiveDockZips('),source.indexOf('function showToast('));
 let release;const delayed=new Promise(r=>release=r);let fail=false;
 const site={id:'anna',towerId:'p2-tower-264',surveyActivation:'Not recorded'};
 const ctx=vm.createContext({sites:[site],canEditDashboard:true,rtkStatusRevision:0,pendingUnits:new Set(),SURVEY_ACTIVATION_CHOICES:['Not recorded',...choices],render(){},showToast(){},request:async(url)=>{if(url==='/api/rtk-dock-zips'){await delayed;return {rows:[]};}if(fail)throw Error('Save failed');return {saved:true};}});
 vm.runInContext(save+';'+refresh,ctx);const old=ctx.refreshLiveDockZips([],{}, {},0);
 await ctx.saveSurveyActivation('anna',choices[1]);release();await old;assert.equal(ctx.sites[0].surveyActivation,choices[1]);assert.equal(ctx.pendingUnits.size,0);
 fail=true;await ctx.saveSurveyActivation('anna',choices[0]);assert.equal(site.surveyActivation,choices[1]);assert.equal(ctx.pendingUnits.size,0);
});


test('new RTK inactive surveyed status persists without changing other fields and remains editor-only',async()=>{
 const h=harness();try{
  assert.equal((await h.patch({rtkStatus:'Not active, survey completed'})).status,200);
  assert.equal((await(await h.get()).json()).overrides['p2-tower-264'].rtkStatus,'Not active, survey completed');
  h.setEditor(false);assert.equal((await h.patch({rtkStatus:'Active'})).status,403);
 }finally{h.db.close();}
});

test('new RTK status stays inactive in summaries and has its own dot color',()=>{
 const source=fs.readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const ctx=vm.createContext({});
 vm.runInContext(source.slice(source.indexOf('function normalizeRtkStatus('),source.indexOf('function formatLocalTimestamp('))+source.slice(source.indexOf('function statusTone('),source.indexOf('function applyColumnState(')),ctx);
 assert.equal(ctx.normalizeRtkStatus('Not active, survey completed'),'Not active, survey completed');
 assert.equal(ctx.isNotActiveStatus('Not active, survey completed'),true);
 assert.equal(ctx.statusTone('Not active, survey completed'),'surveyed-inactive');
});
