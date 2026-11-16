import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const now=Date.parse('2026-11-16T20:00:00Z');
function load(){const source=fs.readFileSync(new URL('../lib/rtk-health.ts',import.meta.url),'utf8');const exports={};const ctx=vm.createContext({exports,require:()=>({connectorsForRequest:()=>({invoke:async()=>({status:'unavailable'})})})});vm.runInContext(ts.transpile(source,{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}),ctx);return exports;}
const {decodeRtkHealth,getRtkHealth,RTK_HEALTH_SQL}=load();
const station=(extra={})=>({kind:'Zipline 1',id:'28',healthy:true,packets:60,observedAt:now-120000,lastSeenAt:now-120000,identityMatches:true,...extra});
function envelope(stations=[station(),station({kind:'Legacy',id:'CAS123',packets:null})],count='1'){return {content:[{type:'text',text:JSON.stringify({result_set:{data:[['6963',count,JSON.stringify(stations)]],resultSetMetaData:{numRows:1,rowType:['STORE','MAPPING_COUNT','STATIONS'].map(name=>({name}))}}})}]};}
test('both stations must have source-backed health; manual Active status is never used',()=>{const h=decodeRtkHealth(envelope(),now)['6963'];assert.equal(h.state,'Healthy');assert.equal(h.stations.length,2);assert.match(h.detail,/latest available/);assert.doesNotMatch(RTK_HEALTH_SQL,/tower_overrides|rtk_status/i);});
test('latest recorded health does not expire after 30 minutes; missing evidence remains unavailable',()=>{
 assert.equal(decodeRtkHealth(envelope([station({healthy:false,packets:59}),station({id:'29'})]),now)['6963'].state,'Unhealthy');
 assert.equal(decodeRtkHealth(envelope([station({observedAt:now-1800001}),station({id:'29'})]),now)['6963'].state,'Healthy');
 assert.equal(decodeRtkHealth(envelope([station({lastSeenAt:now-1800001}),station({id:'29'})]),now)['6963'].state,'Healthy');
 assert.equal(decodeRtkHealth(envelope([station({lastSeenAt:null}),station({id:'29'})]),now)['6963'].state,'Unavailable');
 assert.equal(decodeRtkHealth(envelope([station({observedAt:now+60000}),station({id:'29'})]),now)['6963'].state,'Unavailable');
});
test('missing or ambiguous station identities cannot appear healthy',()=>{
 for(const e of [envelope([station()]),envelope([station(),station()]),envelope(undefined,'2'),envelope([station({identityMatches:false}),station({id:'29'})]),envelope([station({healthy:true,packets:1}),station({id:'29'})])])assert.equal(decodeRtkHealth(e,now)['6963'].state,'Unavailable');
});
test('incomplete or error responses fail closed without using old values',async()=>{
 assert.throws(()=>decodeRtkHealth({isError:true,...envelope()},now));
 const e=envelope();const p=JSON.parse(e.content[0].text);p.result_set.resultSetMetaData.numRows=3;e.content[0].text=JSON.stringify(p);assert.throws(()=>decodeRtkHealth(e,now));
 await assert.rejects(getRtkHealth(),/unavailable/);
});
test('query uses NOC packet threshold, completed minute backoff, source identity and Kafka deduplication',()=>{
 assert.match(RTK_HEALTH_SQL,/p.PACKETS>=60/);assert.match(RTK_HEALTH_SQL,/DATEADD\(minute,-2,CURRENT_TIMESTAMP\(\)\)/);assert.match(RTK_HEALTH_SQL,/__kafka_offset/);assert.match(RTK_HEALTH_SQL,/ROW_NUMBER\(\) OVER/);assert.match(RTK_HEALTH_SQL,/s.UUID=l.UUID/);assert.doesNotMatch(RTK_HEALTH_SQL,/\bINSERT\b|\bUPDATE\b|\bDELETE\b/);
});
test('browser keeps latest recorded health and escapes source text; lowering eligibility stays independent',()=>{
 const source=fs.readFileSync(new URL('../public/app.js',import.meta.url),'utf8');const fragment=source.slice(source.indexOf('function healthStateAt('),source.indexOf('async function refreshRtkHealth('));
 const ctx=vm.createContext({rtkHealthByStore:{},rtkHealthLoading:false,rtkHealthError:'<script>unsafe</script>',escapeHtml:v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'),Intl,Date});vm.runInContext(fragment,ctx);
 assert.equal(ctx.healthStateAt(station({state:'Healthy'}),now+30*60000),'Healthy');
 const html=ctx.rtkHealthCell({siteName:'US/DFW/Anna/Walmart-6963'});assert.doesNotMatch(html,/<script>/);assert.match(html,/Unavailable/);
 ctx.rtkHealthByStore['6963']={state:'Healthy',stations:[{state:'Healthy',kind:'Zipline 1',id:'hidden-id',detail:'hidden detail'}]};assert.equal(ctx.rtkHealthCell({siteName:'/Walmart-6963'}).replace(/<[^>]*>/g,''),'Healthy');
 ctx.rtkHealthByStore['6963'].stations[0].state='Unhealthy';assert.equal(ctx.rtkHealthCell({siteName:'/Walmart-6963'}).replace(/<[^>]*>/g,''),'Unhealthy');
 const gate=source.slice(source.indexOf('function canRequestTowerLowering('),source.indexOf('function workflowStatus('));assert.doesNotMatch(gate,/rtkHealth|healthStateAt/);
 const route=fs.readFileSync(new URL('../app/api/tower-lowering-requests/route.ts',import.meta.url),'utf8');assert.doesNotMatch(route,/getRtkHealth|healthByStore/);
});
