import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import net from 'node:net';
const exec=promisify(execFile);
export function nmapArguments(address,ports){
 if(net.isIP(address)!==4||!Array.isArray(ports)||!ports.length||ports.length>96||ports.some(p=>!Number.isInteger(p)||p<1||p>65535))throw Error('Invalid Nmap target');
 const [a,b]=address.split('.').map(Number);if(!(a===10||a===172&&b>=16&&b<=31||a===192&&b===168))throw Error('Nmap requires an owned private target');
 return ['--unprivileged','-sT','-Pn','-n','--max-retries','0','--initial-rtt-timeout','300ms','--max-rtt-timeout','800ms','--host-timeout','8s','--max-parallelism','4','--max-rate','20','-p',[...new Set(ports)].sort((a,b)=>a-b).join(','),'-oX','-',address];
}
export function parseNmap(xml,address,ports){
 if(typeof xml!=='string'||xml.length>524288||/<!ENTITY|<!DOCTYPE[^>]*\[/i.test(xml))throw Error('Invalid Nmap XML');
 if(!xml.includes('<nmaprun ')||!/<finished\b[^>]*exit="success"/.test(xml))throw Error('Nmap did not finish successfully');
 const version=xml.match(/<nmaprun\b[^>]*\bversion="([\d.]+)"/)?.[1];if(!version)throw Error('Missing Nmap version');
 const allowed=new Set(ports),states=new Map();
 for(const host of xml.matchAll(/<host\b[\s\S]*?<\/host>/g)){
  if(!host[0].includes(`addr="${address}"`))throw Error('Unexpected Nmap host');
  for(const port of host[0].matchAll(/<port\s+protocol="tcp"\s+portid="(\d+)"[^>]*>([\s\S]*?)<\/port>/g)){
   const number=Number(port[1]),state=port[2].match(/<state\b[^>]*\bstate="([a-z|]+)"/)?.[1];
   if(!allowed.has(number)||states.has(number)||!['open','closed','filtered','unfiltered','open|filtered','closed|filtered'].includes(state))throw Error('Unexpected Nmap port evidence');
   states.set(number,{state:state==='open'?'open':state==='closed'?'closed':'unreachable',code:'NMAP_'+state.toUpperCase().replace('|','_'),nmapState:state});
  }
  // Nmap compresses large groups of equal port states; map only when all requested ports are accounted for.
  const extras=[...host[0].matchAll(/<extraports\s+state="(\w+)"\s+count="(\d+)"/g)];
  const missing=ports.filter(p=>!states.has(p));
  if(extras.length===1&&Number(extras[0][2])===missing.length&&['closed','filtered'].includes(extras[0][1]))for(const p of missing)states.set(p,{state:extras[0][1]==='closed'?'closed':'unreachable',code:'NMAP_'+extras[0][1].toUpperCase(),nmapState:extras[0][1]});
 }
 return {version,states};
}
export async function scanNmap(targets){
 const version=(await exec('nmap',['--version'],{timeout:5000,maxBuffer:16384})).stdout.match(/Nmap version ([\d.]+)/)?.[1];
 if(!version)throw Error('Nmap is unavailable');
 const groups=new Map(),results=new Map();let partial=false;
 for(const t of targets){if(!groups.has(t.address))groups.set(t.address,[]);groups.get(t.address).push(t.port);}
 const entries=[...groups],workers=Math.min(2,entries.length);let cursor=0;
 await Promise.all(Array.from({length:workers},async()=>{while(cursor<entries.length){const [address,raw]=entries[cursor++],ports=[...new Set(raw)];
  try{const {stdout}=await exec('nmap',nmapArguments(address,ports),{timeout:10000,maxBuffer:524288});const parsed=parseNmap(stdout,address,ports);if(parsed.version!==version)throw Error('Nmap version changed');
   for(const port of ports){const state=parsed.states.get(port);if(!state)partial=true;results.set(address+':'+port,state||{state:'unknown',code:'NMAP_NO_RESULT'});}
  }catch{partial=true;for(const port of ports)results.set(address+':'+port,{state:'unknown',code:'NMAP_INCOMPLETE'});}
 }}));
 return {engine:{name:'Nmap',version,scanType:'TCP connect',serviceDetection:false},results,partial};
}
