import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const exports={};
vm.runInNewContext(ts.transpile(fs.readFileSync(new URL('../lib/grafana-rtk-health.ts',import.meta.url),'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}),{exports,Map,Set,Date,AbortSignal});
const {decodeGrafanaRates,productionDatasource,fetchGrafanaRates,RTK_RATE_QUERY,GRAFANA_ORIGIN}=exports;
const now=1796054400000;
const frame=(id,rate,time=now)=>({schema:{fields:[{type:'time'},{type:'number',labels:{base_station_id:id}}]},data:{values:[[time],[rate]]}});
const payload=(...frames)=>({results:{A:{status:200,frames}}});

test('live parser preserves fractional rates and zero; missing, old and invalid series never become zero',()=>{
 const rates=decodeGrafanaRates(payload(frame('1',7),frame('2',6.999),frame('3',0),frame('4',null),frame('5',7,now-120001),frame('6',7,now+5001)),now);
 assert.equal(rates.get('1').rate,7);assert.equal(rates.get('2').rate,6.999);assert.equal(rates.get('3').rate,0);
 for(const id of ['4','5','6','7'])assert.equal(rates.has(id),false);
 assert.equal(decodeGrafanaRates(payload(frame('1',7),frame('1',7),frame('1',7)),now).has('1'),false);
 assert.throws(()=>decodeGrafanaRates({results:{A:{error:'denied',frames:[]}}},now));
 assert.throws(()=>decodeGrafanaRates(payload({schema:{fields:[]},data:{values:[]}}),now));
});

test('datasource selection refuses legacy or ambiguous sources and validates an explicit production UID',()=>{
 const legacy={uid:'old',name:'legacy-007',type:'prometheus'},prod={uid:'production1',name:'primary-production-thanos',type:'prometheus'};
 assert.equal(productionDatasource([legacy,prod]).uid,'production1');
 assert.throws(()=>productionDatasource([legacy]));assert.throws(()=>productionDatasource([legacy,prod],'old'));
 assert.throws(()=>productionDatasource([prod,{...prod,uid:'production2'}]));
 assert.equal(productionDatasource([prod,{...prod,uid:'production2'}],'production2').uid,'production2');
});

test('API calls use only fixed HTTPS Grafana endpoints, bearer headers and the exact instant rate query',async()=>{
 const calls=[];
 const fetcher=async(url,options)=>{calls.push({url,options});return Response.json(calls.length===1?[{uid:'prod',name:'primary-production Prometheus',type:'prometheus'}]:payload(frame('28',7)));};
 assert.equal((await fetchGrafanaRates('fixture-only',undefined,fetcher,now)).get('28').rate,7);
 assert.deepEqual(calls.map(c=>c.url),[GRAFANA_ORIGIN+'/api/datasources',GRAFANA_ORIGIN+'/api/ds/query']);
 for(const c of calls){assert.equal(c.options.redirect,'manual');assert.equal(c.options.headers.Authorization,'Bearer fixture-only');assert.doesNotMatch(c.url,/fixture-only/);}
 const q=JSON.parse(calls[1].options.body).queries[0];assert.equal(q.expr,RTK_RATE_QUERY);assert.equal(q.instant,true);assert.equal(q.range,false);assert.equal(q.datasource.uid,'prod');
 await assert.rejects(fetchGrafanaRates('fixture-only',undefined,async()=>new Response('',{status:401}),now),/401/);
});
