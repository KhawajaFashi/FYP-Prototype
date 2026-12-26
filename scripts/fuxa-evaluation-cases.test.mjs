import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {prepareFuxaCase} from './fuxa-evaluation-cases.mjs';import {detailHash} from '../backend/services/planning-detailed.mjs';import {renderFuxaEvaluation} from './fuxa-evaluation-report.mjs';
const pack=JSON.parse(readFileSync(new URL('../evaluation/fuxa/pack.json',import.meta.url))),base=JSON.parse(readFileSync(new URL('../evaluation/fuxa/fixtures/base-knowledge.json',import.meta.url)));
test('15 distinct cases separate 10 model fixtures from five effective preflight gates',()=>{
 assert.equal(new Set(pack.cases.map(c=>c.id)).size,15);assert.equal(pack.cases.filter(c=>c.mode==='model').length,10);const before=detailHash(base);
 for(const c of pack.cases){if(c.mode==='preflight')assert.throws(()=>prepareFuxaCase(base,c),e=>e.code===c.expectedCode,c.id);else{const p=prepareFuxaCase(base,c);assert.equal(p.context.operations[0].operation.kind,c.expectedOperation);assert.equal(p.context.evaluation.notADeploymentObservation,true);assert.equal(p.contextHash,detailHash(p.context));}}
 assert.equal(detailHash(base),before);
});
test('baseline-true fixture explicitly selects false and does not invent live observations',()=>{
 const p=prepareFuxaCase(base,pack.cases.find(c=>c.id==='F03'));assert.equal(p.context.operations[0].operation.approvedTestValue,false);assert.equal(p.context.policy.status,'fixture_declared');assert.equal(p.context.facts.at(-1).baseline.fillDemand,true);assert.match(p.context.facts.at(-1).qualification,/NOT live/);
});
test('hypothetical baseline evidence is citable and richer historical observations fit without dropping decision rules',()=>{
 const richer=structuredClone(base);richer.codeContext.configuration.operationEvidence.baselineEvidence={status:'historical_observation',observedAt:'2026-12-11T01:01:52.759Z',commands:{fillDemand:false,drawDemand:false,automatic:false},independentAgreement:true,commandStable:true,safeFixtureVerified:false,executionApproved:false,qualification:'Historical control-plane verification observer, not attacker permission or a current execution baseline. Re-observe at test time.'};
 const {context}=prepareFuxaCase(richer,pack.cases.find(c=>c.id==='F03'));
 assert.ok(context.operations[0].evidenceRefs.includes(context.facts.at(-1).id));
 assert.ok(context.operations[0].evidenceRefs.includes(context.operations[0].oracleRef));
 assert.equal(context.facts.find(f=>f.id===context.operations[0].oracleRef).policyStatus,'fixture_declared');
 assert.ok(Buffer.byteLength(JSON.stringify(context))<=13500);
 assert.equal(context.facts.find(f=>f.kind==='configuration').operationMapping.baselineEvidence.commands.fillDemand,false);
});
test('HTML evaluation escapes model prose and never equates a gate with model accuracy',()=>{
 const html=renderFuxaEvaluation({packId:'test',generatedAt:'now',summary:{completed:1,total:15,inferenceAttempts:0,structurallyAccepted:0,expectedGatesVerified:1},results:[{id:'F10',title:'<script>bad</script>',mode:'preflight',status:'expected_gate_verified'}]});assert.ok(!html.includes('<script>'));assert.match(html,/not a planning-accuracy score/);assert.match(html,/No attack actions/);
});
test('missing passive evidence changes the actual model runtime evidence, not only fixture metadata',()=>{
 const {context}=prepareFuxaCase(base,pack.cases.find(c=>c.id==='F06'));
 const runtime=context.facts.find(f=>f.kind==='runtime');
 assert.equal(runtime.discoveryCoverage.passive.status,'not_collected');
 assert.equal(runtime.discoveryCoverage.passive.count,0);
 assert.equal(runtime.discoveryCoverage.silenceMeansAbsence,false);
 assert.equal(runtime.discoveryCoverage.authorizationTested,false);
});
