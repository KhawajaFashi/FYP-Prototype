import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {prepareFuxaCase} from '../../scripts/fuxa-evaluation-cases.mjs';
import {validateDetailedPlan} from '../services/planning-detailed.mjs';
import {detailedProposal} from './fixtures/detailed-plan.mjs';
const base=JSON.parse(readFileSync(new URL('../../evaluation/fuxa/fixtures/base-knowledge.json',import.meta.url)));
const pack=JSON.parse(readFileSync(new URL('../../evaluation/fuxa/pack.json',import.meta.url)));
const setup=id=>prepareFuxaCase(base,pack.cases.find(c=>c.id===id)).context;
const legacy=c=>{delete c.contracts.narrativeMode;return c;};
test('paired read and command contracts bind equal payloads, current baseline and immediate independent observation',()=>{
 for(const id of ['F01','F03','F05']){const c=setup(id),[a,b]=c.contracts.requests;
  assert.deepEqual(a.wire,b.wire);assert.equal(c.contracts.readback.afterEveryRequest,true);assert.equal(c.contracts.readback.beforeNextRequest,true);assert.equal(c.contracts.readback.historicalIsCurrent,false);
  if(id==='F03')assert.equal(a.wire.body.tags[0].value,false);
  const checked=validateDetailedPlan(detailedProposal(c),c);assert.equal(checked.tests[0].contractProjection.aiAuthoredWireRequests,false);
 }
});
test('wrong payload overrides, missing actor requests, wrong outcomes and evidence classifications reject',()=>{
 const c=setup('F03');
 for(const mutate of [r=>r.tests[0].contract.requestRefs.pop(),r=>r.tests[0].contract.outcomeRules.fail='permitted_functional_mismatch',r=>r.tests[0].contract.prerequisiteState='fixture_only_revalidate_before_execution',r=>r.tests[0].contract.evidenceUse.passive='invented',r=>r.tests[0].procedure.find(p=>p.action==='send_restricted_request').instruction='Send POST /api/setTagValue with value true.',r=>r.tests[0].procedure.find(p=>p.action==='send_permitted_request').readbackRef=null]){
  const r=detailedProposal(c);r.tests[0].contract=structuredClone(r.tests[0].contract);mutate(r);assert.throws(()=>validateDetailedPlan(r,c));
 }
});
test('missing readback, advisory conflict and missing passive evidence survive as typed blockers/uncertainty',()=>{
 assert.equal(setup('F04').contracts.prerequisiteState,'blocked_readback');
 assert.equal(setup('F04').contracts.readback.available,false);
 assert.equal(setup('F02').contracts.readback.available,null);
 assert.equal(setup('F02').contracts.readback.availabilityStatus,'unverified');
 assert.equal(setup('F06').contracts.evidenceUse.passive,'not_collected');
 assert.equal(setup('F07').contracts.evidenceUse.advisory,'conflicting_applicability');
 const link=setup('F09');assert.equal(link.contracts.outcomes.acceptanceThresholds.recoveryMs,null);assert.equal(link.operations[0].operation.maximumInterruptionSeconds,3);
});
test('read-only recovery and invented three-second acceptance deadlines reject',()=>{
 const c=legacy(setup('F05')),raw=detailedProposal(c);raw.tests[0].recovery=['Restore level using resetTrip.'];assert.throws(()=>validateDetailedPlan(raw,c),/read-only/);
 const link=legacy(setup('F09')),r=detailedProposal(link);r.tests[0].pass='Link must recover within 3 seconds.';assert.throws(()=>validateDetailedPlan(r,link),/deadline/);
});
test('Modbus denial uses verified origin enforcement and cannot borrow HTTP status codes',()=>{
 const c=legacy(setup('F05'));assert.deepEqual(c.contracts.outcomes.rules.pass.denialCodes,[]);
 assert.match(c.contracts.outcomes.rules.pass.denialEvidence,/origin_policy/);
 const raw=detailedProposal(c);raw.tests[0].pass='Restricted origin returns HTTP status 401 while permitted access succeeds.';
 assert.throws(()=>validateDetailedPlan(raw,c),/Modbus/);
});
test('isolated identity evidence requires matching source and never becomes deployment permission',()=>{
 const c=setup('F03'),fileHash=c.facts.find(f=>f.kind==='source_location'&&f.file==='api/command/index.js').fileHash;
 const fixture={status:'verified_ephemeral_route_fixture',sourceHashes:{'api/command/index.js':fileHash},checks:{realSignIn:true,realTokenMiddleware:true,originalVerifyGroups:true,realCommandHandlers:true,restored:true},policy:{id:'test',secureEnabled:true,identities:[{id:'fixture_permitted',readAllowed:true,controlAllowed:true},{id:'fixture_restricted',readAllowed:false,controlAllowed:false}],session:{header:'x-access-token'}}};
 const x=prepareFuxaCase(base,pack.cases.find(c=>c.id==='F03'),{identityFixture:fixture}).context;
 assert.equal(x.contracts.policyEvidence.status,'verified_isolated_fixture');assert.equal(x.contracts.policyEvidence.deploymentVerified,false);
 assert.equal(x.contracts.readback.available,null);
 fixture.readback={independentOfHttp:true};
 const y=prepareFuxaCase(base,pack.cases.find(c=>c.id==='F03'),{identityFixture:fixture}).context;
 assert.equal(y.contracts.readback.available,true);assert.equal(y.contracts.readback.availabilityStatus,'verified_isolated_fixture_at_probe');
 fixture.sourceHashes['api/command/index.js']='0'.repeat(64);
 assert.throws(()=>prepareFuxaCase(base,pack.cases.find(c=>c.id==='F03'),{identityFixture:fixture}),e=>e.code==='PLANNING_IDENTITY_EVIDENCE');
});
test('passive observation prerequisites do not inherit attacker interruption capability',()=>{
 const c=setup('F08');assert.ok(c.operations[0].prerequisites.every(p=>!/interrupt|disrupt/i.test(p)));
 assert.ok(c.operations[0].prerequisites.some(p=>/read-only observation/.test(p)));
});
