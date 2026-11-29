import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {loadApplicationSource} from '../services/application-analysis.service.mjs';
import {projectJoernGraph} from '../services/joern-graph.mjs';
import {focusedPaths} from '../services/application-graph.mjs';
import {joernPlanningEvidence} from '../services/planning-code-evidence.mjs';
import {buildPlanningContext} from '../services/planning-context.mjs';
import {validateGeneratedPlan} from '../services/planning-validator.mjs';
const source=await loadApplicationSource({findById:async()=>({files:[]}),readContents:async()=>new Map()},'test');
const facts=JSON.parse(await readFile(new URL('./fixtures/joern-fuxa.json',import.meta.url)));
const graph=projectJoernGraph(facts,source.files,source.identity);
const analysis={graph,paths:focusedPaths(graph),source:source.identity};
const request={objective:'control_authorization',originAssetId:'uploaded-application',targetAssetIds:['uploaded-application','plc']};
function knowledge(){return {reportType:'security_knowledge',runId:'knowledge',discovery:{runId:'discovery',status:'complete'},catalog:{hash:'catalog'},assets:['uploaded-application','plc'].map(id=>({id,state:'running',interfaces:[],software:{entries:[]},endpoints:[]})),links:[],sources:[],results:[{id:'dependency',recordId:'ICS-COMMUNICATION-DEPENDENCY',assetId:'plc',status:'potentially_relevant',sourceIds:[],conditions:[{label:'Interruption capability',status:'unknown'}],reasons:['Unknown actor capability']},{id:'conflict',recordId:'vendor-conflict',assetId:'uploaded-application',status:'insufficient_information',sourceIds:[],conditions:[{label:'Effective actor permission',status:'unknown'}],upstream:{versionNote:'Conflicting publisher versions'},reasons:['Unresolved']}],codeContext:{available:true,isStale:false,engine:{name:'Joern',version:'4.0.702',sourceId:source.identity.id},sourceId:source.identity.id,source:source.identity,analysisRunId:'analysis',catalogHash:'catalog',discoveryRunId:'discovery',runtime:{fileVerification:'exact'},configuration:{settingsFacts:{},qualification:'Declarations are not effective permission'},coverage:graph.coverage,paths:analysis.paths,graphEvidence:joernPlanningEvidence(analysis),correlations:[],snippets:[]}};}
const rehash=e=>{const {sha256,...body}=e;e.sha256=createHash('sha256').update(JSON.stringify(body)).digest('hex');};
test('all objectives retrieve actual Joern witnesses, node IDs and source identity with explicit omissions',()=>{
 for(const objective of ['attack_surface','control_authorization','communication_resilience']){
  const k=knowledge(),{context}=buildPlanningContext(k,{...request,objective}),g=context.codeContext.graphEvidence;
  assert.equal(context.codeContext.engine.name,'Joern');assert.ok(g.edges.length>0);assert.ok(g.omittedEdges>0);assert.ok(context.codeContext.paths.every(p=>p.steps.every(s=>s.cpgNodeId)));
  for(const e of g.edges)assert.deepEqual(e.joernEvidence,graph.edges.find(x=>x.id===e.id).joernEvidence);
  if(objective!=='communication_resilience')assert.ok(context.securityContext.some(r=>r.conflict));assert.equal(context.securityContext[0].conditions[0].status,'unknown');assert.equal(context.knownReachablePaths.length,0);assert.ok(!context.candidates.some(c=>c.action==='assess_read_access'));assert.match(g.qualification,/not runtime execution/);
 }
});
test('missing, stale or foreign Joern evidence is rejected before inference',()=>{
 for(const mutate of [k=>delete k.codeContext.graphEvidence,k=>k.codeContext.engine.sourceId='foreign',k=>k.codeContext.isStale=true,k=>k.codeContext.graphEvidence.nodes[0].provenance.fileHash='foreign',k=>k.codeContext.graphEvidence.edges[0].target='invented']){
  const k=knowledge();mutate(k);assert.throws(()=>buildPlanningContext(k,request),e=>e.code==='PLANNING_CODE_UNAVAILABLE');
 }
});
test('recomputed evidence checksums cannot hide broken source hashes or CPG witnesses',()=>{
 for(const mutate of [g=>g.nodes[0].provenance.fileHash='wrong',g=>g.edges[0].joernEvidence={type:'CALL',source:'invented',target:'invented'},g=>g.edges[0].joernEvidence={type:'AST',path:['invented']},g=>g.edges[0].joernEvidence={type:'REF',target:'invented',astAncestor:'invented'}]){
  const k=knowledge();mutate(k.codeContext.graphEvidence);rehash(k.codeContext.graphEvidence);assert.throws(()=>buildPlanningContext(k,request),e=>e.code==='PLANNING_CODE_UNAVAILABLE');
 }
});
test('Joern structure and configured controls cannot grant actor permissions or transitive access',()=>{
 const {context}=buildPlanningContext(knowledge(),{...request,allowStateChangeProposals:true});assert.ok(!context.candidates.some(c=>c.action==='propose_parameter_test'));assert.ok(context.codeContext.unresolved.includes('Effective actor identity and authorization'));assert.match(context.codeContext.pathInterpretation,/not a proven complete call chain/);
});
test('findings disguised in title, summary or limitations are rejected',()=>{
 const {context}=buildPlanningContext(knowledge(),request);const raw={title:'Review',summary:'Review evidence',steps:[{id:'s1',candidateId:context.candidates[0].id,dependsOn:[],rationale:'Review unknown permissions.',expectedEvidence:'Recorded verified and unknown conditions.'}],limitations:[]};
 for(const field of ['title','summary','limitations']){const p=structuredClone(raw);p[field]=field==='limitations'?['Attack succeeded']: 'Confirmed vulnerability';assert.throws(()=>validateGeneratedPlan(p,context),e=>e.code==='PLAN_REJECTED');}
});

test('an assumed origin remains described when it is not itself a permitted target',()=>{
 const {context}=buildPlanningContext(knowledge(),{...request,objective:'attack_surface',targetAssetIds:['plc']});assert.ok(context.assets.some(a=>a.id==='uploaded-application'));assert.ok(context.candidates.every(c=>c.targetAssetId==='plc'));
});
