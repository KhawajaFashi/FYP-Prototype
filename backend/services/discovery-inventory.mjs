import {createHash} from 'node:crypto';
import {isIP} from 'node:net';
import {PackageError} from '../../shared/archive.mjs';

const zones={field:{id:'field',name:'Field',purdueLevel:1},control:{id:'control',name:'Control',purdueLevel:2},operations:{id:'operations',name:'Operations',purdueLevel:3}};
export const clean=(value,max=120)=>String(value??'').replace(/[\x00-\x1f\x7f]/g,' ').slice(0,max);
export function privateIPv4(ip){if(isIP(ip)!==4)return false;const [a,b]=ip.split('.').map(Number);return a===10||a===172&&b>=16&&b<=31||a===192&&b===168;}
export function inSubnet(ip,cidr){
 if(isIP(ip)!==4||typeof cidr!=='string')return false;
 const [network,bits]=cidr.split('/');const size=Number(bits);if(isIP(network)!==4||!Number.isInteger(size)||size<0||size>32)return false;
 const number=x=>x.split('.').reduce((n,p)=>(n*256+Number(p))>>>0,0);const mask=size===0?0:(0xffffffff<<(32-size))>>>0;
 return (number(ip)&mask)===(number(network)&mask);
}
const owned=(labels,id,project)=>labels?.['io.crucible.sandbox']===id && labels?.['com.docker.compose.project']===project;
export function inventoryFingerprint(inventory){return createHash('sha256').update(JSON.stringify({assets:inventory.assets,networks:inventory.networks,forwarding:inventory.forwarding})).digest('hex');}
export function normalizeInventory(containers,networks,id,project,application){
 if(containers.length>20 || networks.length>16)throw new PackageError('This discovery supports at most 20 managed containers and 16 networks.',409,'DISCOVERY_LIMIT');
 const networkList=networks.map(network=>{
  if(!owned(network.Labels,id,project))throw new PackageError('Network ownership could not be verified. Discovery was cancelled.',409,'OWNERSHIP_CONFLICT');
  const key=clean(network.Labels['com.docker.compose.network'],60);
  return {id:network.Id,key,name:clean(network.Name),driver:clean(network.Driver),internal:network.Internal===true,zone:zones[key]||null,kind:zones[key]?'industrial':key==='crucible-ingress'?'management':'application',subnets:(network.IPAM?.Config||[]).map(c=>c.Subnet).filter(c=>typeof c==='string').slice(0,4)};
 }).sort((a,b)=>a.key.localeCompare(b.key));
 const byNetwork=new Map(networkList.map(n=>[n.id,n]));const names=new Set();const forwarding=[];
 const assets=containers.map(container=>{
  const labels=container.Config?.Labels;
  if(!owned(labels,id,project)||labels['io.crucible.managed']!=='true')throw new PackageError('Container ownership could not be verified. Discovery was cancelled.',409,'OWNERSHIP_CONFLICT');
  const service=clean(labels['com.docker.compose.service'],80);
  if(!service || names.has(service))throw new PackageError('Discovery requires unique service names; scaled replicas are not supported yet.',409,'DISCOVERY_LIMIT');names.add(service);
  const management=service.startsWith('ingress-');
  const role=service===application?.service?'Application under test':({plc:'Simulated controller',operations:'Process dashboard','tank-process':'Petroleum tank process emulator','modbus-conduit':'Modbus conduit','scada-conduit':'SCADA conduit'})[service]||(management?'Local access gateway':'Supporting service');
  const interfaces=Object.entries(container.NetworkSettings?.Networks||{}).map(([name,entry])=>{
   const network=byNetwork.get(entry.NetworkID);
   if(!network)throw new PackageError('A container is attached to a network outside this experiment. Discovery was cancelled.',409,'OWNERSHIP_CONFLICT');
   const ipv4=entry.IPAddress||null;
   if(ipv4 && (isIP(ipv4)!==4 || !network.subnets.some(subnet=>inSubnet(ipv4,subnet))))throw new PackageError('Invalid managed network address. Discovery was cancelled.',409,'DISCOVERY_SCOPE');
   return {networkId:network.id,networkKey:network.key,networkName:clean(name),zone:network.zone?.id||null,ipv4,probeEligible:network.internal && privateIPv4(ipv4)};
  }).sort((a,b)=>a.networkKey.localeCompare(b.networkKey));
  const declaredPorts=[...new Set([...Object.keys(container.Config.ExposedPorts||{}),...Object.keys(container.NetworkSettings?.Ports||{})].filter(p=>/^\d+\/tcp$/.test(p)).map(p=>Number(p.split('/')[0])))].filter(p=>p>=1&&p<=65535).slice(0,8);
  if(service===application?.service && Number.isInteger(application.port) && application.port>=1 && application.port<=65535 && !declaredPorts.includes(application.port))declaredPorts.push(application.port);
  const publishedPorts=Object.entries(container.NetworkSettings?.Ports||{}).flatMap(([target,entries])=>(entries||[]).map(e=>({targetPort:Number(target.split('/')[0]),host:clean(e.HostIp,50),hostPort:Number(e.HostPort)}))).slice(0,8);
  if(['modbus-conduit','scada-conduit','plc'].includes(service)){
   const value=(container.Config.Env||[]).find(e=>e.startsWith(service==='plc'?'CRUCIBLE_PROCESS_URL=':'UPSTREAM='))?.split('=').slice(1).join('=');
   try{const target=new URL(value);if(!target.username&&!target.password&&['http:','tcp:'].includes(target.protocol))forwarding.push({source:service,target:target.hostname,port:Number(target.port)||(target.protocol==='http:'?80:null),protocol:target.protocol==='tcp:'?'TCP':'HTTP',evidence:'Managed gateway configuration'});}catch{}
  }
  return {id:service,service,name:service===application?.service&&application.verificationAdapter?.startsWith('fuxa')?'Uploaded FUXA':role,runtimeId:container.Id,image:{reference:clean(container.Config.Image),id:clean(container.Image),versionLabel:labels['org.opencontainers.image.version']?clean(labels['org.opencontainers.image.version'],60):null},state:clean(container.State?.Status,30),runtimeStartedAt:clean(container.State?.StartedAt,40)||null,restartCount:Number(container.RestartCount)||0,health:clean(container.State?.Health?.Status||'not configured',30),management,role:{value:role,evidence:'Configured service role'},interfaces,declaredPorts,publishedPorts};
 }).sort((a,b)=>a.id.localeCompare(b.id));
 const result={assets,networks:networkList,forwarding:forwarding.filter(link=>names.has(link.target))};return {...result,fingerprint:inventoryFingerprint(result)};
}
export function buildProbePlan(inventory,application){
 const allOwners=new Map();
 for(const asset of inventory.assets)for(const iface of asset.interfaces.filter(i=>i.probeEligible)){if(allOwners.has(iface.ipv4)&&allOwners.get(iface.ipv4)!==asset.id)throw new PackageError('Ambiguous managed IP address. Discovery was cancelled.',409,'DISCOVERY_SCOPE');allOwners.set(iface.ipv4,asset.id);}
 const assets=inventory.assets.filter(a=>a.state==='running'&&!a.management);
 const preferred=[application?.service,'plc','operations','modbus-conduit','scada-conduit'];
 const origins=assets.sort((a,b)=>(preferred.indexOf(a.id)<0?99:preferred.indexOf(a.id))-(preferred.indexOf(b.id)<0?99:preferred.indexOf(b.id))).slice(0,12);
 const fullOrigins=new Set();
 for(const zone of ['field','control','operations']){
  const candidates=origins.filter(a=>a.interfaces.some(i=>i.zone===zone));
  const chosen=candidates.find(a=>a.id===application?.service)||candidates.find(a=>new Set(a.interfaces.map(i=>i.zone).filter(Boolean)).size===1);
  if(chosen)fullOrigins.add(chosen.id);
 }
 const endpoints=[];const owners=new Map();
 for(const asset of inventory.assets.filter(a=>a.state==='running'&&!a.management)){
  const ports=[...new Set([...asset.declaredPorts,502,1881,8080,9000,9001])].slice(0,8);
  for(const iface of asset.interfaces.filter(i=>i.probeEligible)){
   if(owners.has(iface.ipv4)&&owners.get(iface.ipv4)!==asset.id)throw new PackageError('Ambiguous managed IP address. Discovery was cancelled.',409,'DISCOVERY_SCOPE');owners.set(iface.ipv4,asset.id);
   for(const port of ports)endpoints.push({assetId:asset.id,address:iface.ipv4,networkId:iface.networkId,networkKey:iface.networkKey,port,httpCandidate:[80,443,1881,8080,8443,9000,9001].includes(port)||asset.id===application?.service&&port===application?.port});
  }
 }
 return {limits:{maxOrigins:12,maxEndpointsPerOrigin:96,concurrency:8,timeoutMs:800},truncated:assets.length>12||fullOrigins.size>0&&endpoints.length>96,jobs:origins.map(origin=>{
  const forwards=inventory.forwarding.filter(link=>link.source===origin.id);
  const targets=fullOrigins.has(origin.id)?endpoints:endpoints.filter(e=>forwards.some(f=>f.target===e.assetId && f.port===e.port) && origin.interfaces.some(i=>i.networkId===e.networkId));
  return {originId:origin.id,containerId:origin.runtimeId,targets:targets.slice(0,96),fullMatrix:fullOrigins.has(origin.id)};
 })};
}
