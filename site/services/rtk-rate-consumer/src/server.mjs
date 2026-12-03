import {Kafka,logLevel} from 'kafkajs';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {Rates} from './rates.mjs';
import {handler} from './http.mjs';

const required=name=>{const value=process.env[name]?.trim();if(!value)throw Error('Missing '+name);return value;};
const brokers=required('KAFKA_BROKERS').split(',').map(s=>s.trim()),groupId=required('KAFKA_GROUP_ID');
const token=required('RTK_API_TOKEN');if(token.length<32)throw Error('RTK_API_TOKEN must be at least 32 characters.');
const ids=required('RTK_STATION_IDS').split(',').map(s=>s.trim());
if(ids.length>1000||new Set(ids).size!==ids.length||ids.some(s=>!/^[-a-zA-Z0-9]{1,80}$/.test(s)))throw Error('Invalid RTK_STATION_IDS.');
// Explicit selection prevents silently assuming the production serialization.
const {decode}=await import(pathToFileURL(resolve(required('RTK_DECODER_MODULE'))));
if(typeof decode!=='function')throw Error('Decoder module must export decode(message).');
const ssl={rejectUnauthorized:true};
if(process.env.KAFKA_CA_FILE)ssl.ca=[readFileSync(process.env.KAFKA_CA_FILE,'utf8')];
if(process.env.KAFKA_CERT_FILE)ssl.cert=readFileSync(process.env.KAFKA_CERT_FILE,'utf8');
if(process.env.KAFKA_KEY_FILE)ssl.key=readFileSync(process.env.KAFKA_KEY_FILE,'utf8');
const mechanism=process.env.KAFKA_SASL_MECHANISM;
if(mechanism && !['plain','scram-sha-256','scram-sha-512'].includes(mechanism))throw Error('This authentication method needs an approved client adapter.');
const sasl=mechanism?{mechanism,username:required('KAFKA_USERNAME'),password:required('KAFKA_PASSWORD')}:undefined;
const kafka=new Kafka({clientId:'walmart-rtk-rate-consumer',brokers,ssl,sasl,logLevel:logLevel.NOTHING});
const topic='comms-rtcm3',admin=kafka.admin(),consumer=kafka.consumer({groupId,allowAutoTopicCreation:false,maxWaitTimeInMs:1000});
const rates=new Rates(ids);let expectedPartitions=0,probeBusy=false,stopping=false,timer,server;
await admin.connect();
const metadata=await admin.fetchTopicMetadata({topics:[topic]});
expectedPartitions=metadata.topics.find(t=>t.name===topic)?.partitions.length||0;
if(!expectedPartitions)throw Error('Topic metadata is unavailable.');
const [highs,committed]=await Promise.all([admin.fetchTopicOffsets(topic),admin.fetchOffsets({groupId,topics:[topic]})]);
const stored=committed.find(t=>t.topic===topic)?.partitions||[];
const processed=new Map(highs.map(p=>{const saved=stored.find(x=>x.partition===p.partition)?.offset;return [p.partition,BigInt(saved && saved!=='-1'?saved:p.high)];}));
consumer.on(consumer.events.GROUP_JOIN,event=>{
  rates.reset();rates.assigned=(event.payload.memberAssignment[topic]||[]).length===expectedPartitions;
});
consumer.on(consumer.events.DISCONNECT,()=>{rates.assigned=false;});
consumer.on(consumer.events.CRASH,()=>{rates.assigned=false;console.error('Kafka consumer failed; restarting process.');process.exitCode=1;void shutdown();});
await consumer.connect();await consumer.subscribe({topic,fromBeginning:false});
await consumer.run({eachBatchAutoResolve:false,eachBatch:async({batch,resolveOffset,heartbeat,isRunning,isStale})=>{
  for(const message of batch.messages){
    if(!isRunning()||isStale())return;
    try{const decoded=await decode(message);rates.ingest(decoded,batch.partition,message.offset);}
    catch{rates.assigned=false;throw Error('Kafka record decode/validation failed. No record contents logged.');}
    const next=BigInt(message.offset)+1n;if(next>(processed.get(batch.partition)??-1n))processed.set(batch.partition,next);resolveOffset(message.offset);await heartbeat();
  }
}});
async function probe(){
  if(probeBusy||stopping)return;probeBusy=true;
  try{const end=await admin.fetchTopicOffsets(topic);if(end.length===expectedPartitions&&end.every(p=>(processed.get(p.partition)??-1n)>=BigInt(p.high)))rates.lastCaughtUpAt=Date.now();}
  catch{rates.lastCaughtUpAt=0;}finally{probeBusy=false;}
}
if(stopping)throw Error('Kafka consumer failed before startup.');
timer=setInterval(()=>void probe(),5000);await probe();
server=createServer(handler(rates,token));server.maxHeadersCount=30;server.requestTimeout=10000;server.headersTimeout=10000;
server.listen(Number(process.env.PORT||8080),'0.0.0.0',()=>console.log('RTK rate API started; awaiting a complete live window.'));
async function shutdown(){if(stopping)return;stopping=true;clearInterval(timer);rates.assigned=false;server?.close();await Promise.allSettled([consumer.disconnect(),admin.disconnect()]);}
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>void shutdown());
