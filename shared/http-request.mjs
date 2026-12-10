import http from 'node:http';
import https from 'node:https';

// Native Node requests obey the caller's overall deadline without fetch's separate header timeout.
// Bounded JSON requests use this transport; redirects and oversized responses are rejected.
export function requestWithDeadline(url,{method='GET',headers={},body,signal,maxResponseBytes=2*1024*1024}={}){
 return new Promise((resolve,reject)=>{
  if(!Number.isInteger(maxResponseBytes)||maxResponseBytes<1||maxResponseBytes>16*1024*1024){reject(Error('Use a bounded response limit of at most 16 MiB.'));return;}
  const parsed=new URL(url);if(!['http:','https:'].includes(parsed.protocol)){reject(Error('Use HTTP or HTTPS.'));return;}
  const req=(parsed.protocol==='https:'?https:http).request(parsed,{method,headers,signal},res=>{
   const chunks=[];let bytes=0;
   res.on('data',chunk=>{bytes+=chunk.length;if(bytes>maxResponseBytes){req.destroy(Error('HTTP response exceeds its configured size limit.'));return;}chunks.push(chunk);});
   res.on('error',reject);res.on('aborted',()=>reject(Error('Planning response was interrupted.')));
   res.on('end',()=>{const text=Buffer.concat(chunks).toString('utf8');resolve({status:res.statusCode,ok:res.statusCode>=200&&res.statusCode<300,text:async()=>text,json:async()=>JSON.parse(text)});});
  });
  req.on('error',reject);if(body!==undefined)req.write(body);req.end();
 });
}
