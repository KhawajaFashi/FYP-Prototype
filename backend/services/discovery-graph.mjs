import {combineSoftware} from './discovery-software.mjs';
import {clean} from './discovery-inventory.mjs';
const protocolName=observation=>observation.protocol?.name||'TCP';
export function buildDiscoverySnapshot({id,runId,startedAt,inventory,plan,results,errors=[],application,changedDuringRun=false,softwareByAsset={}}){
 const assets=inventory.assets.map(asset=>({...asset,endpoints:[],deviceConfigurations:[]}));const byAsset=new Map(assets.map(a=>[a.id,a]));
 const observations=[];const observedConnections=[];const links=new Map();
 function link(source,target,port,protocol,evidence,industrialPath=false){
  if(source===target||!byAsset.has(source)||!byAsset.has(target))return;
  const key=source+'>'+target+':'+port;const entry=links.get(key)||{id:key,source,target,port,protocol,evidence:[],industrialPath};
  entry.industrialPath ||= industrialPath;
  if(protocol!=='TCP')entry.protocol=protocol;
  if(!entry.evidence.some(e=>e.kind===evidence.kind&&e.origin===evidence.origin))entry.evidence.push(evidence);
  links.set(key,entry);
 }
 for(const forward of inventory.forwarding)link(forward.source,forward.target,forward.port,forward.protocol,{kind:'configuration',detail:forward.evidence},true);
 for(const result of results){
  for(const observation of result.observations||[]){
   if(!byAsset.has(observation.assetId))continue;
   const row={...observation,originId:result.originId};observations.push(row);
   const asset=byAsset.get(row.assetId);
   if(row.state==='open'){
    const key=row.address+':'+row.port;
    const existing=asset.endpoints.find(e=>e.id===key);
    if(!existing)asset.endpoints.push({id:key,address:row.address,port:row.port,protocol:row.protocol||{name:'TCP',evidence:'TCP handshake; application protocol unconfirmed'},checkedFrom:[result.originId],configuration:row.configuration||null});
    else if(!existing.checkedFrom.includes(result.originId))existing.checkedFrom.push(result.originId);
    const industrialPath=result.originId==='operations'&&row.assetId==='scada-conduit';
    link(result.originId,row.assetId,row.port,protocolName(row),{kind:'probe',origin:result.originId,checkedAt:row.checkedAt,detail:row.protocol?.evidence||'TCP handshake'},industrialPath);
   }
   if(row.configuration && row.assetId===application?.service){
    for(const device of row.configuration.devices||[]){
     if(!asset.deviceConfigurations.some(d=>d.id===device.id))asset.deviceConfigurations.push({...device,evidence:'Application project API; configured endpoint, not observed traffic'});
     const target=assets.find(a=>a.service===device.endpoint?.host || a.interfaces.some(i=>i.ipv4===device.endpoint?.host));
     if(target&&Number.isInteger(device.endpoint?.port))link(asset.id,target.id,device.endpoint.port,clean(device.protocol,40),{kind:'configuration',detail:'Application device configuration'},true);
    }
   }
  }
  for(const connection of result.connections||[]){
   const candidates=assets.filter(a=>a.interfaces.some(i=>i.ipv4===connection.address));if(candidates.length!==1)continue;
   const target=candidates[0];const ports=new Set([...target.declaredPorts,502,1881,8080,9000,9001]);
   if(!ports.has(connection.port))continue; // Exclude reverse/incoming ephemeral ports.
   observedConnections.push({source:result.originId,target:target.id,address:connection.address,port:connection.port,capturedAt:result.capturedAt,evidence:'Established TCP socket before discovery probes'});
   link(result.originId,target.id,connection.port,'TCP',{kind:'connection',origin:result.originId,checkedAt:result.capturedAt,detail:'Established TCP socket observed before probing'});
  }
 }
 const finalLinks=[...links.values()].map(entry=>({...entry,status:entry.evidence.some(e=>e.kind==='connection')?'observed_connection':entry.evidence.some(e=>e.kind==='probe')?'probe_confirmed':'configured'}));
 const warnings=[];
 if(plan.truncated)warnings.push('The bounded discovery plan reached its origin or endpoint limit.');
 if(changedDuringRun)warnings.push('The runtime changed while discovery was running; repeat discovery for a consistent snapshot.');
 if(errors.length)warnings.push('One or more origin probes could not finish.');
 if(results.some(r=>r.partial))warnings.push('A probe reached its time limit; some checks were not completed.');
 if(results.some(r=>r.passiveUnavailable))warnings.push('Established socket information was unavailable for one or more origins.');
 for(const asset of assets)asset.software=combineSoftware(softwareByAsset[asset.id],asset.endpoints);
 const capturedAt=new Date().toISOString();
 return {schemaVersion:1,capabilities:['asset_inventory','topology','software_identity_v1'],sandboxId:id,runId,startedAt,capturedAt,status:warnings.length?'partial':'complete',inventoryFingerprint:inventory.fingerprint,changedDuringRun,scope:{engines:results.filter(r=>r.engine?.name==='Nmap').map(r=>({origin:r.originId,...r.engine})),method:'Owned Docker inventory and installed metadata, Nmap TCP connect discovery, and bounded HTTP/read-only Modbus enrichment',applicationService:application?.service||null,arbitraryTargetsAllowed:false,limits:plan.limits,origins:plan.jobs.map(j=>({service:j.originId,fullMatrix:j.fullMatrix,endpointCount:j.targets.length})),notes:['Role and Purdue assignments come from maintained configuration; addresses and membership come from runtime inspection.','A successful probe confirms reachability at capture time, not normal application traffic or authorization policy.','Closed, timed-out and unreachable checks are observations, not proof of a firewall rule.','Device project configuration is not a software-version fingerprint.','Version labels are image metadata; missing product versions remain unknown. Installed package metadata and HTTP headers remain separately attributed reported evidence.','Software collection reads fixed package manifests/distribution metadata and installed interpreter versions inside owned running containers; unsupported products remain unknown.','Legacy socket evidence is a point-in-time snapshot; current passive evidence is separately attributed to Zeek capture analysis.','Nmap performs unprivileged TCP connect scans only: no OS detection, service-version payloads or NSE scripts. Protocol confirmation and package metadata are separately collected by CRUCIBLE.']},assets,networks:inventory.networks,links:finalLinks,observations,observedConnections,warnings,errors,summary:{identifiedAssets:assets.filter(a=>a.software.entries.length).length,versionedAssets:assets.filter(a=>a.software.entries.some(e=>e.version)).length,applicationVersionedAssets:assets.filter(a=>a.software.entries.some(e=>e.kind==='application'&&e.version)).length,assets:assets.length,industrialAssets:assets.filter(a=>!a.management).length,running:assets.filter(a=>a.state==='running').length,zones:inventory.networks.filter(n=>n.zone).length,confirmedEndpoints:assets.reduce((n,a)=>n+a.endpoints.length,0),testedPaths:observations.length,reachablePaths:observations.filter(o=>o.state==='open').length,observedConnections:observedConnections.length}};
}

