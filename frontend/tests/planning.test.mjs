import test from 'node:test';
import assert from 'node:assert/strict';
import {renderPlan,planGeneratedLabel,renderDetailedTest,renderContractOutcomeRules} from '../src/planning.js';

test('projected outcome view labels authorship and renders the one canonical narrative without rewriting model fields',()=>{
 const t={operation:{kind:'fuxa_tag_read'},contractProjection:{source:'backend_verified_operation_contracts'},narrativeSources:{outcomes:'backend_contract_projection'},pass:'Canonical permitted success and restricted denial.',fail:'Canonical prohibited success.',inconclusive:'Canonical missing evidence.',functionalMismatch:'Separate functional mismatch.',recovery:['Preserve state; no writes.'],evidenceToCollect:['Response'],stopConditions:['Lost observer'],rationale:'Original model rationale'};
 const before=JSON.stringify(t),html=renderDetailedTest(t,'outcomes');assert.match(html,/not AI-authored prose/);assert.match(html,/Canonical permitted success/);assert.match(html,/Separate functional mismatch/);assert.equal(JSON.stringify(t),before);
});

test('readable backend outcome rules keep Modbus separate from HTTP and leave model wording unchanged',()=>{
 const t={operation:{kind:'modbus_read',writeAllowed:false},contractProjection:{source:'backend_verified_operation_contracts'},pass:'Unverified model criterion'};
 const html=renderContractOutcomeRules(t);assert.match(html,/Backend outcome contract/);assert.match(html,/origin policy and independent enforcement evidence/);assert.doesNotMatch(html,/HTTP denial must/);assert.match(html,/process movement is not required/);assert.equal(t.pass,'Unverified model criterion');
 const http=renderContractOutcomeRules({...t,operation:{kind:'fuxa_tag_read'}});assert.match(http,/HTTP denial must be 401 or 403/);
});
test('reference view exposes unresolved advisory evidence separately from AI classifications and escapes it',()=>{
 const t={contract:{evidenceUse:{advisory:'conflicting_applicability'}},securityConditions:[{recordId:'Advisory record',status:'insufficient_information',conflict:'Version conflict <script>bad()</script>'}],evidenceRefs:[]};
 const html=renderDetailedTest(t,'references');assert.match(html,/Backend relevance and unresolved conditions/);assert.match(html,/insufficient_information/);assert.match(html,/conflicting_applicability/);assert.ok(!html.includes('<script>'));assert.match(html,/not a confirmed vulnerability/);
});

test('detailed procedure and outcomes render separately and escape untrusted model text',()=>{
 const t={title:'FUXA tag authorization',question:'Can a restricted identity read level?',identity:'Defined test origin',operation:{route:'/api/getTagValue'},procedure:[{instruction:'<img src=x onerror=bad> Read only the approved level tag.',evidenceRefs:['e01']}],pass:'Policy enforced',fail:'Prohibited read succeeds',inconclusive:'Policy unknown',evidenceToCollect:['Response and identity'],stopConditions:['Stale data'],recovery:['Verify unchanged baseline'],preconditions:['Review policy'],prerequisites:[],evidenceRefs:['e01']};
 const procedure=renderDetailedTest(t),outcomes=renderDetailedTest(t,'outcomes');assert.match(procedure,/Procedure/);assert.match(procedure,/api\/getTagValue/);assert.match(procedure,/&lt;img/);assert.doesNotMatch(procedure,/<img/);for(const label of ['Pass','Fail','Inconclusive','Stop conditions','Recovery'])assert.ok(outcomes.includes(label));
});
const fixture=()=>({title:'Assessment proposal',overview:'Review recorded access conditions.',isStale:false,provider:{model:'local-model',promptVersion:'v1'},request:{originAssetId:'application'},knowledgeRunId:'knowledge',discoveryRunId:'discovery',steps:[{sequence:1,action:'propose_parameter_test',targetAssetId:'plc',readiness:'blocked_pending_prerequisites',rationale:'Check the missing prerequisites.',expectedEvidence:'Verified authorization conditions.',dependsOn:[],prerequisites:['Write permission is unknown'],knowledgeIds:['k1'],sourceIds:['s1'],executionStatus:'not_executed'}],limitations:['No physical impact predicted.'],notes:['Planning only.'],validation:{checks:['scope','direct_reachability']}});
test('plan UI displays blocked proposals and explicitly separates execution',()=>{
 const html=renderPlan(fixture());assert.match(html,/Blocked pending prerequisites/);assert.match(html,/Nothing has been executed/);assert.match(html,/Execution approved: no/);assert.match(html,/Write permission is unknown/);
});
test('model rationale, titles and metadata cannot inject renderer markup',()=>{
 const plan=fixture();plan.title='<script>bad</script>';plan.steps[0].rationale='<img onerror="bad">';plan.provider.model='<iframe>';const html=renderPlan(plan);assert.ok(!html.includes('<script>'));assert.ok(!html.includes('<img'));assert.ok(!html.includes('<iframe>'));assert.match(html,/&lt;script&gt;/);
});
test('saved plans show their generation timestamp without time-based expiry warnings',()=>{
 const plan=fixture();plan.capturedAt='2026-12-08T09:38:00.000Z';plan.isStale=true;const before=planGeneratedLabel(plan),html=renderPlan(plan);assert.ok(html.includes(before));assert.doesNotMatch(html,/outdated|aged during|refresh before/i);assert.match(html,/Knowledge run: knowledge/);assert.match(html,/Assumed test origin/);plan.evidenceQualification={mode:'snapshot_based'};plan.notes.push('Evidence aged during inference. This is snapshot-based.');assert.doesNotMatch(renderPlan(plan),/outdated|aged during|refresh before/i);assert.equal(planGeneratedLabel(plan),before);
});
