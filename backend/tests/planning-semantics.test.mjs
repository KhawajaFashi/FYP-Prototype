import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {prepareFuxaCase} from '../../scripts/fuxa-evaluation-cases.mjs';
import {validateDetailedPlan,rawDetailedPlan} from '../services/planning-detailed.mjs';
import {detailedProposal} from './fixtures/detailed-plan.mjs';
import {normalizeModelOutput} from '../services/planning-semantics.mjs';
const base=JSON.parse(readFileSync(new URL('../../evaluation/fuxa/fixtures/base-knowledge.json',import.meta.url))),pack=JSON.parse(readFileSync(new URL('../../evaluation/fuxa/pack.json',import.meta.url)));
const setup=id=>prepareFuxaCase(base,pack.cases.find(c=>c.id===id)).context;
test('v4 emits one explicitly backend-owned outcome/recovery narrative and preserves AI procedure text',()=>{
 const c=setup('F03'),raw=detailedProposal(c),before=JSON.stringify(raw),t=validateDetailedPlan(raw,c).tests[0];
 for(const key of ['pass','fail','inconclusive','recovery'])assert.ok(!Object.hasOwn(raw.tests[0],key));
 assert.equal(JSON.stringify(raw),before);assert.equal(t.narrativeSources.outcomes,'backend_contract_projection');
 assert.equal(t.narrativeSources.procedure,'model');assert.match(t.functionalMismatch,/not an authorization bypass/);
 assert.match(t.recovery.join(' '),/skip the permitted request/);assert.match(t.recovery.join(' '),/recorded current fillDemand/);
 assert.deepEqual(t.procedure,raw.tests[0].procedure);
 const named=structuredClone(raw);named.tests[0].procedure=Object.fromEntries(raw.tests[0].procedure.map(({action,...p})=>[action,p]));
 const original=JSON.stringify(named);assert.deepEqual(normalizeModelOutput(original,c),raw);assert.equal(original,JSON.stringify(named));
 const plan={title:raw.title,overview:raw.summary,limitations:raw.limitations,detailedPlanning:{context:c,tests:[t]}};
 assert.deepEqual(rawDetailedPlan(plan),raw);
 const altered=structuredClone(raw);altered.tests[0].recovery=['Restore level.'];assert.throws(()=>validateDetailedPlan(altered,c),/structure/);
});
test('quoted recovery, pseudocode reset and active-action language cannot hide in read-only procedure or rationale',()=>{
 const c=setup('F01');
 for(const bad of ["Restore tank 'level' to baseline.",'set_fillDemand_to_false','Invoke resetTrip to preserve state.']){
  const raw=detailedProposal(c);raw.tests[0].rationale=bad;assert.throws(()=>validateDetailedPlan(raw,c),/read-only/);
 }
 const good=detailedProposal(c);good.tests[0].rationale='Never restore level. Preserve state and collect observations.';assert.doesNotThrow(()=>validateDetailedPlan(good,c));
});
test('control comparison uses the approved result before restoration, not baseline equality',()=>{
 const c=setup('F03');
 for(const bad of ['Verify permitted readback matches baseline.','Compare responses and restore later.']){
  const raw=detailedProposal(c);raw.tests[0].procedure.find(p=>p.action==='compare_observations').instruction=bad;
  assert.throws(()=>validateDetailedPlan(raw,c),/approved|baseline/);
 }
 const raw=detailedProposal(c);raw.tests[0].procedure.find(p=>p.action==='restore_baseline').instruction='Only if permitted success occurs, restore fillDemand.';
 assert.throws(()=>validateDetailedPlan(raw,c),/restricted effects/);
});
test('unknown policy, invented deadlines and HTTP semantics in Modbus reject across procedure fields',()=>{
 for(const [id,action,text,pattern] of [
  ['F09','verify_policy','Confirm no explicit policy exists.',/policy absence/],
  ['F09','collect_evidence','Verify recovery within three seconds.',/acceptance deadline/],
  ['F05','send_permitted_request','Expect HTTP 401 or 403 as denial.',/Modbus/],
  ['F08','observe_link','Stop the communication link before observing.',/observation/]
 ]){const c=setup(id),raw=detailedProposal(c);raw.tests[0].procedure.find(p=>p.action===action).instruction=text;assert.throws(()=>validateDetailedPlan(raw,c),pattern);}
});
test('legacy v3 responses remain validated in their saved format and do not receive v4 projections',()=>{
 const c=setup('F01');delete c.contracts.narrativeMode;
 const raw=detailedProposal(c),checked=validateDetailedPlan(raw,c);assert.ok(Object.hasOwn(raw.tests[0],'pass'));assert.ok(!checked.tests[0].narrativeSources);
});
test('safe conditional recovery and explicit negative warnings are not treated as contradictory actions',()=>{
 const c=setup('F03'),raw=detailedProposal(c);
 raw.tests[0].procedure.find(p=>p.action==='restore_baseline').instruction='Restore fillDemand if permitted action succeeded or restricted action caused unintended state change.';
 assert.doesNotThrow(()=>validateDetailedPlan(raw,c));
 const modbus=setup('F05'),m=detailedProposal(modbus);m.tests[0].rationale='No login is assumed. Do not use HTTP 401/403 as Modbus denial evidence.';assert.doesNotThrow(()=>validateDetailedPlan(m,modbus));
 const link=setup('F09'),l=detailedProposal(link);l.tests[0].rationale='Do not require recovery within three seconds. Use documented acceptance thresholds.';assert.doesNotThrow(()=>validateDetailedPlan(l,link));
 const read=setup('F01'),r=detailedProposal(read);r.tests[0].rationale='Do not assume no explicit policy exists. Obtain the policy.';assert.doesNotThrow(()=>validateDetailedPlan(r,read));
});
