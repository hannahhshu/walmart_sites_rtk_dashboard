// Server-only, fixed Zipline workspace and read-only production metric query.
export const GRAFANA_ORIGIN = 'https://g-b49fe522df.grafana-workspace.us-west-2.amazonaws.com';
export const RTK_RATE_QUERY = 'sum by(base_station_id) (rate(rtcm_messages_total{namespace="ntrip-caster-service"}[1m]))';
export type GrafanaRate = {rate:number; observedAt:number; lastSeenAt:null};
type Datasource = {uid:string;name:string;type:string};

export function productionDatasource(raw:unknown, requestedUid?:string):Datasource {
 if(!Array.isArray(raw)||raw.length>1000)throw Error('Invalid Grafana datasource response.');
 const candidates=raw.filter((d):d is Datasource=>d?.type==='prometheus'&&typeof d.uid==='string'&&/^[-\w]{1,100}$/.test(d.uid)&&typeof d.name==='string'&&/^primary-production(?:\b|[-_])/i.test(d.name));
 const exact=candidates.filter(d=>d.name==='primary-production Prometheus');
 const selected=requestedUid?candidates.filter(d=>d.uid===requestedUid):exact.length?exact:candidates;
 if(selected.length!==1)throw Error('A unique production Grafana Prometheus datasource must be configured.');
 return selected[0];
}

export function decodeGrafanaRates(raw:unknown,now=Date.now()):Map<string,GrafanaRate> {
 const result=(raw as {results?:{A?:{error?:unknown;status?:number;frames?:unknown[]}}})?.results?.A;
 if(!result||result.error||(result.status!==undefined&&result.status!==200)||!Array.isArray(result.frames)||result.frames.length>1000)throw Error('Invalid Grafana query response.');
 const output=new Map<string,GrafanaRate>(),seen=new Set<string>();
 for(const rawFrame of result.frames){
  const frame=rawFrame as {schema?:{fields?:{type?:string;labels?:Record<string,string>}[]};data?:{values?:unknown[][]}};
  const fields=frame.schema?.fields,values=frame.data?.values;
  if(!Array.isArray(fields)||!Array.isArray(values)||fields.length!==values.length)throw Error('Incomplete Grafana data frame.');
  const time=fields.map((f,i)=>f.type==='time'?i:-1).filter(i=>i>=0);
  if(time.length!==1)throw Error('Grafana measurement timestamp is missing or ambiguous.');
  for(let i=0;i<fields.length;i++){
   if(fields[i].type!=='number')continue;
   const id=fields[i].labels?.base_station_id;
   if(!id||!/^[-A-Za-z0-9]{1,80}$/.test(id))throw Error('Grafana station identity is invalid.');
   if(seen.has(id)){output.delete(id);continue;}seen.add(id);
   const timestamps=values[time[0]],samples=values[i];
   if(!Array.isArray(timestamps)||!Array.isArray(samples)||timestamps.length!==1||samples.length!==1)throw Error('Expected one Grafana instant sample per station.');
   const observedAt=timestamps[0],rate=samples[0];
   if(typeof observedAt!=='number'||!Number.isFinite(observedAt)||observedAt<=0||observedAt>now+5000||now-observedAt>120000)continue;
   if(typeof rate!=='number'||!Number.isFinite(rate)||rate<0)continue;
   output.set(id,{rate,observedAt,lastSeenAt:null});
  }
 }
 return output;
}

export async function fetchGrafanaRates(token:string,requestedUid?:string,fetcher:typeof fetch=fetch,now=Date.now()){
 if(!token.trim()||/[\r\n]/.test(token)||requestedUid&&!/^[-\w]{1,100}$/.test(requestedUid))throw Error('Grafana connection configuration is invalid.');
 const headers={Authorization:'Bearer '+token,Accept:'application/json','Content-Type':'application/json','X-Grafana-Org-Id':'1'};
 const sources=await fetcher(GRAFANA_ORIGIN+'/api/datasources',{headers,redirect:'manual',signal:AbortSignal.timeout(10000)});
 if(!sources.ok)throw Error('Grafana datasource lookup HTTP '+sources.status+'.');
 const datasource=productionDatasource(await sources.json(),requestedUid);
 const response=await fetcher(GRAFANA_ORIGIN+'/api/ds/query',{method:'POST',headers,redirect:'manual',signal:AbortSignal.timeout(15000),body:JSON.stringify({from:String(now-60000),to:String(now),queries:[{refId:'A',datasource:{type:'prometheus',uid:datasource.uid},expr:RTK_RATE_QUERY,instant:true,range:false,format:'time_series',intervalMs:15000,maxDataPoints:1}]})});
 if(!response.ok)throw Error('Grafana query HTTP '+response.status+'.');
 return decodeGrafanaRates(await response.json(),now);
}
