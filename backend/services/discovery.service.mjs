import {collectPassive,measuredDocker} from './passive-discovery.mjs';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {PackageError} from '../../shared/archive.mjs';
import {DiscoveryModel} from '../models/discovery.model.mjs';
import {normalizeInventory,buildProbePlan} from './discovery-inventory.mjs';
import {collectInstalledIdentity} from './discovery-software.mjs';
import {buildDiscoverySnapshot} from './discovery-graph.mjs';
import {discoveryEvidenceCoverage} from './discovery-evidence-coverage.mjs';

export class DiscoveryService {
 constructor(model,runtime){this.model=model;this.runtime=runtime;this.store=new DiscoveryModel(model);this.docker=(...args)=>runtime.docker(...args);}
 async inventory(id){
  const record=await this.model.findById(id);await this.runtime.verifyResources(id);
  const project=this.runtime.projectName(id);
  const containerList=await this.docker(['ps','-aq','--filter',`label=com.docker.compose.project=${project}`]);
  const containerIds=containerList.stdout.trim().split(/\s+/).filter(Boolean);
  const containers=containerIds.length?JSON.parse((await this.docker(['inspect',...containerIds])).stdout):[];
  const networkList=await this.docker(['network','ls','-q','--filter',`label=com.docker.compose.project=${project}`]);
  const networkIds=networkList.stdout.trim().split(/\s+/).filter(Boolean);
  const networks=networkIds.length?JSON.parse((await this.docker(['network','inspect',...networkIds])).stdout):[];
  return normalizeInventory(containers,networks,id,project,record.application);
 }
 run(id){return this.runtime.operation(id,'discovering',()=>this.runNow(id));}
 async runNow(id){
  const record=await this.model.findById(id);
  if(record.deploymentMode!=='fixed-industrial'||!record.application)throw new PackageError('Start a current uploaded-application environment before discovering assets.',409,'DISCOVERY_NOT_READY');
  const inventory=await this.inventory(id);
  if(!inventory.assets.some(a=>a.state==='running'&&!a.management))throw new PackageError('Start the environment before discovering its assets.',409,'DISCOVERY_NOT_READY');
  try{await this.docker(['image','inspect','--format','{{.Id}}','crucible-discovery:nmap-7.99-v1']);}
  catch{throw new PackageError('The Nmap discovery image is not ready. Run npm run discovery:build in the project folder, then retry.',409,'DISCOVERY_TOOL_NOT_READY');}
  const plan=buildProbePlan(inventory,record.application);const runId=randomUUID(),startedAt=new Date().toISOString();
  const source=await readFile(new URL('../probes/discovery.mjs',import.meta.url),'utf8');const results=[],errors=[];
  await this.runtime.recordEvent(id,'discovery_started',{runId});
  const passive=await collectPassive({id,runId,inventory,plan,docker:(...args)=>this.docker(...args),directory:await this.store.directory(id,true)});
  const activeStartedAt=new Date().toISOString();
  for(const [index,job] of plan.jobs.entries()){
   const name=`crucible_discovery_${id.replaceAll('-','')}_${runId.replaceAll('-','')}_${index}`;
   try{
    const output=await measuredDocker((...args)=>this.docker(...args),name,['run','--rm','-i','--pull','never','--name',name,'--label',`io.crucible.discovery=${id}`,'--label',`io.crucible.discovery.run=${runId}`,'--network',`container:${job.containerId}`,'--user','1000:1000','--read-only','--cap-drop','ALL','--security-opt','no-new-privileges','--memory','192m','--cpus','0.5','--pids-limit','64','-e',`CRUCIBLE_DISCOVERY_JOB=${JSON.stringify({originId:job.originId,targets:job.targets})}`,'--entrypoint','node','crucible-discovery:nmap-7.99-v1','--input-type=module','-'],{input:source,timeout:60000},passive.resources.samples);
    const result=JSON.parse(output.stdout);
    if(result.originId!==job.originId||!Array.isArray(result.observations)||result.observations.length>96||!Array.isArray(result.connections)||result.connections.length>128)throw new Error('Invalid discovery evidence.');
    const allowed=new Set(job.targets.map(t=>`${t.assetId}|${t.address}|${t.port}|${t.networkId}`));
    if(result.observations.some(o=>!allowed.has(`${o.assetId}|${o.address}|${o.port}|${o.networkId}`)))throw new Error('Probe evidence exceeded its scope.');
    results.push(result);
   }catch{
    errors.push({originId:job.originId,code:'PROBE_INCOMPLETE',message:'This read-only origin probe could not complete.'});
    // A Docker client timeout may leave a container running. Remove only the
    // uniquely named probe after checking both ownership labels.
    try{
     const [probe]=JSON.parse((await this.docker(['inspect',name],{timeout:10000})).stdout);
     if(probe.Config?.Labels?.['io.crucible.discovery']===id&&probe.Config.Labels['io.crucible.discovery.run']===runId)await this.docker(['rm','-f',name],{timeout:10000});
    }catch{}
   }
  }
  const softwareByAsset={};
  for(const asset of inventory.assets)softwareByAsset[asset.id]=await collectInstalledIdentity(asset,(...args)=>this.docker(...args));
  let changedDuringRun=true;try{changedDuringRun=(await this.inventory(id)).fingerprint!==inventory.fingerprint;}catch{}
  const snapshot=buildDiscoverySnapshot({id,runId,startedAt,inventory,plan,results,errors,application:record.application,changedDuringRun,softwareByAsset});
  snapshot.passive=passive;snapshot.activeStartedAt=activeStartedAt;
  if(passive.errors.length){snapshot.status='partial';snapshot.warnings.push('Passive capture/Zeek analysis incomplete.');}
  for(const o of passive.observations){
   const key=o.source+'>'+o.target+':'+o.port;let link=snapshot.links.find(l=>l.id===key);
   if(!link&&o.source!==o.target){link={id:key,source:o.source,target:o.target,port:o.port,protocol:o.kind==='modbus'?'Modbus/TCP':o.service||'TCP',industrialPath:false,evidence:[]};snapshot.links.push(link);}
   if(link){link.evidence.push({kind:'passive_zeek',origin:o.captureOrigin,checkedAt:passive.captureEndedAt,detail:'Observed application-window traffic; Zeek '+o.kind,uid:o.uid});link.status='observed_connection';}
  }
  snapshot.observedConnections.push(...passive.observations.filter(o=>o.kind==='connection').map(o=>({...o,evidence:'Zeek normal-window bidirectional traffic',capturedAt:passive.captureEndedAt})));
  snapshot.summary.observedConnections=snapshot.observedConnections.length;
  snapshot.evidenceCoverage=discoveryEvidenceCoverage(snapshot);
  await this.store.save(id,snapshot);
  await this.model.updateMetadata(id,{discovery:{lastRunId:runId,capturedAt:snapshot.capturedAt,status:snapshot.status,summary:snapshot.summary}});
  await this.runtime.recordEvent(id,'discovery_completed',{runId,status:snapshot.status,summary:snapshot.summary});
  return {...snapshot,isStale:changedDuringRun,staleReason:changedDuringRun?'runtime_changed_during_scan':null};
 }
 async latest(id){
  const snapshot=await this.store.latest(id);let isStale=true,staleReason='runtime_unavailable';
  try{const inventory=await this.inventory(id);isStale=inventory.fingerprint!==snapshot.inventoryFingerprint||snapshot.changedDuringRun;staleReason=isStale?'runtime_changed':null;}catch{}
  if(!isStale&&Date.now()-Date.parse(snapshot.capturedAt)>5*60*1000){isStale=true;staleReason='snapshot_older_than_five_minutes';}
  return {...snapshot,isStale,staleReason};
 }
 history(id){return this.store.history(id);}
}


