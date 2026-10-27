// Maintained read-only discovery probe. Runs without mounts/socket/capabilities
// in an owned source container's network namespace, with its own process namespace.
import net from 'node:net';
import http from 'node:http';
import https from 'node:https';
import {readFile} from 'node:fs/promises';
const job=JSON.parse(process.env.CRUCIBLE_DISCOVERY_JOB);
const safe=value=>String(value??'').replace(/[\x00-\x1f\x7f]/g,' ').slice(0,120);
const privateIP=ip=>{if(net.isIP(ip)!==4)return false;const [a,b]=ip.split('.').map(Number);return a===10||a===172&&b>=16&&b<=31||a===192&&b===168;};
if(!Array.isArray(job.targets)||job.targets.length>96||job.targets.some(t=>!privateIP(t.address)||!Number.isInteger(t.port)||t.port<1||t.port>65535))throw Error('Invalid scoped discovery job.');
const result={originId:job.originId,capturedAt:new Date().toISOString(),connections:[],observations:[],partial:false};
let finished=false;
function finish(){if(finished)return;finished=true;process.stdout.write(JSON.stringify(result)+'\n',()=>process.exit(0));}
const deadline=setTimeout(()=>{result.partial=true;finish();},45000);
function ipv4(hex){return hex.match(/../g).reverse().map(x=>parseInt(x,16)).join('.');}
try{
 const rows=(await readFile('/proc/net/tcp','utf8')).trim().split('\n').slice(1);
 for(const row of rows){const columns=row.trim().split(/\s+/);if(columns[3]!=='01')continue;const [hex,port]=columns[2].split(':');const address=ipv4(hex);if(privateIP(address))result.connections.push({address,port:parseInt(port,16),state:'established'});}
 result.connections=result.connections.slice(0,128);
}catch{result.passiveUnavailable=true;}
function tcp(target){return new Promise(resolve=>{
 const socket=net.connect({host:target.address,port:target.port});let done=false;
 const end=(state,code)=>{if(done)return;done=true;socket.destroy();resolve({state,code});};
 socket.setTimeout(800,()=>end('unreachable','TIMEOUT'));
 socket.on('connect',()=>end('open',null));socket.on('error',error=>end(error.code==='ECONNREFUSED'?'closed':'unreachable',safe(error.code)));
});}
function modbus(target){return new Promise(resolve=>{
 const socket=net.connect({host:target.address,port:target.port});let bytes=Buffer.alloc(0),done=false;
 const end=value=>{if(done)return;done=true;socket.destroy();resolve(value);};
 socket.setTimeout(1200,()=>end(null));socket.on('error',()=>end(null));
 socket.on('connect',()=>socket.write(Buffer.from([0x43,0x44,0,0,0,6,1,3,0,0,0,4])));
 socket.on('data',chunk=>{bytes=Buffer.concat([bytes,chunk]);if(bytes.length>260)return end(null);if(bytes.length<9||bytes.length<bytes.readUInt16BE(4)+6)return;
  if(bytes.readUInt16BE(0)!==0x4344||bytes.readUInt16BE(2)!==0||bytes[6]!==1)return end(null);
  if(bytes[7]===0x83&&bytes.length===9)return end({name:'Modbus/TCP',functionCode:3,unitId:1,exceptionCode:bytes[8],evidence:'Read-only Modbus exception response'});
  if(bytes[7]!==3||bytes[8]!==8||bytes.length!==17)return end(null);
  end({name:'Modbus/TCP',functionCode:3,unitId:1,registerStart:0,registers:[9,11,13,15].map(i=>bytes.readUInt16BE(i)),evidence:'Holding-register read response'});
 });socket.on('end',()=>end(null));
});}
function request(target,path){return new Promise(resolve=>{
 const tls=[443,8443].includes(target.port);let done=false,size=0,chunks=[];
 const end=value=>{if(done)return;done=true;resolve(value);};
 const req=(tls?https:http).get({host:target.address,port:target.port,path,timeout:1200,rejectUnauthorized:false,headers:{Accept:'application/json,text/html',Connection:'close'}},res=>{
  res.on('data',chunk=>{size+=chunk.length;if(size>65536){req.destroy();end({status:res.statusCode,truncated:true});}else chunks.push(chunk);});
  res.on('end',()=>end({status:res.statusCode,server:safe(res.headers.server),poweredBy:safe(res.headers['x-powered-by']),contentType:safe(res.headers['content-type']),body:Buffer.concat(chunks).toString('utf8'),tls}));
  res.on('error',()=>end(null));
 });req.on('timeout',()=>{req.destroy();end(null);});req.on('error',()=>end(null));
});}
function devices(project){
 if(!project||typeof project!=='object'||!project.devices||typeof project.devices!=='object')return null;
 return {projectName:safe(project.general?.name),projectVersion:safe(project.general?.version),devices:Object.entries(project.devices).slice(0,24).map(([id,device])=>{
  let endpoint=null;
  try{const text=String(device.property?.address||'');const url=new URL(text.includes('://')?text:'tcp://'+text);endpoint={host:safe(url.hostname),port:Number(url.port||device.property?.port)||null};}catch{}
  return {id:safe(id),name:safe(device.name),protocol:safe(device.type),enabled:device.enabled===true,endpoint,tagCount:device.tags&&typeof device.tags==='object'?Object.keys(device.tags).length:0};
 })};
}
async function inspect(target){
 const connection=await tcp(target);const observation={...target,...connection,checkedAt:new Date().toISOString(),protocol:null};
 if(connection.state==='open'){
  if(target.port===502)observation.protocol=await modbus(target);
  else if(target.httpCandidate===true||[80,443,1881,8080,8443,9000,9001].includes(target.port)){
   const root=await request(target,'/');
   if(root){observation.protocol={name:root.tls?'HTTPS':'HTTP',statusCode:root.status,server:root.server||null,poweredBy:root.poweredBy||null,tlsCertificateValidated:root.tls?false:null,evidence:'HTTP response'};
    const response=await request(target,'/api/project');
    if(response?.status===200&&response.body)try{const configuration=devices(JSON.parse(response.body));if(configuration)observation.configuration=configuration;}catch{}
   }
  }
 }
 result.observations.push(observation);
}
let cursor=0;
await Promise.all(Array.from({length:Math.min(8,job.targets.length)},async()=>{while(cursor<job.targets.length){const target=job.targets[cursor++];await inspect(target);}}));
clearTimeout(deadline);finish();
