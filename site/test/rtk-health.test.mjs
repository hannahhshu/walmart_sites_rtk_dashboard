import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {DatabaseSync} from 'node:sqlite';
const now=Date.parse('2026-11-24T20:00:00Z');
function load(){const source=fs.readFileSync(new URL('../lib/rtk-health.ts',import.meta.url),'utf8');const exports={};const ctx=vm.createContext({exports,require:()=>({env:{},connectorsForRequest:()=>({invoke:async()=>({status:'unavailable'})})})});vm.runInContext(ts.transpile(source,{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}),ctx);return exports;}
const {decodeRtkHealth,getRtkHealth,RTK_HEALTH_SQL}=load();
const station=(extra={})=>({kind:'Zipline 1',id:'28',messages:420,rate:7,carrierRows:60,validBundles:60,observedAt:now-120000,lastSeenAt:now-120000,...extra});
function envelope(stations=[station(),station({kind:'Zipline 2',id:'29'})],count='1'){return {content:[{type:'text',text:JSON.stringify({result_set:{data:[['6963',count,JSON.stringify(stations)]],resultSetMetaData:{numRows:1,rowType:['STORE','MAPPING_COUNT','STATIONS'].map(name=>({name}))}}})}]};}
const state=(s)=>decodeRtkHealth(envelope([s,station({id:'29'})]),now)['6963'].state;
test('rate thresholds count individual messages: 7+, decimals below 7, and explicit zero',()=>{
 assert.equal(state(station()),'Healthy');
 assert.equal(state(station({messages:480,rate:8})),'Healthy');
 assert.equal(state(station({messages:419,rate:419/60})),'Unhealthy');
 assert.equal(state(station({messages:1,rate:1/60})),'Unhealthy');
 assert.equal(state(station({messages:0,rate:0,carrierRows:0,validBundles:0})),'Disconnected');
 assert.match(decodeRtkHealth(envelope(),now)['6963'].detail,/7 messages\/second/);
});
test('no 30-minute expiry, but absent, future and malformed evidence never becomes zero',()=>{
 assert.equal(state(station({observedAt:now-1800001,lastSeenAt:now-1800001})),'Healthy');
 for(const x of [{lastSeenAt:null},{observedAt:null},{observedAt:now+60000},{lastSeenAt:now+60000},{messages:null,rate:null},{messages:420,rate:1},{validBundles:59},{rate:-1},{messages:0,rate:0,carrierRows:0,validBundles:0,lastSeenAt:null}])assert.equal(state(station(x)),'Unavailable');
});
test('both Zipline station mappings are required; legacy Boolean health cannot masquerade as a rate',()=>{
 for(const e of [envelope([station()]),envelope([station(),station()]),envelope(undefined,'2')])assert.equal(decodeRtkHealth(e,now)['6963'].state,'Unavailable');
 assert.throws(()=>decodeRtkHealth(envelope([station(),station({kind:'Legacy',id:'CAS123'})]),now));
 assert.doesNotMatch(RTK_HEALTH_SQL,/BASE_STATION_STATUS_EVENT|POINTONE|tower_overrides|rtk_status/i);
});
test('incomplete or error responses fail closed',async()=>{
 assert.throws(()=>decodeRtkHealth({isError:true,...envelope()},now));
 const e=envelope(),p=JSON.parse(e.content[0].text);p.result_set.resultSetMetaData.numRows=3;e.content[0].text=JSON.stringify(p);assert.throws(()=>decodeRtkHealth(e,now));
 await assert.rejects(getRtkHealth(),/unavailable/);
});
test('actual recursive SQL counts complete frames, treats empty carriers as zero, and rejects malformed non-empty bundles',()=>{
 const db=new DatabaseSync(':memory:');
 db.function('REGEXP_LIKE',(s,p)=>new RegExp('^(?:'+p+')$').test(s)?1:0);
 db.function('MOD',(a,b)=>a%b);
 db.function('TRY_TO_NUMBER',(s,format)=>typeof s==='string'&&/^[0-9a-f]+$/i.test(s)?parseInt(s,16):null);
 db.exec('CREATE TABLE selected(ID TEXT,TOPIC TEXT,PART INTEGER,OFF INTEGER,DATA TEXT)');
 const frame='D30001AA000000',add=db.prepare('INSERT INTO selected VALUES (?,?,?,?,?)');
 const fixtures=[frame,frame.repeat(7),frame.toLowerCase(),'FF0001AA000000','D30002AA000000',frame+'00','D30401AA000000','ZZ',null,'',frame.repeat(129)];
 fixtures.forEach((data,i)=>add.run(String(i),'fixture',0,i,data));
 const fragment=RTK_HEALTH_SQL.slice(RTK_HEALTH_SQL.indexOf('frames(ID'),RTK_HEALTH_SQL.indexOf(', packet_stats AS')).replaceAll('::NUMBER(38,0)','');
 const rows=db.prepare('WITH RECURSIVE '+fragment+' SELECT ID,MESSAGES FROM decoded ORDER BY CAST(ID AS INTEGER)').all();
 assert.deepEqual(rows.map(r=>[r.ID,r.MESSAGES]),[['0',1],['1',7],['2',1],['9',0]]);
 db.close();
});
test('query uses a complete archive minute, Kafka deduplication, and null for stations with no evidence',()=>{
 assert.match(RTK_HEALTH_SQL,/DATEADD\(minute,-2,CURRENT_TIMESTAMP\(\)\)/);
 assert.match(RTK_HEALTH_SQL,/__kafka_offset/);assert.match(RTK_HEALTH_SQL,/p.MESSAGES\/60.0/);
 assert.match(RTK_HEALTH_SQL,/IFF\(l.LAST_SEEN IS NULL,NULL/);
 assert.doesNotMatch(RTK_HEALTH_SQL,/\bINSERT\b|\bUPDATE\b|\bDELETE\b/);
});
test('tower tags select one status and filter independently of the peer',()=>{
 const source=fs.readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const fragment=source.slice(source.indexOf('function healthStateAt('),source.indexOf('async function refreshRtkHealth('));
 const ctx=vm.createContext({rtkHealthByStore:{},rtkHealthLoading:false,rtkHealthSource:'snowflake',Intl,Date,escapeHtml:s=>String(s)});vm.runInContext(fragment,ctx);
 const first={siteName:'/Walmart-6963',towerId:'p2-tower-265',tags:['polaris rtk station','zip rtk station']};
 const second={...first,towerId:'p2-tower-264',tags:['#2 zip rtk station']};
 ctx.rtkHealthByStore['6963']={state:'Unavailable',stations:[{...station(),state:'Healthy'},{...station({kind:'Zipline 2',id:'29',rate:0}),state:'Disconnected'}]};
 assert.equal(ctx.rtkHealthState(first),'Healthy');assert.equal(ctx.rtkHealthState(second),'Disconnected');
 assert.match(ctx.rtkHealthCell(first),/7 msg\/s · Healthy/);assert.doesNotMatch(ctx.rtkHealthCell(first),/Station 2|Off/);
 assert.match(ctx.rtkHealthCell(second),/Station 2 · ID 29/);assert.match(ctx.rtkHealthCell(second),/0 msg\/s · Off/);assert.doesNotMatch(ctx.rtkHealthCell(second),/Station 1|Healthy/);
 assert.equal((ctx.rtkHealthCell(second).match(/health-badge /g)||[]).length,1);
 ctx.rtkHealthByStore['6963'].stations.pop();assert.match(ctx.rtkHealthCell(second),/Station 2/);assert.match(ctx.rtkHealthCell(second),/No data/);assert.doesNotMatch(ctx.rtkHealthCell(second),/7 msg/);
 for(const tags of [[],['polaris rtk station'],['zip rtk station','#2 zip rtk station']])assert.match(ctx.rtkHealthCell({...first,tags}),/Station not mapped/);
 ctx.rtkHealthByStore['6963'].stations[0]={...station({rate:419/60}),state:'Unhealthy'};assert.match(ctx.rtkHealthCell(first),/6.98 msg\/s · Unhealthy/);
 assert.match(ctx.rtkHealthCell(first),/Snowflake archive · delayed/);
 const gate=source.slice(source.indexOf('function canRequestTowerLowering('),source.indexOf('function workflowStatus('));assert.doesNotMatch(gate,/rtkHealth|healthStateAt/);
});

test('Kafka mode uses the live API for rates and never silently falls back after failure',async()=>{
 const source=fs.readFileSync(new URL('../lib/rtk-health.ts',import.meta.url),'utf8');let fail=false;const queries=[],output={};
 const modules={
 'cloudflare:workers':{env:{SECRET_RTK_RATE_API_URL:{get:async()=> 'https://rtk-api.example.com/v1/rtk-rates'},SECRET_RTK_RATE_API_TOKEN:{get:async()=> 'fixture-only'}}},
 './connectors':{connectorsForRequest:()=>({invoke:async(c,a,args)=>{queries.push(args.sql);return {status:'success',result:envelope()};}})},
 './kafka-rtk-health':{fetchKafkaRates:async()=>{if(fail)throw Error('Kafka HTTP 401');return new Map([['28',{rate:6.5,observedAt:now,lastSeenAt:now}],['29',{rate:0,observedAt:now,lastSeenAt:now}]]);}}
 };
 vm.runInNewContext(ts.transpile(source,{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}),{exports:output,require:name=>modules[name]});
 const health=await output.getRtkHealth();assert.equal(health['6963'].source,'kafka');assert.equal(health['6963'].stations[0].state,'Unhealthy');assert.equal(health['6963'].stations[1].state,'Disconnected');assert.doesNotMatch(queries[0],/RTCM3_CARRIER/);
 fail=true;await assert.rejects(output.getRtkHealth(),/401/);assert.equal(queries.length,2);assert.doesNotMatch(queries[1],/RTCM3_CARRIER/);
});


test('Grafana live mode reads only Snowflake identity mapping, preserves thresholds and fails without archive fallback',async()=>{
 const source=fs.readFileSync(new URL('../lib/rtk-health.ts',import.meta.url),'utf8');const queries=[],output={};let fail=false;
 const modules={
 'cloudflare:workers':{env:{SECRET_GRAFANA_API_TOKEN:{get:async()=> 'fixture-only'}}},
 './connectors':{connectorsForRequest:()=>({invoke:async(c,a,args)=>{queries.push(args.sql);return {status:'success',result:envelope()};}})},
 './kafka-rtk-health':{},
 './grafana-rtk-health':{fetchGrafanaRates:async()=>{if(fail)throw Error('Grafana HTTP 401');return new Map([['28',{rate:7,observedAt:now,lastSeenAt:null}],['29',{rate:0,observedAt:now,lastSeenAt:null}]]);}}
 };
 vm.runInNewContext(ts.transpile(source,{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}),{exports:output,require:name=>modules[name]});
 const health=await output.getRtkHealth();assert.equal(health['6963'].source,'grafana');assert.equal(health['6963'].stations[0].state,'Healthy');assert.equal(health['6963'].stations[1].state,'Disconnected');assert.doesNotMatch(queries[0],/RTCM3_CARRIER/);
 fail=true;await assert.rejects(output.getRtkHealth(),/401/);assert.equal(queries.length,2);assert.doesNotMatch(queries[1],/RTCM3_CARRIER/);
});


test('verified registry IDs fill only Anna and Bedford missing second-station metadata',()=>{
 const db=new DatabaseSync(':memory:');try{
  db.exec('CREATE TABLE fixture_metadata(ALIAS TEXT,ZIPLINE_BASE_STATION_ID TEXT,ZIPLINE_BASE_STATION_ID_2 TEXT,_FIVETRAN_DELETED INTEGER,DEPRECATED INTEGER)');
  db.function('REGEXP_SUBSTR',(value,pattern)=>String(value).match(new RegExp(pattern))?.[0]??null);
  for(const row of [['Anna Walmart-6963','28',''],['Bedford Walmart-1178','17',null],['Other Walmart-1234','1',null]])db.prepare('INSERT INTO fixture_metadata VALUES (?,?,?,0,0)').run(...row);
  const metadata=RTK_HEALTH_SQL.slice(0,RTK_HEALTH_SQL.indexOf(', mapping AS (')).replace('BIZ.DBT_STG.STG_LOCATION_SERVICE__METADATA_SITE','fixture_metadata').replaceAll('ILIKE','LIKE');
  const query=metadata+' SELECT STORE,ID1,ID2 FROM metadata ORDER BY STORE';
  const rows=db.prepare(query).all();assert.equal(rows.find(r=>r.STORE==='6963').ID2,'66');assert.equal(rows.find(r=>r.STORE==='1178').ID2,'63');assert.equal(rows.find(r=>r.STORE==='1234').ID2,null);
  db.prepare("UPDATE fixture_metadata SET ZIPLINE_BASE_STATION_ID_2='new-upstream' WHERE ALIAS='Anna Walmart-6963'").run();assert.equal(db.prepare(query).all().find(r=>r.STORE==='6963').ID2,'new-upstream');
 }finally{db.close();}
});
