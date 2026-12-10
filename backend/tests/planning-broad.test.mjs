import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {buildPlanningContext} from '../services/planning-context.mjs';import {validateGeneratedPlan} from '../services/planning-validator.mjs';
const fixture=JSON.parse(await readFile(new URL('../../docs/phase4-joern-evidence/knowledge.json',import.meta.url)));
test('recorded six-asset FUXA scope fits every objective without increasing the model window',()=>{
 for(const objective of ['attack_surface','control_authorization','communication_resilience']){
  const k=structuredClone(fixture),request={objective,originAssetId:'uploaded-application',targetAssetIds:k.assets.filter(a=>!a.management&&a.state==='running').map(a=>a.id)};const {context:c}=buildPlanningContext(k,request);
  assert.ok(c.contextReduction.measurement.bytes<=17400);assert.equal(c.contextReduction.measurement.bytes,Buffer.byteLength(JSON.stringify(c)));assert.equal(c.request.targetAssetIds.length,6);assert.equal(c.codeContext.engine.name,'Joern');
  assert.deepEqual(c.excludedKnowledge.map(r=>r.recordId).sort(),k.results.filter(r=>r.status==='not_applicable').map(r=>r.recordId).sort());assert.ok(!c.knownReachablePaths.some(p=>p.source==='uploaded-application'&&p.target==='plc'));
  if(objective!=='communication_resilience')assert.ok(c.securityContext.some(r=>r.conflict));
  for(const candidate of c.candidates){const v=validateGeneratedPlan({title:'Proposal',summary:'Review scoped evidence.',steps:[{id:'s1',candidateId:candidate.id,dependsOn:[],rationale:'Review recorded facts and unknown conditions.',expectedEvidence:'Verified or unresolved prerequisites.'}],limitations:[]},c);assert.equal(v.steps[0].originAssetId,request.originAssetId);assert.equal(v.validation.executionApproved,false);}
  for(const a of c.assets)for(const sw of a.software){const value=sw.ref?c.softwareDefinitions[sw.ref]:sw;assert.ok(value.name&&value.version&&value.source);}
 }
});
test('broad attack-surface prompt retains every relevant unknown condition and the publisher conflict',()=>{
 const {context:c}=buildPlanningContext(fixture,{objective:'attack_surface',originAssetId:'uploaded-application',targetAssetIds:fixture.assets.filter(a=>!a.management&&a.state==='running').map(a=>a.id)});
 const unknown=rows=>[...new Set(rows.flatMap(r=>r.conditions.filter(x=>x.status==='unknown').map(x=>r.recordId+'|'+x.label)))].sort();assert.deepEqual(unknown(c.securityContext),unknown(fixture.results.filter(r=>r.status!=='not_applicable')));assert.ok(c.contextReduction.omitted.codePathIds.includes('native_control'));
});

 test('resilience context reduction retains scoped link reviews ahead of generic reads',()=>{
 const k=structuredClone(fixture),request={objective:'communication_resilience',originAssetId:'uploaded-application',targetAssetIds:k.assets.filter(a=>!a.management&&a.state==='running').map(a=>a.id)};
 const {context:c}=buildPlanningContext(k,request);const expected=k.links.filter(l=>l.industrialPath&&request.targetAssetIds.includes(l.source)&&request.targetAssetIds.includes(l.target));
 assert.ok(expected.length);for(const link of expected)assert.ok(c.candidates.some(v=>v.action==='review_link_dependency'&&v.linkId===link.id),link.id);
 assert.ok(c.contextReduction.measurement.bytes<=17400);assert.ok(!c.knownReachablePaths.some(p=>p.source==='uploaded-application'&&p.target==='plc'));assert.ok(c.candidates.every(v=>!v.impact.endsWith('_proposal')));
 });
