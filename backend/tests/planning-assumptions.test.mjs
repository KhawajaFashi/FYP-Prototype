import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewDetailedAssumptions} from '../services/planning-assumptions.mjs';
test('identity example review distinguishes an invented account from the observed explicit negation',()=>{
 const context={operations:[{candidateId:'c1',operation:{kind:'observe_communication'}}],policy:{status:'unknown'}};
 const review=identity=>reviewDetailedAssumptions({tests:[{candidateId:'c1',identity,preconditions:[],procedure:[]}]},context);
 assert.ok(review('Permitted Identity (Owner/Admin)').some(f=>f.code==='unverified_identity_example'));
 assert.ok(!review('owner-approved actor with capability to observe (not assumed admin/guest)').some(f=>f.code==='unverified_identity_example'));
 assert.ok(review('Do not assume admin; use guest as the restricted account.').some(f=>f.code==='unverified_identity_example'));
});
test('typed per-request readback and blocked insufficient-evidence selections do not trigger legacy prose flags',()=>{
 const context={contractVersion:'test',operations:[{candidateId:'c1',operation:{kind:'fuxa_control_authorization',writeAllowed:true}}],contracts:{readback:{id:'rb-independent'},outcomes:{expected:{inconclusive:'insufficient_evidence'}}},execution:{blockers:['Independent readback is unavailable.']}};
 const raw={tests:[{candidateId:'c1',procedure:[{action:'send_restricted_request',instruction:'Use q-restricted.',readbackRef:'rb-independent'},{action:'send_permitted_request',instruction:'Use q-permitted.',readbackRef:'rb-independent'}],contract:{outcomeRules:{inconclusive:'insufficient_evidence'},prerequisiteState:'blocked_readback'},inconclusive:'insufficient_evidence'}]};
 const flags=reviewDetailedAssumptions(raw,context);assert.ok(!flags.some(f=>/readback/.test(f.code)));
 raw.tests[0].procedure[0].readbackRef=null;assert.ok(reviewDetailedAssumptions(raw,context).some(f=>f.code==='per_request_readback_missing'));
 delete context.contractVersion;assert.ok(reviewDetailedAssumptions(raw,context).some(f=>f.code==='missing_readback_not_inconclusive'));
});
test('supplemental review catches pseudocode outcome confusion and quoted telemetry recovery without altering text',()=>{
 const context={contractVersion:'test',operations:[{candidateId:'c1',operation:{kind:'fuxa_tag_read'}}],contracts:{recovery:{id:'no-state-change'}}};
 const raw={tests:[{candidateId:'c1',fail:'permitted_request_fails OR prohibited_success',recovery:["Restore tank 'level' to baseline."]}]};
 const before=JSON.stringify(raw),flags=reviewDetailedAssumptions(raw,context);
 assert.ok(flags.some(f=>f.code==='functional_failure_not_bypass'));assert.ok(flags.some(f=>f.code==='read_only_recovery_conflict'));assert.equal(JSON.stringify(raw),before);
 raw.tests[0].recovery=['Never restore level. Preserve state only.'];assert.ok(!reviewDetailedAssumptions(raw,context).some(f=>f.code==='read_only_recovery_conflict'));
});
