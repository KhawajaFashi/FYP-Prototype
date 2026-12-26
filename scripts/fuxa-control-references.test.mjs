import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createHash} from 'node:crypto';
import {prepareFuxaCase} from './fuxa-evaluation-cases.mjs';import {controlReference,controlPromptExamples} from './build-fuxa-control-references.mjs';import {validateDetailedPlan,SUPPORTED_DETAIL_VERSIONS} from '../backend/services/planning-detailed.mjs';
const read=file=>JSON.parse(readFileSync(new URL('../'+file,import.meta.url))),base=read('evaluation/fuxa/fixtures/base-knowledge.json'),pack=read('evaluation/fuxa/pack-consistency-v4.json'),specs=read('evaluation/fuxa/control-reference-specs-v1.json'),fixture=read('evaluation/fuxa/fixtures/identity-evidence-2026-12-11.json');
const setup=id=>prepareFuxaCase(base,pack.cases.find(c=>c.id===id),{identityFixture:fixture}).context;
test('authored F02–F04 references preserve unknown value, isolated identity scope and missing-observer blockers',()=>{
 const expected={F02:'blocked_policy',F03:'fixture_only_revalidate_before_execution',F04:'blocked_readback'};
 for(const id of Object.keys(expected)){
  const c=setup(id),raw=controlReference(c,specs,id),t=raw.tests[0],validated=validateDetailedPlan(raw,c).tests[0];
  assert.equal(t.contract.prerequisiteState,expected[id]);assert.equal(validated.executionApproved,false);
  assert.match(t.procedure.find(p=>p.action==='compare_observations').instruction,/BEFORE restoration.*AFTER restoration/);
  assert.match(t.procedure.find(p=>p.action==='restore_baseline').instruction,/After any permitted trial.*prohibited restricted effect, skip permitted/);
  assert.equal(c.contracts.policyEvidence.deploymentVerified,false);
  if(id==='F04'){assert.equal(c.contracts.readback.available,false);assert.match(t.procedure[0].instruction,/BLOCKED.*send no writes/);}
  if(id==='F03'){assert.match(t.preconditions.join(' '),/hypothetical input, not live readback/);assert.equal(c.contracts.requests[0].wire.body.tags[0].value,false);}
  if(id==='F02'){assert.equal(typeof c.contracts.requests[0].wire.body.tags[0].value,'object');assert.match(t.preconditions.join(' '),/do not choose a literal boolean/);}
 }
});
test('prompt cards are derived from the validated reference actions and retain reference hashes',()=>{
 const hash=x=>createHash('sha256').update(typeof x==='string'?x:JSON.stringify(x)).digest('hex');
 const manifest={version:specs.version,authorship:specs.authorship,independentHumanReview:specs.independentHumanReview,specsHash:hash(readFileSync(new URL('../evaluation/fuxa/control-reference-specs-v1.json',import.meta.url),'utf8')),cases:['F02','F03','F04'].map(id=>{const c=setup(id),proposal=controlReference(c,specs,id);return {id,proposal,referenceHash:hash(proposal),prerequisiteState:c.contracts.prerequisiteState};})};
 const cards=controlPromptExamples(manifest);assert.deepEqual(cards,read('planner/control_examples.json'));
 assert.equal(cards.authorship,'implementation_agent_contract_grounded_reference');assert.equal(cards.independentHumanReview,'pending');assert.ok(SUPPORTED_DETAIL_VERSIONS.includes('crucible-phase4-detailed-v4'));
});
