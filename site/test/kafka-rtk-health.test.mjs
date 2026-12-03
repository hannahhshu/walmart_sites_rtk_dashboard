import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const exports={};vm.runInNewContext(ts.transpile(fs.readFileSync(new URL('../lib/kafka-rtk-health.ts',import.meta.url),'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}),{exports,Map,Set,Date,URL,AbortSignal,fetch});
const {decodeKafkaRates,fetchKafkaRates}=exports,now=Date.now(),end=Math.floor(now/1000)*1000-5000;
const station=(id,rate)=>({id,rate,messages:rate===null?null:rate*60,observedAt:rate===null?null:end,lastSeenAt:now-10000});
const payload=()=>({schemaVersion:1,source:'kafka',topic:'comms-rtcm3',generatedAt:now,ready:true,windowSeconds:60,windowEnd:end,stations:[station('1',7),station('2',0),station('3',null)]});
test('live response distinguishes actual zero from missing data and preserves fractional rates',()=>{
 const p=payload();p.stations.push(station('4',6.5));const rates=decodeKafkaRates(p,now);assert.equal(rates.get('1').rate,7);assert.equal(rates.get('2').rate,0);assert.equal(rates.has('3'),false);assert.equal(rates.get('4').rate,6.5);
});
test('stale, future, ambiguous, inconsistent and unready measurements fail closed',()=>{
 for(const change of [p=>p.generatedAt=now-15001,p=>p.generatedAt=now+60000,p=>p.windowEnd=now-60000,p=>p.ready=false,p=>p.stations.push(station('1',7)),p=>p.stations[0].messages=1,p=>p.stations[0].rate=NaN]){const p=payload();change(p);assert.throws(()=>decodeKafkaRates(p,now));}
 const p=payload();p.ready=false;p.stations=p.stations.map(s=>({...s,rate:null,messages:null,observedAt:null}));assert.equal(decodeKafkaRates(p,now).size,0);
});
test('API access uses only HTTPS with server-side bearer auth and refuses redirects',async()=>{
 let seen;await fetchKafkaRates('https://rtk-api.example.com/v1/rtk-rates','fixture-only',async(url,options)=>{seen={url,options};return {ok:true,json:async()=>payload()};});assert.equal(seen.options.headers.Authorization,'Bearer fixture-only');assert.equal(seen.options.redirect,'manual');
 for(const url of ['http://rtk-api.example.com/v1/rtk-rates','https://token@rtk-api.example.com/v1/rtk-rates','https://rtk-api.example.com/v1/rtk-rates?token=bad'])await assert.rejects(fetchKafkaRates(url,'fixture-only'),/configuration/);
 await assert.rejects(fetchKafkaRates('https://rtk-api.example.com/v1/rtk-rates','fixture-only',async()=>({ok:false,status:401})),/401/);
});
