import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {runDocker} from '../backend/services/docker-client.mjs';
import {normalizeInventory,buildProbePlan} from '../backend/services/discovery-inventory.mjs';
import {collectInstalledIdentity} from '../backend/services/discovery-software.mjs';
import {buildDiscoverySnapshot} from '../backend/services/discovery-graph.mjs';
import {evaluateDiscovery} from '../backend/services/discovery-accuracy.mjs';

const root=fileURLToPath(new URL('..',import.meta.url));
const evidence={at:new Date().toISOString(),checks:[],scope:'Isolated controlled HTTP/TCP fixtures; no host, public or production targets'};
const id=randomUUID(),project='crucible_accuracy_'+id.replaceAll('-','');
const ownership=['--label',`io.crucible.accuracy=${id}`,'--label',`io.crucible.sandbox=${id}`,'--label',`com.docker.compose.project=${project}`];
const network=project+'_control',containers=[];let networkId;
const source=await readFile(new URL('../backend/probes/discovery.mjs',import.meta.url),'utf8');
const servers={
 banner:`import http from 'node:http';http.createServer((q,r)=>{r.setHeader('Server','nginx/1.24.0');r.setHeader('X-Powered-By','Express');if(q.url==='/api/project'){r.setHeader('Content-Type','application/json');r.end(JSON.stringify({general:{name:'Fixture',version:'99.99.99'},devices:{}}));}else r.end('<title>FUXA decoy page</title>');}).listen(8080,'0.0.0.0');`,
 hidden:`import http from 'node:http';http.createServer((q,r)=>{r.end('<title>FUXA</title> No product/version headers.');}).listen(8080,'0.0.0.0');`,
 opaque:`import net from 'node:net';net.createServer(s=>{s.on('data',()=>s.end('not an HTTP or Modbus reply'));s.on('error',()=>{});}).listen(8080,'0.0.0.0');`
};
async function check(name,task){await task();evidence.checks.push({name,passed:true});console.log('PASS '+name);}
async function discover(){
 const raw=JSON.parse((await runDocker(['inspect',...containers])).stdout);
 const networks=JSON.parse((await runDocker(['network','inspect',network])).stdout);
 const application={service:'banner',port:8080};const inventory=normalizeInventory(raw,networks,id,project,application);const plan=buildProbePlan(inventory,application);
 const results=[],softwareByAsset={};
 for(const job of plan.jobs){
  const output=await runDocker(['run','--rm','-i','--pull','never',...ownership,'--network',`container:${job.containerId}`,'--user','1000:1000','--read-only','--cap-drop','ALL','--security-opt','no-new-privileges','--memory','128m','--cpus','0.5','--pids-limit','64','-e',`CRUCIBLE_DISCOVERY_JOB=${JSON.stringify({originId:job.originId,targets:job.targets})}`,'--entrypoint','node','crucible-discovery:nmap-7.99-v1','--input-type=module','-'],{input:source,timeout:60000});
  results.push(JSON.parse(output.stdout));
 }
 for(const asset of inventory.assets)softwareByAsset[asset.id]=await collectInstalledIdentity(asset,runDocker);
 return buildDiscoverySnapshot({id,runId:randomUUID(),startedAt:new Date().toISOString(),inventory,plan,results,application,softwareByAsset});
}
try{
 networkId=(await runDocker(['network','create','--internal',...ownership,'--label','com.docker.compose.network=control',network])).stdout.trim();
 for(const [service,script] of Object.entries(servers)){
  const name=project+'_'+service;
  const result=await runDocker(['run','-d','-i','--pull','never','--name',name,...ownership,'--label','io.crucible.managed=true','--label',`com.docker.compose.service=${service}`,'--network',network,'--user','1000:1000','--read-only','--cap-drop','ALL','--security-opt','no-new-privileges','--memory','128m','--pids-limit','64','--entrypoint','node','crucible-pipeline-gateway:phase1','--input-type=module','-e',script]);containers.push(result.stdout.trim());
 }
 await delay(1000);
 const snapshot=await discover();evidence.snapshot=snapshot;
 const truth={name:'Three authored independent HTTP/TCP fixtures',assets:['banner','hidden','opaque'],memberships:['banner|control','hidden|control','opaque|control'],endpoints:['banner|8080|HTTP','hidden|8080|HTTP','opaque|8080|TCP'],paths:[{key:'banner|hidden|8080',reachable:true},{key:'banner|opaque|8080',reachable:true},{key:'banner|hidden|502',reachable:false}],software:[{asset:'banner',name:'nginx',kind:'http_component',version:'1.24.0'},{asset:'banner',name:'Express',kind:'http_component',version:null}]};
 evidence.accuracy=evaluateDiscovery(snapshot,truth);
 await check('Independent fixture asset, zone, protocol and path ground truth matches discovery',async()=>assert.equal(evidence.accuracy.passed,true));
 await check('Explicit HTTP versions are reported as headers, not authenticated software',async()=>{
  const entries=snapshot.assets.find(a=>a.id==='banner').software.entries;
  assert.ok(entries.some(e=>e.name==='nginx'&&e.version==='1.24.0'&&e.source==='http_header'&&e.confidence==='reported'));
  assert.ok(entries.some(e=>e.name==='Express'&&e.version===null));
 });
 await check('Misleading FUXA titles, project versions and open TCP ports do not create product/version claims',async()=>{
  assert.ok(snapshot.assets.every(a=>a.software.entries.every(e=>e.name!=='FUXA'&&e.version!=='99.99.99')));
  assert.ok(snapshot.assets.find(a=>a.id==='opaque').endpoints.every(e=>e.protocol.name==='TCP'));
 });
 await runDocker(['stop',containers[1]]);
 const changed=await discover();
 await check('Stopped fixture remains inventoried but has no false live endpoint',async()=>{
  const stopped=changed.assets.find(a=>a.id==='hidden');assert.equal(stopped.state,'exited');assert.deepEqual(stopped.endpoints,[]);assert.equal(stopped.software.status,'unavailable');
 });
 evidence.snapshot=snapshot;evidence.stoppedSummary=changed.summary;
}catch(error){evidence.error=error.stack;process.exitCode=1;console.error(error);}
finally{
 for(const container of containers)try{
  const [owned]=JSON.parse((await runDocker(['inspect',container])).stdout);
  if(owned.Config.Labels['io.crucible.accuracy']===id)await runDocker(['rm','-f',container]);
 }catch(error){evidence.cleanupError=error.message;process.exitCode=1;}
 if(networkId)try{await runDocker(['network','rm',networkId]);}catch(error){evidence.cleanupError=error.message;process.exitCode=1;}
 const folder=path.join(root,'docs/phase2-evidence/nmap');await mkdir(folder,{recursive:true});await writeFile(path.join(folder,'accuracy-fixtures.json'),JSON.stringify(evidence,null,2));
 console.log('Accuracy evidence: '+path.join(folder,'accuracy-fixtures.json'));
}

