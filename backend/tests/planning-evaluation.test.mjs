import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {evaluateSavedPlan,proseReviewFlags,objectiveReviewFlags,evaluateObjectivePreflight,summarizeEvaluations} from '../services/planning-evaluation.mjs';
import {contextHash} from '../services/planning-context.mjs';
const saved=JSON.parse(await readFile(new URL('../../docs/source-verification-evidence/recovery-v4/live/plan.json',import.meta.url)));
const knownClaim=JSON.parse(await readFile(new URL('../../docs/planning-workflow-evidence/live/plan.json',import.meta.url)));
const fixture=JSON.parse(await readFile(new URL('../../docs/phase4-joern-evidence/knowledge.json',import.meta.url)));
const copy=()=>structuredClone(saved);
test('a real accepted saved plan passes recorded checks without establishing factual accuracy or current deployment',()=>{
 const p=copy(),before=JSON.stringify(p),e=evaluateSavedPlan(p);assert.equal(e.automatedStatus,'passed');assert.equal(e.humanReview.status,'pending');assert.ok(e.limitations.some(s=>s.includes('not factual accuracy')));assert.equal(JSON.stringify(p),before);assert.ok(e.stepEvidence.every(s=>s.sources.length));
});
test('the real unsupported vulnerability assertion is flagged even though structural validation passes',()=>{
 const e=evaluateSavedPlan(knownClaim);assert.equal(e.automatedStatus,'passed');assert.ok(e.reviewFlags.some(f=>f.code==='assertive_security_claim'&&f.excerpt.includes('known vulnerability exists')));assert.equal(e.humanReview.status,'pending');
});
test('conditional or negated security claims are not treated as affirmative phrase matches',()=>{
 for(const text of ['Determine whether a vulnerability exists.','Do not assume a known vulnerability exists.','No known vulnerability exists.','A vulnerability may be present.'])assert.equal(proseReviewFlags({overview:text}).length,0);
 assert.ok(proseReviewFlags({overview:'The target is vulnerable.'}).length);
});
test('phrase checks are applied across title, overview, limitations and both step text fields',()=>{
 const p={title:'A known vulnerability exists',overview:'The system is vulnerable',limitations:['A vulnerability is present'],steps:[{id:'s1',rationale:'Write access is available',expectedEvidence:'Unauthorized access is confirmed'}]};assert.equal(proseReviewFlags(p).filter(f=>f.code==='assertive_security_claim').length,5);
});
test('context tampering and forged saved metadata are separate audit failures',()=>{
 let p=copy();p.context.assets[0].role='changed';assert.ok(evaluateSavedPlan(p).checks.some(c=>c.id==='context_checksum'&&!c.passed));
 for(const field of ['prerequisites','sourceIds','affectedAssetIds']){p=copy();p.steps[0][field]=[];assert.equal(evaluateSavedPlan(p).automatedStatus,'failed',field);}
 p=copy();p.steps[0].targetAssetId='foreign';assert.equal(evaluateSavedPlan(p).automatedStatus,'failed');
});
test('invalid dependency ordering, execution approval and provider token overflow fail audits',()=>{
 const mutations=[p=>{p.steps[0].dependsOn=['s6'];},p=>{p.validation.executionApproved=true;},p=>{p.boundaries.toolsAvailable=['execute'];},p=>{p.provider.promptEvalCount=8000;},p=>{p.provider.modelContextWindow=100000;},p=>{p.provider.promptVersion='unknown';},p=>{p.provider.modelDigest='unknown';},p=>{p.request.originAssetId='other';}];for(const mutate of mutations){const p=copy();mutate(p);assert.equal(evaluateSavedPlan(p).automatedStatus,'failed');}
});
test('even with a recomputed context checksum, a missing direct path cannot support active candidates',()=>{
 const p=copy();const active=p.steps.find(s=>s.action==='assess_read_access');assert.ok(active);p.context.knownReachablePaths=[];p.contextHash=contextHash(p.context);assert.ok(evaluateSavedPlan(p).checks.some(c=>c.id==='candidate_scope_paths_permissions_dependencies'&&!c.passed));
});
test('missing graph endpoints and mismatched source identities fail citation checks',()=>{
 for(const mutate of [p=>{p.context.codeContext.graphEvidence.nodes=[];},p=>{p.context.codeContext.runtimeVerification='unavailable';},p=>{p.context.codeContext.engine.sourceId='wrong';}]){const p=copy();mutate(p);assert.ok(evaluateSavedPlan(p).checks.some(c=>c.id==='source_citations'&&!c.passed));}
});
test('all three historical objective preflights fit and are explicitly not live inference',()=>{
 const rows=evaluateObjectivePreflight(fixture);assert.equal(rows.length,3);assert.ok(rows.every(r=>r.status==='passed'&&!r.liveInference&&r.contextBytes<=17400));
});
test('objective coverage exposes missing resilience runs without reporting an accuracy percentage',()=>{
 const summary=summarizeEvaluations([evaluateSavedPlan(saved),evaluateSavedPlan(knownClaim)],[{status:'failed'}]);assert.equal(summary.failedAttempts,1);assert.equal(summary.qualityAccuracy,'not_measured');assert.equal(summary.humanReviewed,0);assert.equal(summary.objectives.find(o=>o.objective==='communication_resilience').coverage,'not_evaluated');
});
test('malformed saved data produces failed checks instead of crashing the evaluator',()=>{
 for(const p of [null,{}, {steps:'bad',context:{},provider:{}}]){const e=evaluateSavedPlan(p);assert.equal(e.automatedStatus,'failed');}
});

 test("malformed nested step and condition rows remain reportable failures",()=>{for(const row of [null,42,"invalid",[]]){const p=copy();p.steps.push(row);p.context.securityContext.push(null);assert.equal(evaluateSavedPlan(p).automatedStatus,"failed");}});

 test('resilience review separates candidate-reduction gaps from model selection gaps',()=>{
 const p={request:{objective:'communication_resilience'},context:{links:[{id:'link'}],candidates:[]},steps:[]};assert.equal(objectiveReviewFlags(p)[0].code,'objective_candidate_gap');
 p.context.candidates=[{action:'review_link_dependency'}];assert.equal(objectiveReviewFlags(p)[0].code,'objective_selection_gap');p.steps=[{action:'review_link_dependency'}];assert.deepEqual(objectiveReviewFlags(p),[]);
 });
