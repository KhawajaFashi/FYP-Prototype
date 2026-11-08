import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {loadKnowledgeCatalog,validateCatalog} from '../services/knowledge-catalog.mjs';
import {matchSecurityKnowledge,versionInRange} from '../services/knowledge-matcher.mjs';
import {KnowledgeModel} from '../models/knowledge.model.mjs';
import {DiscoveryModel} from '../models/discovery.model.mjs';
import {SandboxModel} from '../models/sandbox.model.mjs';
import {KnowledgeService} from '../services/knowledge.service.mjs';
import {SandboxRuntimeService} from '../services/sandbox-runtime.service.mjs';
import {createBackend} from '../app.mjs';

const catalog=await loadKnowledgeCatalog();
const id='11111111-1111-4111-8111-111111111111';
const asset=(id,port,name)=>({id,service:id,name:id,state:'running',management:false,interfaces:[],declaredPorts:[port],endpoints:[{id:id+':'+port,address:'172.20.0.2',port,protocol:{name,evidence:'Read-only response',...(name==='Modbus/TCP'?{functionCode:3}:{})}}],software:{entries:[]}});
function snapshot(version='1.3.6-3032'){
 const app=asset('uploaded-application',1881,'HTTP');
 app.software.entries=[{name:'FUXA',packageName:'fuxa-server',version,kind:'application',source:'installed_package_metadata',evidence:'/usr/src/app/FUXA/server/package.json'}];
 return {schemaVersion:1,sandboxId:id,runId:randomUUID(),capturedAt:new Date().toISOString(),status:'complete',inventoryFingerprint:'test-fingerprint',isStale:false,scope:{applicationService:app.id},assets:[app,asset('plc',502,'Modbus/TCP')],networks:[],links:[{id:'app>plc:502',source:app.id,target:'plc',port:502,protocol:'Modbus/TCP',industrialPath:true,evidence:[{kind:'probe',origin:app.id}],status:'probe_confirmed'}],observations:[{originId:'plc',assetId:app.id,state:'open',port:1881,address:'172.20.0.2',protocol:{name:'HTTP'}}]};
}
const match=s=>matchSecurityKnowledge(s,catalog,{runId:randomUUID()});
const record=(r,id)=>r.results.find(x=>x.recordId===id);
const scheduler=r=>record(r,'FUXA-SCHEDULER-25939');

test('reviewed catalog has valid primary sources, stable identity and no executable records',()=>{
 assert.equal(catalog.records.length,32);assert.equal(catalog.sources.length,32);assert.match(catalog.hash,/^[a-f0-9]{64}$/);assert.equal(validateCatalog(catalog),catalog);
 const changed=structuredClone(catalog);changed.sources[0].url='http://localhost/secrets';assert.throws(()=>validateCatalog(changed),/source/);
});
test('catalog rejects duplicate records, missing provenance and executable instructions',()=>{
 let c=structuredClone(catalog);c.records.push(c.records[0]);assert.throws(()=>validateCatalog(c),/record/);
 c=structuredClone(catalog);c.records[0].sourceIds=['invented'];assert.throws(()=>validateCatalog(c),/record/);
 c=structuredClone(catalog);c.records[0].command='anything';assert.throws(()=>validateCatalog(c),/Executable/);
});
test('affected-version matching honors lower and upper boundaries',()=>{
 const range={minInclusive:'1.2.8',maxExclusive:'1.2.11'};
 for(const v of ['1.2.8','1.2.9','1.2.10','1.2.10+build.1'])assert.equal(versionInRange(v,range),true,v);
 for(const v of ['1.2.7','1.2.11','1.3.6-3032'])assert.equal(versionInRange(v,range),false,v);
});
test('ambiguous version suffixes and malformed versions remain unknown at boundaries',()=>{
 for(const v of [null,'latest','1.2','01.2.9','1.2.11-rc.1'])assert.equal(versionInRange(v,{maxExclusive:'1.2.11'}),null,String(v));
 assert.equal(versionInRange('1.3.0-123',{equal:'1.3.0'}),null);assert.equal(versionInRange('1.3.0',{equal:'1.3.0'}),true);assert.equal(versionInRange('1.3.1',{equal:'1.3.0'}),false);
});
test('current prepared FUXA excludes both older advisories without claiming the app is secure',()=>{
 const report=match(snapshot());assert.equal(scheduler(report).status,'not_applicable');assert.equal(record(report,'FUXA-SCRIPT-TEST-MODE').status,'not_applicable');
 assert.equal(report.summary.confirmedVulnerabilities,0);assert.ok(report.limitations.some(s=>s.includes('clean bill')));
});
test('an affected version produces a candidate with unknown actor access, never a confirmed vulnerability',()=>{
 const result=scheduler(match(snapshot('1.2.9')));assert.equal(result.status,'potentially_relevant');assert.equal(result.vulnerabilityConfirmed,false);
 assert.equal(result.conditions.find(c=>c.id==='affected_version').status,'supported');assert.equal(result.conditions.find(c=>c.id==='attacker_access').status,'unknown');
});
test('exact-version advisory retains unverified configuration prerequisites',()=>{
 const result=record(match(snapshot('1.3.0')),'FUXA-SCRIPT-TEST-MODE');assert.equal(result.status,'potentially_relevant');
 for(const id of ['security_enabled','accessible_script'])assert.equal(result.conditions.find(c=>c.id===id).status,'unknown');
});
test('missing or conflicting installed versions do not become a confident match or exclusion',()=>{
 assert.equal(scheduler(match(snapshot(null))).status,'insufficient_information');
 const s=snapshot();s.assets[0].software.entries.push({...s.assets[0].software.entries[0],version:'1.2.9'});assert.equal(scheduler(match(s)).status,'insufficient_information');
});
test('HTTP banners, image tags and runtime versions cannot substitute for installed FUXA identity',()=>{
 for(const entry of [{name:'FUXA',version:'1.2.9',kind:'http_component',source:'http_header'},{name:'Node.js',version:'1.2.9',kind:'runtime',source:'runtime_interpreter'}]){
  const s=snapshot();s.assets[0].software.entries=[entry];s.assets[0].image={reference:'fuxa:1.2.9'};assert.equal(scheduler(match(s)).status,'insufficient_information');
 }
});
test('a known unrelated application is not assigned FUXA advisory records',()=>{
 const s=snapshot();s.assets[0].software.entries[0].name='OtherApp';s.assets[0].software.entries[0].packageName='other-app';const result=match(s);
 assert.equal(scheduler(result),undefined);assert.ok(result.unmatchedRecords.some(r=>r.recordId==='FUXA-SCHEDULER-25939'));
});
test('a protocol response supports protocol context but never proves writes or authorization',()=>{
 const report=match(snapshot());assert.equal(record(report,'MODBUS-PROTOCOL-CONTEXT').status,'conditions_verified');
 const technique=record(report,'ICS-MODIFY-PARAMETER');assert.equal(technique.status,'potentially_relevant');
 for(const id of ['write_support','write_authorization','attacker_access'])assert.equal(technique.conditions.find(c=>c.id===id).status,'unknown');
});
test('an open port 502 without a Modbus response is insufficient protocol evidence',()=>{
 const s=snapshot();s.assets[1].endpoints[0].protocol={name:'TCP'};const result=match(s);assert.equal(record(result,'MODBUS-PROTOCOL-CONTEXT').status,'insufficient_information');
});
test('configured-only links remain unverified and no transitive attack path is invented',()=>{
 const s=snapshot();s.links[0].evidence=[{kind:'configuration'}];s.links[0].status='configured';const result=match(s);
 assert.equal(record(result,'ICS-COMMUNICATION-DEPENDENCY').status,'insufficient_information');assert.deepEqual(result.links,s.links);assert.equal(result.attackPaths,undefined);
});
test('stale or partial evidence downgrades verified conditions and retains input qualification',()=>{
 for(const change of [{isStale:true},{status:'partial'}]){
  const report=match({...snapshot(),...change});assert.equal(record(report,'MODBUS-PROTOCOL-CONTEXT').status,'potentially_relevant');assert.ok(report.results.every(r=>r.inputQualification==='historical_or_partial'));
 }
});
test('matching preserves its inputs, source references and explicit phase boundaries',()=>{
 const s=snapshot(),before=JSON.stringify(s),c=JSON.stringify(catalog),report=match(s);
 assert.equal(JSON.stringify(s),before);assert.equal(JSON.stringify(catalog),c);assert.deepEqual(report.boundaries,{aiPlanning:false,attackExecution:false,networkProbing:false,arbitraryTargets:false,exhaustiveVulnerabilityCoverage:false});
 assert.ok(report.results.every(r=>r.sourceIds.every(id=>report.sources.some(s=>s.id===id))));assert.ok(report.results.every(r=>r.assessment==='context_only'&&r.vulnerabilityConfirmed===false));
});
test('malformed snapshots and dangling topology references are rejected',()=>{
 assert.throws(()=>match({assets:[]}),/snapshot/);const s=snapshot();s.links[0].target='outside';assert.throws(()=>match(s),/unresolved/);
});
async function storage(t){
 const root=await mkdtemp(path.join(os.tmpdir(),'crucible-knowledge-test-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const model=new SandboxModel(path.join(root,'sandboxes'));await model.init();await model.create({id,name:'Knowledge test',files:[],environment:'ics',deploymentMode:'fixed-industrial',application:{service:'uploaded-application',port:1881}},new Map());return {root,model};
}
test('knowledge and discovery persist independently without modifying original evidence',async t=>{
 const {model}=await storage(t),d=new DiscoveryModel(model),k=new KnowledgeModel(model),s=snapshot();await d.save(id,s);const report=match(s);await k.save(id,report);
 assert.deepEqual(await d.latest(id),s);assert.equal((await new KnowledgeModel(model).latest(id)).runId,report.runId);assert.equal((await k.history(id)).length,1);
 await assert.rejects(k.save(id,report),e=>e.code==='KNOWLEDGE_CONFLICT');
});
test('knowledge pointers cannot escape the bounded store',async t=>{
 const {model}=await storage(t),k=new KnowledgeModel(model);await k.save(id,match(snapshot()));const directory=await k.directory(id);await writeFile(path.join(directory,'latest.json'),JSON.stringify({runId:'../../private'}));await assert.rejects(k.latest(id),e=>e.code==='KNOWLEDGE_UNREADABLE');
});
test('building knowledge uses saved discovery and never invokes scanning or target commands',async t=>{
 const {model}=await storage(t),runtime=new SandboxRuntimeService(model),s=snapshot();let reads=0;
 runtime.docker=()=>assert.fail('Knowledge must not issue Docker target commands');
 const discovery={latest:async()=>{reads++;return s;},run:()=>assert.fail('Knowledge must not scan')};const service=new KnowledgeService(model,runtime,discovery);
 const report=await service.build(id);assert.equal(reads,1);assert.equal(report.discovery.runId,s.runId);assert.equal(report.isStale,false);
});
test('knowledge freshness tracks newer discovery, stale input and revised catalog without changing saved facts',async t=>{
 const {model}=await storage(t),runtime=new SandboxRuntimeService(model);let s=snapshot();const service=new KnowledgeService(model,runtime,{latest:async()=>s});const initial=await service.build(id);
 s={...s,runId:randomUUID(),isStale:true,staleReason:'runtime_changed'};let report=await service.latest(id);assert.ok(report.staleReasons.includes('newer_discovery'));assert.ok(report.staleReasons.includes('runtime_changed'));assert.equal(report.discovery.runId,initial.discovery.runId);
 service.loadCatalog=async()=>({...catalog,hash:'different',reviewedAt:'2020-01-01'});report=await service.latest(id);assert.ok(report.staleReasons.includes('catalog_changed'));assert.equal(report.sourceReviewOverdue,true);
});
test('knowledge building and reset use the same lifecycle queue',async t=>{
 const {model}=await storage(t),runtime=new SandboxRuntimeService(model);let entered,release,reset=false;
 const started=new Promise(resolve=>entered=resolve);const service=new KnowledgeService(model,runtime,{latest:async()=>{entered();await new Promise(resolve=>release=resolve);return snapshot();}});
 const building=service.build(id);await started;const resetting=runtime.operation(id,'resetting',async()=>{reset=true;});await Promise.resolve();assert.equal(reset,false);release();await building;await resetting;assert.equal(reset,true);
});
test('HTTP API builds from saved facts and rejects custom records, targets, prompts and invalid IDs',async t=>{
 const {root}=await storage(t);const backend=await createBackend({sandboxRoot:path.join(root,'sandboxes')});const s=snapshot();backend.service.discovery.latest=async()=>s;
 const server=backend.app.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(resolve=>server.close(resolve)));const url='http://127.0.0.1:'+server.address().port+'/api/sandboxes/';
 for(const body of [{targets:['outside']},{prompt:'execute this'},{records:[]},[],0,false]){
  const response=await fetch(url+id+'/knowledge',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});assert.equal(response.status,400);
 }
 let response=await fetch(url+id+'/knowledge',{method:'POST'});assert.equal(response.status,200);assert.equal((await response.json()).reportType,'security_knowledge');
 response=await fetch(url+id+'/knowledge/latest?target=external');assert.equal(response.status,400);
 response=await fetch(url+'bad-id/knowledge/latest');assert.equal(response.status,400);
});

