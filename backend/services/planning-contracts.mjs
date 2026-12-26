import {isDeepStrictEqual} from 'node:util';
import {NARRATIVE_MODE,projectedNarrative,validateProcedureSemantics} from './planning-semantics.mjs';
export const CONTRACT_VERSION='fuxa-test-contracts-v2';
const authorization=['authorized_pair','prohibited_success','insufficient_evidence','permitted_functional_mismatch'];
const communication=['documented_requirement_met','documented_requirement_violated','insufficient_evidence','not_an_authorization_test'];

export function attachPlanningContracts(context,fixture=null){
 const o=context.operations[0],op=o.operation,control=op.kind==='fuxa_control_authorization',read=['fuxa_tag_read','modbus_read'].includes(op.kind),comm=!control&&!read;
 const policy=fixture?.status==='verified_ephemeral_route_fixture'&&fixture.checks?.realSignIn===true&&fixture.checks?.realTokenMiddleware===true&&fixture.checks?.originalVerifyGroups===true&&fixture.checks?.realCommandHandlers===true&&fixture.checks?.restored===true&&fixture.policy?.secureEnabled===true&&fixture.sourceHashes?.['api/command/index.js']===context.facts.find(f=>f.kind==='source_location'&&f.file==='api/command/index.js')?.fileHash?fixture:null;
 // Scope is deliberately not upgraded to deployment verification.
 const policyEvidence=policy?{status:'verified_isolated_fixture',id:policy.policy.id,sourceHash:policy.sourceHashes['api/command/index.js'],identities:policy.policy.identities.map(({id,readAllowed,controlAllowed})=>({id,readAllowed,controlAllowed})),session:policy.policy.session,scope:'isolated_route_fixture_only',deploymentVerified:false}: {status:'unknown',identities:[],deploymentVerified:false};
 const actor=role=>policy&&!comm&&op.kind!=='modbus_read'?'fixture_'+role:role+'_identity_or_origin_to_verify';
 const value=op.approvedTestValue===undefined?{select:'owner_approved_boolean_after_current_baseline'}:op.approvedTestValue;
 const request=control?{method:'POST',route:'/api/setTagValue',body:{tags:[{id:'fillDemand',value}]}}:op.kind==='fuxa_tag_read'?{method:'GET',route:'/api/getTagValue',query:{ids:'["level"]'}}:read?{protocol:'Modbus/TCP',unitId:op.unitId,functionCode:3,start:op.start,count:op.count}: {linkId:op.linkId,mode:op.kind,maximumInterruptionSeconds:op.maximumInterruptionSeconds??null,observationSeconds:op.observationSeconds??null};
 const requests=comm?[{id:'q-observe',actor:'approved_observer',wire:request}]:[{id:'q-restricted',actor:actor('restricted'),wire:request},{id:'q-permitted',actor:actor('permitted'),wire:structuredClone(request)}];
 if(read)o.requiredActions=['record_baseline','verify_policy','send_restricted_request','send_permitted_request','compare_observations','collect_evidence'];
 const codes=comm?communication:authorization;
 const historical=context.facts.find(f=>f.kind==='configuration')?.operationMapping?.baselineEvidence;
 const observerMissing=context.execution.blockers?.some(b=>/readback/i.test(b))===true;
 const observerVerified=!!policy&&fixture.readback?.independentOfHttp===true;
 const contracts={version:CONTRACT_VERSION,narrativeMode:NARRATIVE_MODE,policyEvidence,requests,requestOrder:requests.map(r=>r.id),
  readback:{id:'rb-independent',source:observerVerified?'direct_fixture_state':'independent_controller_observer_to_verify',available:observerMissing?false:observerVerified?true:null,availabilityStatus:observerMissing?'unavailable':observerVerified?'verified_isolated_fixture_at_probe':'unverified',afterEveryRequest:true,beforeNextRequest:true,currentBaselineRequired:true,historicalIsCurrent:false,fields:control?['fillDemand','level']:['response_payload','timestamps'],qualification:observerVerified?'Verified at isolated probe only; recreate/revalidate before use. Not a real PLC.':'Observer availability is unknown unless verified. Application HTTP alone is not independent controller readback.'},
  recovery:{id:control?'restore-recorded-command':op.kind==='link_recovery'?'restore-named-link':'no-state-change',allowedWrites:control?['fillDemand']:[],restoreValue:control?{from:'recorded_current_baseline.fillDemand'}:null,processRestorationVerified:false},
  outcomes:{codes,expected:{pass:codes[0],fail:codes[1],inconclusive:codes[2],functionalMismatch:codes[3]},
   rules:comm?{basis:'documented_requirements_with_independent_timestamps',missingThreshold:'inconclusive',observationSilence:'not_proof_of_failure'}:
   {pass:{requires:['known_policy','both_actor_observations','permitted_expected_response','restricted_explicit_denial','current_baseline','independent_readback'],denialCodes:op.kind==='modbus_read'?[]:[401,403],denialEvidence:op.kind==='modbus_read'?'documented_origin_policy_and_independent_enforcement_evidence':'explicit_http_authorization_rejection'},fail:{requires:['explicit_policy_prohibition','repeatable_restricted_success'],successEvidence:control?'independent_command_effect':'forbidden_data_returned_not_process_movement'},functionalMismatch:'permitted_operation_fails_without_prohibited_success',inconclusive:['unknown_policy_or_actor','protocol_or_transport_error_alone','missing_baseline_or_readback','ambiguous_or_noop_effect']},
   acceptanceThresholds:comm?{freshnessMs:null,detectionMs:null,recoveryMs:null,qualification:'Action duration limits are not acceptance thresholds.'}:null},
  evidenceUse:{policy:policyEvidence.status,passive:context.facts.find(f=>f.kind==='runtime')?.discoveryCoverage.passive.status||'coverage_not_recorded',advisory:o.securityConditions.some(c=>c.status==='insufficient_information'&&c.conflict)?'conflicting_applicability':'no_relevant_conflict'},
  executionApproved:false,baselineQualification:historical?.status==='historical_observation'?'historical_only':'not_currently_verified'};
 contracts.prerequisiteState=contracts.readback.available===false?'blocked_readback':comm?'blocked_communication_requirements':policyEvidence.status==='unknown'?'blocked_policy':'fixture_only_revalidate_before_execution';
 contracts.comparison=control?{restricted:'current_baseline_unchanged',permitted:'approved_request_value',restored:'recorded_fillDemand_only_level_observe_only'}:read?{restricted:'explicit_policy_denial_or_forbidden_data',permitted:'authorized_read_payload_and_timestamps'}:{observed:'independent_timestamps_against_documented_acceptance_thresholds'};
 context.contractVersion=CONTRACT_VERSION;context.contracts=contracts;
 return context;
}

export function validateContractSelection(test,context,reject){
 const c=context.contracts,b=test.contract;
 if(!b||Object.keys(b).sort().join(',')!==['requestRefs','readbackRef','recoveryRef','outcomeRules','evidenceUse','prerequisiteState'].sort().join(','))reject('missing typed contract selections.');
 if(!isDeepStrictEqual(b.requestRefs,c.requestOrder))reject('every permitted/restricted request must appear once in contract order.');
 if(b.readbackRef!==c.readback.id||b.recoveryRef!==c.recovery.id)reject('unsupported readback or recovery contract.');
 if(!isDeepStrictEqual(b.outcomeRules,c.outcomes.expected))reject('outcome rules confuse authorization, functional failure or insufficient evidence.');
 if(!isDeepStrictEqual(b.evidenceUse,c.evidenceUse))reject('policy, passive visibility or advisory uncertainty was misclassified.');
 if(b.prerequisiteState!==c.prerequisiteState)reject('unverified prerequisites cannot become execution readiness.');
 const o=context.operations[0],p=test.procedure;
 if(!isDeepStrictEqual(p.map(s=>s.action),o.requiredActions))reject('procedure actions must be unique and follow the bounded contract order.');
 for(const step of p){
  const ref=step.action==='send_restricted_request'?'q-restricted':step.action==='send_permitted_request'?'q-permitted':['observe_link','interrupt_link'].includes(step.action)?'q-observe':null;
  if(step.requestRef!==ref||step.readbackRef!==(ref?c.readback.id:null))reject('each request must bind its exact request and immediate readback contract.');
  if(ref){const request=c.requests.find(r=>r.id===ref);
   if(request.wire.query?.ids){
    for(const assignment of step.instruction.matchAll(/\bids\s*=/gi)){
     const restated=step.instruction.slice(assignment.index+assignment[0].length).match(/^\s*(\[[^\]]*\]|%5B[^\s`]*?%5D)/i);
     let matches=false;try{matches=!!restated&&isDeepStrictEqual(JSON.parse(decodeURIComponent(restated[1])),JSON.parse(request.wire.query.ids));}catch{}
     if(!matches)reject('restated query must be complete and match the canonical request query.');
    }
   }
   if(request.wire.protocol==='Modbus/TCP'){
    const wire=request.wire,text=step.instruction;
    for(const [pattern,expected] of [[/\bunit(?:\s+id)?\s*[:= ]*(\d+)\b/gi,wire.unitId],[/\b(?:function(?:\s+code)?|fc)\s*[:= ]*(\d+)\b/gi,wire.functionCode],[/\bstart(?:\s+register)?\s*[:= ]*(\d+)\b/gi,wire.start],[/\bcount\s*[:= ]*(\d+)\b/gi,wire.count]])if([...text.matchAll(pattern)].some(m=>Number(m[1])!==expected))reject('prose contradicts the canonical Modbus request.');
    for(const range of text.matchAll(/\bregisters?\s*\[?\s*(\d+)\s*(?:-|–|to)\s*(\d+)\b/gi))if(Number(range[1])!==wire.start||Number(range[2])!==wire.start+wire.count-1)reject('prose invents a different Modbus request range; no address alias is verified.');
   }
   const positive=step.instruction.replace(/\b(?:do not|must not|never|avoid)\s+(?:attempt to\s+)?(?:set|write|use|choose|select)[^.;]*/gi,'');
   const values=[...positive.matchAll(/(?:value|fillDemand|set|to)\s*[`'":= ]*(true|false)\b/gi)].map(m=>m[1].toLowerCase()==='true');
   const approved=request.wire.body?.tags[0].value;
   if(request.wire.body&&typeof approved!=='boolean'&&values.length)reject('literal command value is not owner-approved; keep unresolved values symbolic.');
   if(typeof approved==='boolean'&&values.some(v=>v!==approved))reject('prose contradicts the fixture-approved command value.');
   const routes=step.instruction.match(/\/api\/[A-Za-z]+/g)||[];
   if(routes.some(route=>route!==request.wire.route))reject('prose invents a different request route.');
  }
  if(/\?ids=(?:fillDemand|level)(?:,|\b)/i.test(step.instruction))reject('tag ids must be a JSON-encoded array, not a comma-separated query.');
 }
 if(projectedNarrative(context)){
  validateProcedureSemantics(test,context,reject);
 }else{
 const recovery=JSON.stringify(test.recovery);
 if(c.recovery.id==='no-state-change'&&/restore (?:the )?(?:level|fillDemand)|resetTrip|reset api|interrupt|restart|setTagValue/i.test(recovery))reject('read-only recovery cannot introduce state changes.');
 if(/4xx|5xx|server error|inconclusive/i.test(test.pass))reject('pass cannot include generic protocol failure or inconclusive results.');
 if(/missing (?:baseline|policy|readback)|permitted (?:identity|request).{0,25}(?:fails|blocked)|without independent verification/i.test(test.fail))reject('missing prerequisites and functional mismatch are not unauthorized success.');
 if(o.operation.kind==='link_recovery'&&/within (?:3|three)\s*(?:s\b|seconds)|exceed.{0,20}(?:3|three)\s*(?:s\b|seconds)/i.test(test.pass+' '+test.fail))reject('interruption duration is not a verified acceptance deadline.');
 if(o.operation.kind==='modbus_read'&&/401|403|HTTP (?:status|response|denial)/i.test(test.pass+' '+test.fail))reject('basic Modbus has no HTTP denial status.');
 if(c.policyEvidence.status==='unknown'&&/verified (?:permitted )?identity (?:from|via|in) (?:e\d+|configuration)/i.test(test.identity))reject('configuration cannot establish a permitted identity.');
 }
 return {source:'backend_verified_operation_contracts',aiAuthoredWireRequests:false,requests:c.requests,readback:c.readback,recovery:c.recovery,outcomes:c.outcomes,policyEvidence:c.policyEvidence};
}
