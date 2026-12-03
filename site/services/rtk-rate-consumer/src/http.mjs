import {timingSafeEqual} from 'node:crypto';
export function handler(rates,token){
  const expected=Buffer.from('Bearer '+token);
  return (req,res)=>{
    res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json');
    if(req.method==='GET' && req.url==='/healthz'){res.end('{"alive":true}');return;}
    const actual=Buffer.from(req.headers.authorization||'');
    if(actual.length!==expected.length||!timingSafeEqual(actual,expected)){res.writeHead(401);res.end('{"error":"Unauthorized"}');return;}
    if(req.method!=='GET'||!['/v1/rtk-rates','/readyz'].includes(req.url)){res.writeHead(404);res.end('{"error":"Not found"}');return;}
    if(req.url==='/readyz'){res.writeHead(rates.ready()?200:503);res.end(JSON.stringify({ready:rates.ready()}));return;}
    res.end(JSON.stringify(rates.snapshot()));
  };
}
