// EXAMPLE ONLY. Kaushik must confirm the real Kafka wire schema before selection.
// Decoder modules receive the KafkaJS message and return one station RTCM bundle.
export function decode(message){
  const p=JSON.parse(message.value.toString('utf8'));
  const hex=p.rtcm3_packet?.data;
  if(typeof hex!=='string'||!hex.length||hex.length%2||!/^[a-f0-9]+$/i.test(hex))throw Error('Expected a hex RTCM bundle.');
  return {stationId:String(p.base_station_id??''),observedAtMs:Date.parse(p.log_ts),bytes:Buffer.from(hex,'hex')};
}
