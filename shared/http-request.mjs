import http from 'node:http';
import https from 'node:https';

// Native Node requests obey the caller's overall deadline without fetch's separate header timeout.
// Only JSON planning requests use this transport; redirects and oversized responses are rejected.
export function requestWithDeadline(url,{method='GET',headers={},body,signal}={}){
 return new Promise((resolve,reject)=>{
  const parsed=new URL(url);if(!['http:','https:'].includes(parsed.protocol)){reject(Error('Use HTTP or HTTPS.'));return;}
  const req=(parsed.protocol==='https:'?https:http).request(parsed,{method,headers,signal},res=>{
   const chunks=[];let bytes=0;
   res.on('data',chunk=>{bytes+=chunk.length;if(bytes>2*1024*1024){req.destroy(Error('Planning response exceeds its limit.'));return;}chunks.push(chunk);});
   res.on('error',reject);res.on('aborted',()=>reject(Error('Planning response was interrupted.')));
   res.on('end',()=>{const text=Buffer.concat(chunks).toString('utf8');resolve({status:res.statusCode,ok:res.statusCode>=200&&res.statusCode<300,text:async()=>text,json:async()=>JSON.parse(text)});});
  });
  req.on('error',reject);if(body!==undefined)req.write(body);req.end();
 });
}
