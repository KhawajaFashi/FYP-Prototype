import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import {mkdtemp,rm,writeFile,readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {normalizeInventory,buildProbePlan,privateIPv4,inSubnet} from '../services/discovery-inventory.mjs';
import {buildDiscoverySnapshot} from '../services/discovery-graph.mjs';
import {DiscoveryModel} from '../models/discovery.model.mjs';
import {SandboxModel} from '../models/sandbox.model.mjs';
import {DiscoveryService} from '../services/discovery.service.mjs';
import {SandboxRuntimeService} from '../services/sandbox-runtime.service.mjs';
import {createBackend} from '../app.mjs';
const id='11111111-1111-4111-8111-111111111111',project='crucible_sb_'+id.replaceAll('-','');
const labels=extra=>({'io.crucible.sandbox':id,'com.docker.compose.project':project,...extra});
function fixture(){
 const networks=['field','control','operations','crucible-ingress'].map((key,i)=>({Id:'net-'+key,Name:project+'_'+key,Labels:labels({'com.docker.compose.network':key}),Internal:key!=='crucible-ingress',Driver:'bridge',IPAM:{Config:[{Subnet:`172.${20+i}.0.0/24`}]}}));
 const container=(service,members)=>({Id:'runtime-'+service,Name:'/'+project+'-'+service,Image:'sha256:image',Config:{Image:'test:phase1',Labels:labels({'io.crucible.managed':'true','com.docker.compose.service':service}),Env:['SECRET_TOKEN=must-not-export',...(service==='modbus-conduit'?['UPSTREAM=tcp://plc:502']:[])],ExposedPorts:service==='plc'?{'502/tcp':{}}:{'1881/tcp':{}}},State:{Status:'running',Health:{Status:'healthy'}},NetworkSettings:{Networks:Object.fromEntries(members.map(key=>[project+'_'+key,{NetworkID:'net-'+key,IPAddress:`172.${20+networks.findIndex(n=>n.Id==='net-'+key)}.0.${service==='plc'?2:service==='uploaded-application'?3:service.startsWith('ingress-')?5:4}`} ])),Ports:{}}});
 return {networks,containers:[container('plc',['field']),container('uploaded-application',['control']),container('modbus-conduit',['field','control']),container('ingress-application-1881',['control','crucible-ingress'])],application:{service:'uploaded-application',port:1881}};
}
function inventory(){const f=fixture();return normalizeInventory(f.containers,f.networks,id,project,f.application);}
test('inventory retains actual membership and provenance without exporting container environment',()=>{
 const f=fixture(),i=normalizeInventory(f.containers,f.networks,id,project,f.application);
 assert.equal(i.assets.length,4);assert.equal(i.assets.find(a=>a.id==='plc').interfaces[0].zone,'field');
 assert.equal(i.assets.find(a=>a.id==='uploaded-application').image.versionLabel,null);
 assert.ok(!JSON.stringify(i).includes('must-not-export'));assert.ok(!JSON.stringify(i).includes('SECRET_TOKEN'));
 assert.equal(i.forwarding[0].target,'plc');
});
test('foreign containers and networks stop discovery before probing',()=>{
 let f=fixture();f.containers[0].Config.Labels['io.crucible.sandbox']='another';assert.throws(()=>normalizeInventory(f.containers,f.networks,id,project,f.application),error=>error.code==='OWNERSHIP_CONFLICT');
 f=fixture();f.networks[0].Labels['com.docker.compose.project']='another';assert.throws(()=>normalizeInventory(f.containers,f.networks,id,project,f.application),/ownership/);
 f=fixture();f.containers[0].NetworkSettings.Networks.outside={NetworkID:'host-network',IPAddress:'192.168.1.1'};assert.throws(()=>normalizeInventory(f.containers,f.networks,id,project,f.application),/outside this experiment/);
});
test('scoped probe planning excludes host, management and non-private destinations',()=>{
 const i=inventory(),plan=buildProbePlan(i,{service:'uploaded-application'});const targets=plan.jobs.flatMap(job=>job.targets);
 assert.ok(targets.length);assert.ok(targets.every(t=>privateIPv4(t.address)&&t.assetId!=='ingress-application-1881'));
 assert.ok(!targets.some(t=>t.address.startsWith('172.23.')));assert.ok(plan.jobs.every(j=>j.targets.length<=96));
 for(const ip of ['127.0.0.1','0.0.0.0','8.8.8.8','169.254.1.1','::1','172.32.1.1'])assert.equal(privateIPv4(ip),false);
 assert.equal(inSubnet('172.20.0.2','172.20.0.0/24'),true);assert.equal(inSubnet('172.21.0.2','172.20.0.0/24'),false);
});
test('configured paths, successful probes and observed sockets remain distinct evidence',()=>{
 const i=inventory(),plan=buildProbePlan(i,{service:'uploaded-application'});
 const target=plan.jobs.find(j=>j.originId==='uploaded-application').targets.find(t=>t.assetId==='modbus-conduit'&&t.port===502);
 const result={originId:'uploaded-application',capturedAt:new Date().toISOString(),connections:[],observations:[{...target,state:'open',checkedAt:new Date().toISOString(),protocol:{name:'Modbus/TCP',evidence:'Holding-register read response'}}]};
 const snapshot=buildDiscoverySnapshot({id,runId:randomUUID(),startedAt:new Date().toISOString(),inventory:i,plan,results:[result],application:{service:'uploaded-application'}});
 assert.equal(snapshot.links.find(l=>l.source==='modbus-conduit'&&l.target==='plc').status,'configured');
 assert.equal(snapshot.links.find(l=>l.source==='uploaded-application').status,'probe_confirmed');assert.equal(snapshot.observedConnections.length,0);
 result.connections=[{address:target.address,port:502},{address:target.address,port:53001}];
 const observed=buildDiscoverySnapshot({id,runId:randomUUID(),inventory:i,plan,results:[result],application:{service:'uploaded-application'}});
 assert.equal(observed.observedConnections.length,1);assert.equal(observed.links.find(l=>l.source==='uploaded-application').status,'observed_connection');
});
test('a refused port is not converted into a protocol, observed connection or allowed path',()=>{
 const i=inventory(),plan=buildProbePlan(i,{service:'uploaded-application'}),target=plan.jobs[0].targets[0];
 const snapshot=buildDiscoverySnapshot({id,runId:randomUUID(),inventory:i,plan,results:[{originId:'uploaded-application',observations:[{...target,state:'closed',code:'ECONNREFUSED'}],connections:[]}],application:{service:'uploaded-application'}});
 assert.equal(snapshot.summary.confirmedEndpoints,0);assert.equal(snapshot.summary.reachablePaths,0);assert.ok(snapshot.links.every(l=>l.status==='configured'));
});
async function storage(t){const root=await mkdtemp(path.join(os.tmpdir(),'crucible-discovery-test-'));t.after(()=>rm(root,{recursive:true,force:true}));const model=new SandboxModel(path.join(root,'sandboxes'));await model.create({id,name:'Discovery test',files:[],environment:'ics',deploymentMode:'fixed-industrial',application:{service:'uploaded-application',port:1881}},new Map());return {root,model,store:new DiscoveryModel(model)};}
const minimal=()=>({schemaVersion:1,sandboxId:id,runId:randomUUID(),capturedAt:new Date().toISOString(),assets:[],links:[],summary:{assets:0},status:'complete',inventoryFingerprint:'first'});
test('immutable discovery snapshots survive a new store and list as history',async t=>{
 const {model,store}=await storage(t);const a=minimal();await store.save(id,a);assert.equal((await new DiscoveryModel(model).latest(id)).runId,a.runId);
 await assert.rejects(store.save(id,a),error=>error.code==='DISCOVERY_CONFLICT');
 const b={...minimal(),capturedAt:new Date(Date.now()+1000).toISOString()};await store.save(id,b);assert.equal((await store.latest(id)).runId,b.runId);assert.equal((await store.history(id)).length,2);
});
test('saved pointers cannot traverse out of discovery storage or expose unrelated data',async t=>{
 const {store,model}=await storage(t);await store.save(id,minimal());const dir=await store.directory(id);
 await writeFile(path.join(dir,'latest.json'),JSON.stringify({runId:'../../outside'}));await assert.rejects(store.latest(id),error=>error.code==='DISCOVERY_UNREADABLE');
 await assert.rejects(store.latest('../outside'),/identifier/);assert.ok((await model.findById(id)).name);
});
test('topology results are marked stale after runtime changes or unavailable runtime inspection',async t=>{
 const {model}=await storage(t);const runtime=new SandboxRuntimeService(model);const service=new DiscoveryService(model,runtime);const snapshot=minimal();await service.store.save(id,snapshot);
 service.inventory=async()=>({fingerprint:'different'});assert.equal((await service.latest(id)).isStale,true);
 service.inventory=async()=>{throw Error('Docker unavailable');};assert.equal((await service.latest(id)).staleReason,'runtime_unavailable');
});
test('discovery and stop use the same lifecycle queue',async t=>{
 const {model}=await storage(t);const runtime=new SandboxRuntimeService(model);runtime.recordEvent=async()=>{};const service=new DiscoveryService(model,runtime);service.inventory=async()=>inventory();service.store.save=async()=>{};
 let release,entered;const started=new Promise(resolve=>entered=resolve);let first=true,stopped=false;
 runtime.docker=async(args)=>{if(first){first=false;entered();await new Promise(resolve=>release=resolve);}if(args[0]==='image')return {stdout:'sha256:test'};return {stdout:JSON.stringify({originId:JSON.parse(args[args.indexOf('-e')+1].slice('CRUCIBLE_DISCOVERY_JOB='.length)).originId,observations:[],connections:[]})};};
 const running=service.run(id);await started;const stopping=runtime.operation(id,'stopping',async()=>{stopped=true;});await Promise.resolve();assert.equal(stopped,false);release();await running;await stopping;assert.equal(stopped,true);
});
test('discovery HTTP rejects user-supplied targets and invalid IDs without invoking a scan',async t=>{
 const {root}=await storage(t);const {app,service}=await createBackend({sandboxRoot:path.join(root,'sandboxes')});let invoked=false;service.discovery.run=async()=>{invoked=true;throw Error('Should not scan');};
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(resolve=>server.close(resolve)));const base='http://127.0.0.1:'+server.address().port;
 const response=await fetch(base+'/api/sandboxes/'+id+'/discovery',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({targets:['host.docker.internal']})});assert.equal(response.status,400);assert.equal(invoked,false);
 const invalid=await fetch(base+'/api/sandboxes/not-an-id/discovery/latest');assert.equal(invalid.status,400);
});

