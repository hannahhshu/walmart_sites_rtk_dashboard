import { connectorsForRequest } from './connectors';
import {env} from 'cloudflare:workers';
import {fetchKafkaRates} from './kafka-rtk-health';
import {fetchGrafanaRates} from './grafana-rtk-health';

// Archive count/minute corresponding to Grafana panel 4's RTCM messages/second.
// Carrier rows bundle multiple RTCM3 frames. Not live Prometheus counter extrapolation.
export const RTK_HEALTH_SQL = `WITH RECURSIVE metadata AS (
 SELECT REGEXP_SUBSTR(ALIAS,'[0-9]{4}$') AS STORE,
 NULLIF(TRIM(ZIPLINE_BASE_STATION_ID),'') AS ID1,
 COALESCE(NULLIF(TRIM(ZIPLINE_BASE_STATION_ID_2),''),
 -- Verified in Active RTK Base Stations (Confluence 3936387130, v380).
 -- Only fill missing metadata; never replace an assigned upstream station ID.
 CASE REGEXP_SUBSTR(ALIAS,'[0-9]{4}$') WHEN '6963' THEN '66' WHEN '1178' THEN '63' END) AS ID2
 FROM BIZ.DBT_STG.STG_LOCATION_SERVICE__METADATA_SITE
 WHERE NOT COALESCE(_FIVETRAN_DELETED,FALSE) AND NOT COALESCE(DEPRECATED,FALSE)
 AND ALIAS ILIKE '%Walmart%' AND REGEXP_SUBSTR(ALIAS,'[0-9]{4}$') IS NOT NULL
), mapping AS (
 SELECT STORE,COUNT(*) AS MAPPING_COUNT FROM metadata GROUP BY STORE
), stations AS (
 SELECT STORE,'Zipline 1' AS KIND,ID1 AS ID FROM metadata WHERE ID1 IS NOT NULL
 UNION ALL SELECT STORE,'Zipline 2',ID2 FROM metadata WHERE ID2 IS NOT NULL
), packets AS (
 SELECT "base_station_id" AS ID,"log_ts" AS TS,"rtcm3_packet.data" AS DATA,
 "__kafka_topic" AS TOPIC,"__kafka_partition" AS PART,"__kafka_offset" AS OFF
 FROM TELEMETRY_SERVICE.ARCHIVE.RTCM3_CARRIER
 WHERE "log_ts">DATEADD(hour,-3,CURRENT_TIMESTAMP()) AND "log_ts"<=CURRENT_TIMESTAMP()
 AND "base_station_id" IN (SELECT ID FROM stations)
 QUALIFY ROW_NUMBER() OVER(PARTITION BY "__kafka_topic","__kafka_partition","__kafka_offset" ORDER BY "__exported_at" DESC)=1
), watermark AS (
 SELECT LEAST(DATE_TRUNC(minute,DATEADD(minute,-2,CURRENT_TIMESTAMP())),DATEADD(minute,-1,DATE_TRUNC(minute,MAX(TS)))) AS BUCKET FROM packets
), selected AS (
 SELECT p.* FROM packets p CROSS JOIN watermark w
 WHERE p.TS>=w.BUCKET AND p.TS<DATEADD(minute,1,w.BUCKET)
), frames(ID,TOPIC,PART,OFF,DATA,POS,N) AS (
 SELECT ID,TOPIC,PART,OFF,DATA,1::NUMBER(38,0),0::NUMBER(38,0) FROM selected
 WHERE DATA IS NOT NULL AND MOD(LENGTH(DATA),2)=0 AND (LENGTH(DATA)=0 OR REGEXP_LIKE(DATA,'[0-9A-Fa-f]+'))
 UNION ALL
 SELECT ID,TOPIC,PART,OFF,DATA,
 POS+2*(6+MOD(TRY_TO_NUMBER(SUBSTR(DATA,POS+2,4),'XXXX'),1024)),N+1
 FROM frames WHERE N<128 AND UPPER(SUBSTR(DATA,POS,2))='D3'
 AND TRY_TO_NUMBER(SUBSTR(DATA,POS+2,2),'XX') BETWEEN 0 AND 3
 AND POS+2*(6+MOD(TRY_TO_NUMBER(SUBSTR(DATA,POS+2,4),'XXXX'),1024))-1<=LENGTH(DATA)
), decoded AS (
 SELECT ID,TOPIC,PART,OFF,MAX(N) AS MESSAGES FROM frames
 WHERE POS=LENGTH(DATA)+1 GROUP BY ID,TOPIC,PART,OFF
), packet_stats AS (
 SELECT s.ID,COUNT(*) AS CARRIERS,COUNT(d.MESSAGES) AS VALID_BUNDLES,SUM(d.MESSAGES) AS MESSAGES
 FROM selected s LEFT JOIN decoded d ON d.ID=s.ID AND d.TOPIC=s.TOPIC AND d.PART=s.PART AND d.OFF=s.OFF GROUP BY s.ID
), last_seen AS (
 SELECT ID,MAX(TS) AS LAST_SEEN FROM packets GROUP BY ID
)
SELECT m.STORE,m.MAPPING_COUNT,
 ARRAY_AGG(OBJECT_CONSTRUCT_KEEP_NULL('kind',s.KIND,'id',s.ID,
 'observedAt',DATE_PART(epoch_millisecond,DATEADD(minute,1,w.BUCKET)),
 'lastSeenAt',DATE_PART(epoch_millisecond,l.LAST_SEEN),
 'carrierRows',COALESCE(p.CARRIERS,0),'validBundles',COALESCE(p.VALID_BUNDLES,0),
 'messages',IFF(l.LAST_SEEN IS NULL,NULL,IFF(p.CARRIERS IS NULL,0,p.MESSAGES)),
 'rate',IFF(l.LAST_SEEN IS NULL,NULL,IFF(p.CARRIERS IS NULL,0,p.MESSAGES/60.0)))) AS STATIONS
FROM mapping m LEFT JOIN stations s ON s.STORE=m.STORE
CROSS JOIN watermark w LEFT JOIN packet_stats p ON p.ID=s.ID
LEFT JOIN last_seen l ON l.ID=s.ID
GROUP BY m.STORE,m.MAPPING_COUNT ORDER BY m.STORE LIMIT 1000`;

export type HealthState = 'Healthy'|'Unhealthy'|'Disconnected'|'Unavailable';
export type StationHealth = {kind:string;id:string;state:HealthState;observedAt:number|null;lastSeenAt:number|null;rate:number|null;messages:number|null;detail:string};
export type SiteHealth = {state:HealthState;stations:StationHealth[];detail:string;checkedAt:number;source?:'grafana'|'kafka'|'snowflake';mappingUnique?:boolean};
const finiteTime=(v:unknown):v is number=>typeof v==='number' && Number.isFinite(v) && v>0;
const nonnegativeInteger=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
export function decodeRtkHealth(envelope:unknown,now=Date.now()):Record<string,SiteHealth> {
 const e=envelope as {isError?:boolean;content?:{type?:string;text?:string}[]};
 const blocks=e?.content?.filter(b=>b.type==='text');
 if(e?.isError || blocks?.length!==1 || typeof blocks[0].text!=='string')throw new Error('Invalid RTK health response.');
 const p=JSON.parse(blocks[0].text),r=p?.result_set,cols=r?.resultSetMetaData?.rowType?.map((c:{name:string})=>c.name);
 if(JSON.stringify(cols)!==JSON.stringify(['STORE','MAPPING_COUNT','STATIONS']) || !Array.isArray(r.data) || r.data.length>999 || r.resultSetMetaData.numRows!==r.data.length)throw new Error('Incomplete RTK health response.');
 const output:Record<string,SiteHealth>={};
 for(const row of r.data) {
  if(!Array.isArray(row)||row.length!==3||!/^\d{4}$/.test(row[0])||output[row[0]])throw new Error('Invalid RTK health mapping.');
 // A SQL NULL (or empty cell) means this store has no station payload;
 // report it as unavailable below instead of failing the entire health response.
 const parsedStations=row[2]==null||row[2]===''?[]:JSON.parse(row[2]);
 const raw=parsedStations==null?[]:parsedStations;
 if(!Array.isArray(raw))throw new Error('Invalid RTK stations.');
  const stations:StationHealth[]=raw.filter(x=>x?.id!=null).map(x=>{
   if(!['Zipline 1','Zipline 2'].includes(x.kind)||typeof x.id!=='string'||! /^[A-Za-z0-9-]{1,80}$/.test(x.id))throw new Error('Invalid RTK identity.');
   const observedAt=finiteTime(x.observedAt)?x.observedAt:null,lastSeenAt=finiteTime(x.lastSeenAt)?x.lastSeenAt:null;
   const messages=nonnegativeInteger(x.messages)?x.messages:null;
   const rate=typeof x.rate==='number'&&Number.isFinite(x.rate)&&x.rate>=0?x.rate:null;
   let state:HealthState='Unavailable',detail='No usable archived correction-message rate.';
   if(observedAt===null||observedAt>now+5000||lastSeenAt===null||lastSeenAt>now+5000){detail='No complete archive observation is available; missing data is not zero.';}
   else if(messages!==null&&rate!==null&&Math.abs(rate-messages/60)<0.000001&&nonnegativeInteger(x.carrierRows)&&x.validBundles===x.carrierRows&&messages<=128*x.carrierRows&&(x.carrierRows>0||messages===0)){
    state=rate===0?'Disconnected':rate>=7?'Healthy':'Unhealthy';
    detail=rate+' RTCM messages/second in the latest complete archived minute; 7 required. Not a live connection check.';
   }
   return {kind:x.kind,id:x.id,state,observedAt,lastSeenAt,rate,messages,detail};
  });
  const unique=new Set(stations.map(s=>s.id));
  const valid=String(row[1])==='1'&&stations.length===2&&unique.size===stations.length;
  const state:HealthState=!valid||stations.some(s=>s.state==='Unavailable')?'Unavailable':stations.some(s=>s.state==='Disconnected')?'Disconnected':stations.some(s=>s.state==='Unhealthy')?'Unhealthy':'Healthy';
  output[row[0]]={state,stations,checkedAt:now,mappingUnique:String(row[1])==='1'&&unique.size===stations.length&&new Set(stations.map(s=>s.kind)).size===stations.length,detail:!valid?'Both Zipline RTK stations could not be identified uniquely.':state==='Healthy'?'Both stations’ latest available archived rates are at least 7 messages/second.':'At least one station is '+state.toLowerCase()+'.'};
 }
 return output;
}

export async function getRtkHealth() {
 const grafanaToken=await env.SECRET_GRAFANA_API_TOKEN?.get(),grafanaUid=await env.SECRET_GRAFANA_DATASOURCE_UID?.get();
 const endpoint=await env.SECRET_RTK_RATE_API_URL?.get(),token=await env.SECRET_RTK_RATE_API_TOKEN?.get();
 if(grafanaToken || grafanaUid || endpoint || token){
  const source=grafanaToken || grafanaUid ? 'grafana' : 'kafka';
  if(source==='grafana' && !grafanaToken)throw Error('Grafana API configuration is incomplete.');
  if(source==='kafka' && (!endpoint || !token))throw Error('Kafka rate API configuration is incomplete.');
  const mappingSql=RTK_HEALTH_SQL.slice(0,RTK_HEALTH_SQL.indexOf(', packets AS ('))+` SELECT m.STORE,m.MAPPING_COUNT,ARRAY_AGG(OBJECT_CONSTRUCT_KEEP_NULL('kind',s.KIND,'id',s.ID)) AS STATIONS FROM mapping m LEFT JOIN stations s ON s.STORE=m.STORE GROUP BY m.STORE,m.MAPPING_COUNT ORDER BY m.STORE LIMIT 1000`;
  const [mapping,rates]=await Promise.all([
   connectorsForRequest().invoke('asdk_app_6a95f3aa16f881918644b64c4473e83d','sql_exec_tool',{sql:mappingSql}),source==='grafana'?fetchGrafanaRates(grafanaToken!,grafanaUid||undefined):fetchKafkaRates(endpoint!,token!)
  ]);
  if(mapping.status!=='success')throw Error('Live station mapping is unavailable.');
  const health=decodeRtkHealth(mapping.result);
  for(const item of Object.values(health)){
   item.source=source;
   for(const station of item.stations){
    const reading=item.mappingUnique?rates.get(station.id):undefined;
    station.rate=reading?.rate??null;station.messages=null;station.observedAt=reading?.observedAt??null;station.lastSeenAt=reading?.lastSeenAt??null;
    station.state=!reading?'Unavailable':reading.rate===0?'Disconnected':reading.rate>=7?'Healthy':'Unhealthy';station.detail=reading?'Live '+source+' RTCM messages per second.':'No current '+source+' measurement.';
   }
   item.state=item.stations.length!==2||item.stations.some(s=>s.state==='Unavailable')?'Unavailable':item.stations.some(s=>s.state==='Disconnected')?'Disconnected':item.stations.some(s=>s.state==='Unhealthy')?'Unhealthy':'Healthy';item.detail='Live '+source+' station rates.';
  }
  return health;
 }

 const result=await connectorsForRequest().invoke('asdk_app_6a95f3aa16f881918644b64c4473e83d','sql_exec_tool',{sql:RTK_HEALTH_SQL});
 if(result.status!=='success')throw new Error('RTK health source is unavailable.');
 const health=decodeRtkHealth(result.result);for(const item of Object.values(health))item.source='snowflake';return health;
}

