import assert from 'node:assert/strict';
import test from 'node:test';
import {Rates,countRtcmFrames} from '../src/rates.mjs';
import {decode} from '../src/json-adapter.mjs';
import {handler} from '../src/http.mjs';
function frame(){
 const packet=Buffer.from([0xd3,0,2,0x3e,0xd0]);let checksum=0;
 for(const byte of packet)for(let bit=7;bit>=0;bit--){const top=(checksum>>23)&1;checksum=((checksum<<1)&0xffffff)|((byte>>bit)&1);if(top)checksum^=0x864cfb;}
 for(let bit=0;bit<24;bit++){const top=(checksum>>23)&1;checksum=(checksum<<1)&0xffffff;if(top)checksum^=0x864cfb;}
 const crc=Buffer.alloc(3);crc.writeUIntBE(checksum,0,3);return Buffer.concat([packet,crc]);
}
const bundle=()=>Buffer.concat(Array.from({length:7},frame));
test('count RTCM frames in bundled Kafka records and reject bad/incomplete frames',()=>{
 assert.equal(countRtcmFrames(frame()),1);assert.equal(countRtcmFrames(bundle()),7);
 const invalid=frame();invalid[4]^=1;assert.throws(()=>countRtcmFrames(invalid),/CRC/);
 assert.throws(()=>countRtcmFrames(frame().subarray(0,-1)),/Incomplete/);
 assert.throws(()=>countRtcmFrames(Buffer.from('not RTCM')),/framing/);
});
test('complete sixty-second rate, duplicate offsets and unknown stations',()=>{
 let now=1800000000000;const began=now,r=new Rates(['28','29'],()=>now);
 r.assigned=true;
 for(let i=0;i<60;i++){now=began+i*1000;r.ingest({stationId:'28',observedAtMs:now,bytes:bundle()},0,String(i));}
 r.ingest({stationId:'28',observedAtMs:now,bytes:bundle()},0,'59');
 now=began+65000;r.lastCaughtUpAt=now;
 const snapshot=r.snapshot();assert.equal(snapshot.ready,true);assert.equal(snapshot.stations[0].messages,420);assert.equal(snapshot.stations[0].rate,7);assert.equal(snapshot.stations[1].rate,null);
 now+=65000;r.lastCaughtUpAt=now;assert.equal(r.snapshot().stations[0].rate,0);
});
test('startup, lost freshness, split assignment and rebalance never return trustworthy zero',()=>{
 let now=1800000000000;const r=new Rates(['28'],()=>now);
 r.ingest({stationId:'28',observedAtMs:now,bytes:frame()},0,'0');r.assigned=true;r.lastCaughtUpAt=now;
 assert.equal(r.snapshot().stations[0].rate,null);now+=65000;r.lastCaughtUpAt=now;assert.notEqual(r.snapshot().stations[0].rate,null);
 now+=15001;assert.equal(r.snapshot().stations[0].rate,null);r.lastCaughtUpAt=now;r.assigned=false;assert.equal(r.snapshot().stations[0].rate,null);
 r.reset();assert.equal(r.snapshot().stations[0].rate,null);
});
test('example adapter is explicit, validates hex and produces the decoder contract',()=>{
 const bytes=frame();const decoded=decode({value:Buffer.from(JSON.stringify({base_station_id:28,log_ts:'2026-11-25T12:00:00Z',rtcm3_packet:{data:bytes.toString('hex')}}))});
 assert.equal(decoded.stationId,'28');assert.equal(decoded.observedAtMs,Date.parse('2026-11-25T12:00:00Z'));assert.deepEqual(decoded.bytes,bytes);
 assert.throws(()=>decode({value:Buffer.from('{"rtcm3_packet":{"data":"xyz"}}')}));
});
test('API protects telemetry and readiness; process liveness carries no station data',()=>{
 const token='fixture'.repeat(8),rates=new Rates(['28']);
 function call(url,authorization,method='GET'){let status=200,body='';const res={setHeader(){},writeHead(s){status=s;},end(s){body=s;}};handler(rates,token)({method,url,headers:{authorization}},res);return {status,data:JSON.parse(body)};}
 assert.equal(call('/v1/rtk-rates').status,401);assert.equal(call('/readyz').status,401);
 assert.deepEqual(call('/healthz').data,{alive:true});assert.equal(call('/readyz','Bearer '+token).status,503);
 assert.equal(call('/v1/rtk-rates','Bearer '+token).data.stations[0].rate,null);
 assert.equal(call('/anything','Bearer '+token).status,404);
});
