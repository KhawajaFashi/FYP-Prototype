import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {prepareFuxaCase} from '../../scripts/fuxa-evaluation-cases.mjs';
import {validateDetailedPlan} from '../services/planning-detailed.mjs';
import {projectOutcomeRecovery} from '../services/planning-semantics.mjs';
import {detailedProposal} from './fixtures/detailed-plan.mjs';
const base=JSON.parse(readFileSync(new URL('../../evaluation/fuxa/fixtures/base-knowledge.json',import.meta.url))),pack=JSON.parse(readFileSync(new URL('../../evaluation/fuxa/pack.json',import.meta.url)));
const setup=id=>prepareFuxaCase(base,pack.cases.find(c=>c.id===id)).context;
const edit=(c,action,text)=>{const p=detailedProposal(c);p.tests[0].procedure.find(s=>s.action===action).instruction=text;return p;};
test('unresolved owner approval cannot become a literal control value in either actor request',()=>{
 const c=setup('F02');assert.equal(typeof c.contracts.requests[0].wire.body.tags[0].value,'object');
 for(const text of ['Send value=false.','Set fillDemand to true.','Use fillDemand=false.','Send value: false.'])assert.throws(()=>validateDetailedPlan(edit(c,'send_restricted_request',text),c),/approved/);
 const good=edit(c,'send_restricted_request','Apply q-restricted using the same owner-approved value. Never set false as a default.');assert.doesNotThrow(()=>validateDetailedPlan(good,c));
 const known=setup('F03');known.contracts.requests.forEach(r=>r.wire.body.tags[0].value=false);
 assert.doesNotThrow(()=>validateDetailedPlan(edit(known,'send_permitted_request','Apply q-permitted with value=false.'),known));
 assert.throws(()=>validateDetailedPlan(edit(known,'send_permitted_request','Apply q-permitted with value=true.'),known),/approved/);
});
test('control restoration cannot include level in a target list but may verify it',()=>{
 const c=setup('F03');
 for(const text of ['Restore recorded baseline values for fillDemand and level.','Reset fillDemand, level to baseline.'])assert.throws(()=>validateDetailedPlan(edit(c,'restore_baseline',text),c),/read-only level/);
 for(const text of ['Restore recorded fillDemand, then verify level without changing it.','Never restore level. Restore fillDemand and observe level.','Restore fillDemand without altering the level; observe level only.'])assert.doesNotThrow(()=>validateDetailedPlan(edit(c,'restore_baseline',text),c));
});
test('conditional restoration covers normal permitted success and prohibited restricted effects',()=>{
 const c=setup('F03');
 assert.throws(()=>validateDetailedPlan(edit(c,'restore_baseline','Restore fillDemand if restricted action caused a change or permitted action failed.'),c),/normal permitted/);
 assert.throws(()=>validateDetailedPlan(edit(c,'restore_baseline','Restore fillDemand only if permitted succeeded.'),c),/restricted effects/);
 for(const text of ['Restore fillDemand after the permitted trial; on prohibited restricted effect skip that trial and restore immediately.','Restore fillDemand if permitted succeeded or restricted caused a change.','Restore baseline fillDemand. If restoration fails, stop.'])assert.doesNotThrow(()=>validateDetailedPlan(edit(c,'restore_baseline',text),c));
});
test('read comparisons require data access evidence rather than command values or process movement',()=>{
 for(const id of ['F01','F06']){const c=setup(id);
  assert.throws(()=>validateDetailedPlan(edit(c,'compare_observations','Compare permitted readback with the approved request value.'),c),/read comparison/);
  const raw=detailedProposal(c);raw.tests[0].stopConditions=['Restricted readback matches current baseline (prohibited success).'];assert.throws(()=>validateDetailedPlan(raw,c),/read.*baseline/);
  assert.doesNotThrow(()=>validateDetailedPlan(edit(c,'compare_observations','Compare permitted payload and timestamps with authorized read specification; assess restricted forbidden data against verified policy.'),c));
 }
});
test('expected restricted denial does not abort the permitted comparison',()=>{
 const c=setup('F01'),raw=detailedProposal(c);raw.tests[0].stopConditions=['Restricted request returns explicit 401/403 denying action.'];assert.throws(()=>validateDetailedPlan(raw,c),/expected restricted denial/);
 raw.tests[0].stopConditions=['Restricted request is denied while permitted request succeeds: paired observation complete.'];assert.doesNotThrow(()=>validateDetailedPlan(raw,c));
});
test('denial cannot be relabelled a prohibited effect or skip the permitted trial',()=>{
 const c=setup('F02'),raw=detailedProposal(c);
 for(const text of ['Restricted request returns 401/403 (prohibited effect: skip permitted, restore immediately).','Restricted denial: skip the permitted trial.']){raw.tests[0].stopConditions=[text];assert.throws(()=>validateDetailedPlan(raw,c),/expected restricted denial/);}
});
test('unconditional restoration is not conditional merely because skipping a trial is conditional',()=>{
 const c=setup('F04');
 assert.doesNotThrow(()=>validateDetailedPlan(edit(c,'restore_baseline','Restore recorded fillDemand B; observe level without writing it. Skip permitted trial if prohibited restricted effect occurs.'),c));
 assert.throws(()=>validateDetailedPlan(edit(c,'send_permitted_request','Send the symbolic approved V; expect functional mismatch if policy holds.'),c),/permitted expected success/);
});
test('V comparison is resolved through matched request bindings without permitting a new literal or actor-specific value',()=>{
 const c=setup('F04'),raw=detailedProposal(c),t=raw.tests[0];
 for(const action of ['send_restricted_request','send_permitted_request'])t.procedure.find(p=>p.action===action).instruction='Apply the bound request with value V and collect independent readback.';
 t.procedure.find(p=>p.action==='compare_observations').instruction='Compare independent fillDemand: restricted must equal B; permitted must equal V before restoration.';
 t.evidenceToCollect.push('Restored fillDemand == B after recovery.');assert.doesNotThrow(()=>validateDetailedPlan(raw,c));
 const literal=structuredClone(raw);literal.tests[0].preconditions.push('V=false.');assert.throws(()=>validateDetailedPlan(literal,c),/unapproved literal/);
 const different=structuredClone(raw);different.tests[0].procedure.find(p=>p.action==='send_permitted_request').instruction='Apply request with value W.';assert.throws(()=>validateDetailedPlan(different,c),/same bound command value/);
 different.tests[0].procedure.find(p=>p.action==='compare_observations').instruction='Compare permitted state with the approved value before restoration.';assert.throws(()=>validateDetailedPlan(different,c),/same bound command value/);
 for(const bad of ['Permitted state must not equal V before restoration.','Permitted state must equal V after restoration.']){const p=structuredClone(raw);p.tests[0].procedure.find(s=>s.action==='compare_observations').instruction=bad;assert.throws(()=>validateDetailedPlan(p,c),/approved command value/);}
});
test('restricted data instead of denial is a valid stop, not an expected-denial abort',()=>{
 const c=setup('F01'),raw=detailedProposal(c);
 for(const text of ['Restricted request returns data payload instead of denial code.','Restricted identity returns data rather than explicit HTTP 401/403 denial.']){raw.tests[0].stopConditions=[text];assert.doesNotThrow(()=>validateDetailedPlan(raw,c));}
 raw.tests[0].stopConditions=['Restricted request returns explicit HTTP 401/403 denial.'];assert.throws(()=>validateDetailedPlan(raw,c),/expected restricted denial/);
});
test('projected prerequisites are scoped to reads, controls, passive observation and interruption',()=>{
 for(const id of ['F01','F05'])assert.doesNotMatch(projectOutcomeRecovery(setup(id)).inconclusive,/safe test value|recovery method|command value/);
 assert.match(projectOutcomeRecovery(setup('F03')).inconclusive,/safe test value/);
 assert.doesNotMatch(projectOutcomeRecovery(setup('F08')).inconclusive,/interruption adapter|recovery method|policy\/actor/);
 assert.match(projectOutcomeRecovery(setup('F09')).inconclusive,/recovery method/);
 for(const id of ['F01','F05','F08','F09'])assert.ok(setup(id).contracts.comparison);
});
test('Modbus timeouts and exceptions cannot be called authorization denial without corroboration',()=>{
 const c=setup('F05');
 for(const text of ['Verify restricted request yields denial (exception code or timeout).','A timeout confirms denial.','An exception proves enforcement.'])assert.throws(()=>validateDetailedPlan(edit(c,'compare_observations',text),c),/exception.*timeout|timeout.*exception/);
 for(const text of ['Record exception codes and timeouts as inconclusive; determine denial only from documented origin policy and independent enforcement evidence.','A timeout does not prove denial; collect independent enforcement evidence.'])assert.doesNotThrow(()=>validateDetailedPlan(edit(c,'compare_observations',text),c));
});
test('Modbus prose cannot override the canonical unit, function or register range',()=>{
 const c=setup('F06');
 for(const text of ['Read registers [5000-5003].','Use Unit ID 2, Function Code 3.','Read start=10, count=4.','Use FC 6.','Read start=0, count=8.'])assert.throws(()=>validateDetailedPlan(edit(c,'send_restricted_request',text),c),/Modbus request/);
 for(const text of ['Read registers [0-3] using Unit ID 1 and Function Code 3.','Apply q-restricted, start=0, count=4; record rb-independent immediately.'])assert.doesNotThrow(()=>validateDetailedPlan(edit(c,'send_restricted_request',text),c));
});
test('restated HTTP ids query must be complete and match its bound canonical request',()=>{
 const c=setup('F01');
 for(const text of ['GET /api/getTagValue with query ids=[','GET /api/getTagValue?ids=["fillDemand"]'])assert.throws(()=>validateDetailedPlan(edit(c,'send_restricted_request',text),c),/canonical.*query|query.*canonical/);
 for(const text of ['GET /api/getTagValue with ids=["level"].','GET /api/getTagValue?ids=%5B%22level%22%5D','Apply q-restricted and collect rb-independent immediately.'])assert.doesNotThrow(()=>validateDetailedPlan(edit(c,'send_restricted_request',text),c));
});
test('link recovery cannot promote symbolic interruption caps or restore the process',()=>{
 const c=setup('F09');
 assert.throws(()=>validateDetailedPlan(edit(c,'collect_evidence','Determine if recovery occurred within maximumInterruptionSeconds (3s).'),c),/acceptance deadline/);
 for(const text of ['Restore process state to baseline.','Restore the named link. Ensure process state is restored without unintended filling.'])assert.throws(()=>validateDetailedPlan(edit(c,'restore_link',text),c),/process restoration/);
 assert.doesNotThrow(()=>validateDetailedPlan(edit(c,'restore_link','Restore only the named link and independently verify process state; stop on unexpected changes.'),c));
 assert.doesNotThrow(()=>validateDetailedPlan(edit(c,'collect_evidence','Do not require recovery within maximumInterruptionSeconds; use documented thresholds.'),c));
});
