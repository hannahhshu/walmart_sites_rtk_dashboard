// Kafka records can contain many RTCM messages. Count complete CRC-valid frames.
export function countRtcmFrames(bytes) {
  if(!Buffer.isBuffer(bytes)||!bytes.length)throw Error('RTCM bytes are required.');
  let position=0,count=0;
  while(position<bytes.length){
    if(bytes[position]!==0xd3 || (bytes[position+1]&0xfc)!==0 || position+6>bytes.length)throw Error('Invalid RTCM framing.');
    const size=((bytes[position+1]&3)<<8)|bytes[position+2],end=position+3+size;
    if(end+3>bytes.length)throw Error('Incomplete RTCM frame.');
    let crc=0;
    for(let i=position;i<end;i++){crc^=bytes[i]<<16;for(let bit=0;bit<8;bit++){crc<<=1;if(crc&0x1000000)crc^=0x1864cfb;crc&=0xffffff;}}
    if(crc!==bytes.readUIntBE(end,3))throw Error('Invalid RTCM CRC.');
    position=end+3;count++;
    if(count>128)throw Error('Too many RTCM frames in a record.');
  }
  return count;
}

export class Rates {
  constructor(ids,now=Date.now){this.now=now;this.ids=new Set(ids);this.reset();}
  reset(){this.startedAt=this.now();this.lastCaughtUpAt=0;this.assigned=false;this.data=new Map();this.offsets=new Map();}
  ingest({stationId,observedAtMs,bytes},partition,offset){
    if(typeof stationId!=='string'||!stationId||!Number.isSafeInteger(observedAtMs)||observedAtMs<=0||observedAtMs>this.now()+5000)throw Error('Invalid decoded station identity or timestamp.');
    const next=BigInt(offset)+1n,previous=this.offsets.get(partition);
    if(previous!==undefined && next<=previous)return; // Replay/retry cannot count twice.
    const count=countRtcmFrames(bytes); // Validate before advancing the offset.
    if(this.ids.has(stationId)){
      const entry=this.data.get(stationId)||{lastSeenAt:0,buckets:new Map()};
      const second=Math.floor(observedAtMs/1000);
      if(observedAtMs>=this.now()-125000){entry.buckets.set(second,(entry.buckets.get(second)||0)+count);entry.lastSeenAt=Math.max(entry.lastSeenAt,observedAtMs);}
      for(const bucket of entry.buckets.keys())if(bucket<Math.floor(this.now()/1000)-125)entry.buckets.delete(bucket);
      this.data.set(stationId,entry);
    }
    this.offsets.set(partition,next);
  }
  ready(){return this.assigned && this.now()-this.startedAt>=65000 && this.lastCaughtUpAt>0 && this.now()-this.lastCaughtUpAt<=15000;}
  snapshot(){
    const now=this.now(),ready=this.ready(),end=Math.floor(now/1000)-5,start=end-60;
    return {schemaVersion:1,source:'kafka',topic:'comms-rtcm3',generatedAt:now,ready,windowSeconds:60,windowEnd:end*1000,
      stations:[...this.ids].map(id=>{
        const entry=this.data.get(id);let messages=null;
        // Unknown/unseen stations are No data, never fabricated zeroes.
        if(ready && entry?.lastSeenAt>0){messages=0;for(const [second,count] of entry.buckets)if(second>=start&&second<end)messages+=count;}
        return {id,rate:messages===null?null:messages/60,messages,observedAt:messages===null?null:end*1000,lastSeenAt:entry?.lastSeenAt||null};
      })};
  }
}
