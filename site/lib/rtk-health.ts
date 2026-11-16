import { connectorsForRequest } from './connectors';

// NOC reference: cloud d7a2bbf5ae4fa472d65b588387be07f7953afa15,
// services/network_operations_center/bff/services/rtk.go (>=1 packet/s/minute),
// app/src/components/modules/rtk/rtkHealthChart.ts (2-minute backoff).
// Archive availability is separate from station health; never fill missing data green.
export const RTK_HEALTH_SQL = `WITH metadata AS (
 SELECT REGEXP_SUBSTR(ALIAS,'[0-9]{4}$') AS STORE, ALIAS, LOCATION_ID,
 NULLIF(TRIM(ZIPLINE_BASE_STATION_ID),'') AS ID1,
 NULLIF(TRIM(ZIPLINE_BASE_STATION_ID_2),'') AS ID2,
 NULLIF(TRIM(POINTONE_BASE_STATION_CAS),'') AS CAS,
 NULLIF(TRIM(POINTONE_STATION_UUID),'') AS UUID,
 _FIVETRAN_SYNCED AS SYNCED
 FROM BIZ.DBT_STG.STG_LOCATION_SERVICE__METADATA_SITE
 WHERE NOT COALESCE(_FIVETRAN_DELETED,FALSE) AND NOT COALESCE(DEPRECATED,FALSE)
 AND ALIAS ILIKE '%Walmart%' AND REGEXP_SUBSTR(ALIAS,'[0-9]{4}$') IS NOT NULL
), mapping AS (
 SELECT STORE,COUNT(*) AS MAPPING_COUNT FROM metadata GROUP BY STORE
), stations AS (
 SELECT STORE,'Zipline 1' AS KIND,ID1 AS ID,NULL AS UUID,SYNCED FROM metadata WHERE ID1 IS NOT NULL
 UNION ALL SELECT STORE,'Zipline 2',ID2,NULL,SYNCED FROM metadata WHERE ID2 IS NOT NULL
 UNION ALL SELECT STORE,'Legacy',CAS,UUID,SYNCED FROM metadata WHERE CAS IS NOT NULL
), packets AS (
 SELECT "base_station_id" AS ID,"log_ts" AS TS,"__kafka_topic" AS TOPIC,"__kafka_partition" AS PART,"__kafka_offset" AS OFF
 FROM TELEMETRY_SERVICE.ARCHIVE.RTCM3_CARRIER
 WHERE "log_ts">DATEADD(hour,-3,CURRENT_TIMESTAMP())
 AND "log_ts"<=CURRENT_TIMESTAMP()
 QUALIFY ROW_NUMBER() OVER(PARTITION BY "__kafka_topic","__kafka_partition","__kafka_offset" ORDER BY "__exported_at" DESC)=1
), watermark AS (
 SELECT LEAST(DATE_TRUNC(minute,DATEADD(minute,-2,CURRENT_TIMESTAMP())),DATEADD(minute,-1,DATE_TRUNC(minute,MAX(TS)))) AS BUCKET FROM packets
), packet_stats AS (
 SELECT p.ID,MAX(p.TS) AS LAST_SEEN,COUNT_IF(p.TS>=w.BUCKET AND p.TS<DATEADD(minute,1,w.BUCKET)) AS PACKETS
 FROM packets p CROSS JOIN watermark w WHERE p.ID IN (SELECT ID FROM stations WHERE KIND<>'Legacy') GROUP BY p.ID
), legacy AS (
 SELECT "base_station_cas" AS CAS,"station_uuid" AS UUID,"is_healthy" AS HEALTHY,
 LEAST("log_ts","last_update_time") AS TS
 FROM TELEMETRY_SERVICE.ARCHIVE.BASE_STATION_STATUS_EVENT
 WHERE "log_ts">DATEADD(hour,-3,CURRENT_TIMESTAMP()) AND "log_ts"<=CURRENT_TIMESTAMP()
 AND "base_station_cas" IN (SELECT ID FROM stations WHERE KIND='Legacy')
 QUALIFY ROW_NUMBER() OVER(PARTITION BY "base_station_cas" ORDER BY "log_ts" DESC,"last_update_time" DESC)=1
)
SELECT m.STORE,m.MAPPING_COUNT,
 ARRAY_AGG(OBJECT_CONSTRUCT_KEEP_NULL('kind',s.KIND,'id',s.ID,
 'observedAt',DATE_PART(epoch_millisecond,IFF(s.KIND='Legacy',l.TS,DATEADD(minute,1,w.BUCKET))),
 'lastSeenAt',DATE_PART(epoch_millisecond,IFF(s.KIND='Legacy',l.TS,p.LAST_SEEN)),
 'healthy',IFF(s.KIND='Legacy',l.HEALTHY,p.PACKETS>=60),
 'packets',IFF(s.KIND='Legacy',NULL,p.PACKETS),
 'identityMatches',IFF(s.KIND='Legacy',s.UUID IS NOT NULL AND s.UUID=l.UUID,TRUE),
 'mappingSyncedAt',DATE_PART(epoch_millisecond,s.SYNCED))) AS STATIONS
FROM mapping m LEFT JOIN stations s ON s.STORE=m.STORE
CROSS JOIN watermark w LEFT JOIN packet_stats p ON p.ID=s.ID AND s.KIND<>'Legacy'
LEFT JOIN legacy l ON l.CAS=s.ID AND s.KIND='Legacy'
GROUP BY m.STORE,m.MAPPING_COUNT ORDER BY m.STORE LIMIT 1000`;

export type HealthState = 'Healthy'|'Unhealthy'|'Stale'|'Unavailable';
export type StationHealth = {kind:string;id:string;state:HealthState;observedAt:number|null;lastSeenAt:number|null;packets:number|null;detail:string};
export type SiteHealth = {state:HealthState;stations:StationHealth[];detail:string;checkedAt:number};
export const MAX_HEALTH_AGE_MS=30*60_000;
const finiteTime=(v:unknown):v is number=>typeof v==='number' && Number.isFinite(v) && v>0;
export function decodeRtkHealth(envelope:unknown,now=Date.now()):Record<string,SiteHealth> {
 const e=envelope as {isError?:boolean;content?:{type?:string;text?:string}[]};
 const blocks=e?.content?.filter(b=>b.type==='text');
 if(e?.isError || blocks?.length!==1 || typeof blocks[0].text!=='string')throw new Error('Invalid RTK health response.');
 const p=JSON.parse(blocks[0].text),r=p?.result_set,cols=r?.resultSetMetaData?.rowType?.map((c:{name:string})=>c.name);
 if(JSON.stringify(cols)!==JSON.stringify(['STORE','MAPPING_COUNT','STATIONS']) || !Array.isArray(r.data) || r.data.length>999 || r.resultSetMetaData.numRows!==r.data.length)throw new Error('Incomplete RTK health response.');
 const output:Record<string,SiteHealth>={};
 for(const row of r.data) {
  if(!Array.isArray(row)||row.length!==3||!/^\d{4}$/.test(row[0])||output[row[0]])throw new Error('Invalid RTK health mapping.');
  const raw=JSON.parse(row[2]);if(!Array.isArray(raw))throw new Error('Invalid RTK stations.');
  const stations:StationHealth[]=raw.filter(x=>x?.id!=null).map(x=>{
   if(!['Zipline 1','Zipline 2','Legacy'].includes(x.kind)||typeof x.id!=='string'||! /^[A-Za-z0-9-]{1,80}$/.test(x.id))throw new Error('Invalid RTK identity.');
   const observedAt=finiteTime(x.observedAt)?x.observedAt:null,lastSeenAt=finiteTime(x.lastSeenAt)?x.lastSeenAt:null;
   let state:HealthState='Unavailable',detail='No usable station telemetry.';
   if(x.identityMatches!==true){detail='Station identity is missing or does not match the configured UUID.';}
   else if(observedAt===null||observedAt>now+5000||lastSeenAt===null||lastSeenAt>now+5000){detail='No complete observation is available.';}
   else if(now-observedAt>MAX_HEALTH_AGE_MS||now-lastSeenAt>MAX_HEALTH_AGE_MS){state='Stale';detail='Latest available evidence is older than 30 minutes.';}
   else if(typeof x.healthy==='boolean' && (x.kind==='Legacy'||(Number.isSafeInteger(x.packets)&&x.packets>=0&&x.healthy===(x.packets>=60)))){state=x.healthy?'Healthy':'Unhealthy';detail=x.kind==='Legacy'?'Reported station health.':'Latest complete minute: '+x.packets+' correction messages (60 required).';}
   return {kind:x.kind,id:x.id,state,observedAt,lastSeenAt,packets:typeof x.packets==='number'?x.packets:null,detail};
  });
  const unique=new Set(stations.map(s=>s.id));
  const valid=String(row[1])==='1'&&stations.length>=2&&unique.size===stations.length;
  const state:HealthState=!valid?'Unavailable':stations.some(s=>s.state==='Unavailable')?'Unavailable':stations.some(s=>s.state==='Stale')?'Stale':stations.some(s=>s.state==='Unhealthy')?'Unhealthy':'Healthy';
  output[row[0]]={state,stations,checkedAt:now,detail:!valid?'Both RTK stations could not be identified uniquely.':state==='Healthy'?'Both stations have healthy observations within 30 minutes. This does not certify continuous health for the full 30 minutes.':'At least one station is '+state.toLowerCase()+'.'};
 }
 return output;
}

export async function getRtkHealth() {
 const result=await connectorsForRequest().invoke('asdk_app_6a95f3aa16f881918644b64c4473e83d','sql_exec_tool',{sql:RTK_HEALTH_SQL});
 if(result.status!=='success')throw new Error('RTK health source is unavailable.');
 return decodeRtkHealth(result.result);
}
