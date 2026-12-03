export type KafkaRate={rate:number;observedAt:number;lastSeenAt:number|null};
export function decodeKafkaRates(payload:unknown,now=Date.now()):Map<string,KafkaRate>{
 const p=payload as {schemaVersion?:number;source?:string;topic?:string;ready?:boolean;generatedAt?:number;windowSeconds?:number;windowEnd?:number;stations?:unknown[]};
 if(p?.schemaVersion!==1||p.source!=='kafka'||p.topic!=='comms-rtcm3'||typeof p.ready!=='boolean'||p.windowSeconds!==60||typeof p.generatedAt!=='number'||!Number.isFinite(p.generatedAt)||p.generatedAt>now+5000||now-p.generatedAt>15000||typeof p.windowEnd!=='number'||!Number.isFinite(p.windowEnd)||p.windowEnd>now+5000||now-p.windowEnd>20000||!Array.isArray(p.stations)||p.stations.length>1000)throw Error('Kafka rate response is invalid or expired.');
 const rates=new Map<string,KafkaRate>(),ids=new Set<string>();
 for(const raw of p.stations){
  const s=raw as {id?:string;rate?:number|null;messages?:number|null;observedAt?:number|null;lastSeenAt?:number|null};
  if(typeof s.id!=='string'||!/^[-a-zA-Z0-9]{1,80}$/.test(s.id)||ids.has(s.id))throw Error('Kafka station identity is invalid or ambiguous.');ids.add(s.id);
  if(s.rate==null&&s.messages==null&&s.observedAt==null)continue;
  if(!p.ready)throw Error('Kafka consumer returned rates before readiness.');
  if(typeof s.rate!=='number'||!Number.isFinite(s.rate)||s.rate<0||typeof s.messages!=='number'||!Number.isSafeInteger(s.messages)||s.messages<0||Math.abs(s.rate-s.messages/60)>0.000001||s.observedAt!==p.windowEnd||typeof s.lastSeenAt!=='number'||!Number.isFinite(s.lastSeenAt)||s.lastSeenAt<=0||s.lastSeenAt>now+5000)throw Error('Kafka rate measurement is invalid.');
  rates.set(s.id,{rate:s.rate,observedAt:s.observedAt,lastSeenAt:s.lastSeenAt});
 }
 return rates;
}
export async function fetchKafkaRates(endpoint:string,token:string,fetcher:typeof fetch=fetch){
 const url=new URL(endpoint);
 if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||url.pathname!=='/v1/rtk-rates'||!token.trim())throw Error('Kafka rate API configuration is invalid.');
 const response=await fetcher(url.toString(),{method:'GET',redirect:'manual',headers:{Authorization:'Bearer '+token,Accept:'application/json'},signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw Error('Kafka rate API HTTP '+response.status+'.');
 return decodeKafkaRates(await response.json());
}
