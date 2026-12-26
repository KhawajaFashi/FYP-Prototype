import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {buildPlanningContext,validatePlanningRequest} from '../services/planning-context.mjs';
import {buildDetailedContext,validateDetailedPlan,detailHash,DETAIL_VERSION} from '../services/planning-detailed.mjs';
import {PlanningService} from '../services/planning.service.mjs';
import {withContractSelection} from './fixtures/detailed-plan.mjs';
import {evaluateSavedPlan} from '../services/planning-evaluation.mjs';
const fixture=()=>JSON.parse(readFileSync(new URL('../../docs/phase4-joern-evidence/knowledge.json',import.meta.url)));
function setup(extra={}){const k=fixture(),r={objective:'attack_surface',originAssetId:'uploaded-application',allowStateChangeProposals:false,allowDisruptionProposals:false,targetAssetIds:k.assets.filter(a=>!a.management&&a.state==='running').map(a=>a.id),...extra},{context}=buildPlanningContext(k,r),d=buildDetailedContext(k,context);return {k,r,context,d};}
function response(d){const o=d.operations[0];return withContractSelection({title:'Bounded application security test',summary:'Compare access behavior with documented policy and preserve the baseline.',tests:[{candidateId:o.candidateId,title:'Verify intended access',question:'Does the supported operation enforce intended access policy?',identity:'Use only identities or origins defined by the reviewed policy.',preconditions:['Establish access policy and confirm test identity.'],procedure:o.requiredActions.map(action=>({action,instruction:'Perform '+action+' using only supplied operation bounds; record fillDemand and level observations.',evidenceRefs:[o.evidenceRefs[0]]})),pass:'Behavior agrees with the explicit permitted and restricted access policy.',fail:'A repeatable prohibited result occurs despite verified identity, policy and mapping.',inconclusive:'Policy, mapping, identity or independent observations are unavailable.',evidenceToCollect:['Retain request, response, identity and independent process observations.'],stopConditions:['Stop if readback is stale or an unexpected actuator changes.'],recovery:['Verify the process baseline; restore approved fixture if needed.'],rationale:'The recorded operation requires an effective access-policy assessment.'}],limitations:['Conditional procedure only; no tests executed.']},d);}
test('focused evidence selects verified FUXA read operation and binds the parent snapshot',()=>{
 const {context,d}=setup();assert.ok(d);assert.equal(d.parentContextHash,detailHash(context));assert.equal(d.operations[0].operation.route,'/api/getTagValue');assert.equal(d.operations[0].operation.tag,'level');assert.ok(d.facts.some(f=>f.kind==='source_location'&&f.fileHash));assert.ok(Buffer.byteLength(JSON.stringify(d))<=13500);assert.equal(d.policy.status,'unknown');
});
test('read-only requests cannot acquire write or interruption instructions',()=>{
 for(const objective of ['attack_surface','control_authorization','communication_resilience']){const {d}=setup({objective});assert.ok(d);assert.ok(d.operations.every(o=>!o.operation.writeAllowed&&!o.requiredActions.includes('interrupt_link')));const raw=response(d);raw.tests[0].procedure[2].action='send_bounded_write';assert.throws(()=>validateDetailedPlan(raw,d),/unsupported procedure/);}
});
test('FUXA control proposals retain affected assets and explicit bounds',()=>{
 const {context,d}=setup({objective:'control_authorization',allowStateChangeProposals:true});assert.equal(d.operations[0].operation.route,'/api/setTagValue');assert.equal(d.operations[0].operation.maximumCommands,3);assert.ok(d.operations[0].affectedAssetIds.includes('tank-process'));assert.ok(context.candidates.some(c=>c.action==='propose_application_control_test'));
});
test('missing scope or unverified source cannot become application-control evidence',()=>{
 const {k,r}=setup({objective:'control_authorization',allowStateChangeProposals:true});r.targetAssetIds=r.targetAssetIds.filter(id=>id!=='tank-process');const c=buildPlanningContext(k,r).context;assert.ok(!c.candidates.some(c=>c.action==='propose_application_control_test'));k.codeContext.runtime.fileVerification='unknown';assert.equal(buildDetailedContext(k,c),null);
});
test('validation requires procedure actions, valid citations and distinct outcomes',()=>{
 const {d}=setup(),raw=response(d);assert.equal(validateDetailedPlan(raw,d).tests[0].executionApproved,false);
 for(const mutate of [r=>r.tests[0].procedure.pop(),r=>r.tests[0].procedure[0].evidenceRefs=['e99'],r=>r.tests[0].candidateId='c99',r=>r.tests[0].recovery=[],r=>r.tests[0].fail=r.tests[0].pass,r=>r.tests[0].procedure.reverse(),r=>r.tests[0].title='confirmed vulnerability']){const altered=structuredClone(raw);mutate(altered);assert.throws(()=>validateDetailedPlan(altered,d),e=>e.code==='PLAN_REJECTED');}
});
test('interruption requires bounded restoration and remains unapproved',()=>{
 const {d}=setup({objective:'communication_resilience',allowDisruptionProposals:true});assert.equal(d.operations[0].operation.maximumInterruptionSeconds,3);const raw=response(d);assert.equal(validateDetailedPlan(raw,d).tests[0].readiness,'blocked_pending_prerequisites');raw.tests[0].procedure=raw.tests[0].procedure.filter(p=>p.action!=='restore_link');assert.throws(()=>validateDetailedPlan(raw,d),/omits required/);
});
test('unknown policy and server errors cannot be promoted into security outcomes',()=>{
 const {d}=setup();delete d.contracts.narrativeMode;
 for(const mutate of [r=>r.tests[0].pass='A 5xx response means authorization passed.',r=>r.tests[0].fail='A write without explicit policy evidence indicates a security gap.',r=>r.tests[0].preconditions=['No established FUXA control policy exists.']]){const raw=response(d);mutate(raw);assert.throws(()=>validateDetailedPlan(raw,d),/policy|errors/);}
 assert.ok(d.facts.some(f=>f.kind==='decision_rules'&&f.policyStatus==='unknown'));
});
test('service persists detailed inference with parent binding; audit rejects altered bounds',async()=>{
 const {k,r}=setup();let saved;
 const service={knowledge:{latest:async()=>structuredClone(k)},client:{generate:async input=>({requestId:input.requestId,contextHash:input.contextHash,attackExecution:false,proposal:response(input.context),generator:{provider:'ollama',model:'fixture-local',modelDigest:'a'.repeat(64),responseHash:'b'.repeat(64),promptVersion:DETAIL_VERSION,durationMs:1,promptEvalCount:4000,outputEvalCount:1000,modelContextWindow:8192}})},store:{save:async(_id,report)=>{saved=report;}},runtime:{recordEvent:async()=>{}}};
 const plan=await PlanningService.prototype.generateNow.call(service,k.sandboxId,r);assert.equal(saved.runId,plan.runId);assert.ok(plan.detailedPlanning.tests.length);const audit=evaluateSavedPlan(plan);assert.equal(audit.automatedStatus,'passed',JSON.stringify(audit.checks.filter(c=>!c.passed)));
 const altered=structuredClone(plan);altered.detailedPlanning.tests[0].operation.route='/invented';assert.equal(evaluateSavedPlan(altered).automatedStatus,'failed');
 service.client.generate=async input=>({requestId:input.requestId,contextHash:'0'.repeat(64)});await assert.rejects(PlanningService.prototype.generateNow.call(service,k.sandboxId,r),/does not match/);assert.equal(saved.runId,plan.runId);
});
test('effective model input is persisted byte-for-byte and altered input hashes reject before saving',async()=>{
 const {k,r}=setup({objective:'control_authorization',allowStateChangeProposals:true});let saved;const modelInput='Fixture-only effective input\nshared V and B/V/B comparisons',inputHash=createHash('sha256').update(modelInput).digest('hex');
 const answer=input=>({requestId:input.requestId,contextHash:input.contextHash,attackExecution:false,proposal:response(input.context),modelInput,generator:{provider:'ollama',model:'fixture-local',modelDigest:'a'.repeat(64),responseHash:'b'.repeat(64),promptVersion:DETAIL_VERSION,durationMs:1,promptEvalCount:4000,outputEvalCount:1000,modelContextWindow:8192,modelInputHash:inputHash}});
 const service={knowledge:{latest:async()=>structuredClone(k)},client:{generate:async input=>answer(input)},store:{save:async(_id,report)=>{saved=report;}},runtime:{recordEvent:async()=>{}}};
 const plan=await PlanningService.prototype.generateNow.call(service,k.sandboxId,r);assert.equal(saved.detailedPlanning.modelInput,modelInput);assert.equal(evaluateSavedPlan(plan).automatedStatus,'passed');
 const altered=structuredClone(plan);altered.detailedPlanning.modelInput+=' altered';assert.equal(evaluateSavedPlan(altered).automatedStatus,'failed');
 service.client.generate=async input=>({...answer(input),modelInput:modelInput+' altered'});await assert.rejects(PlanningService.prototype.generateNow.call(service,k.sandboxId,r),/Effective model input/);assert.equal(saved.runId,plan.runId);
});
