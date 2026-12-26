import {createHash} from 'node:crypto';
import {PackageError} from '../../shared/archive.mjs';
import {selectJoernEvidence} from './planning-code-evidence.mjs';
import {attachPlanningContracts,validateContractSelection} from './planning-contracts.mjs';
import {projectedNarrative,projectOutcomeRecovery} from './planning-semantics.mjs';

export const DETAIL_VERSION='crucible-phase4-detailed-v6';
export const SUPPORTED_DETAIL_VERSIONS=['crucible-phase4-detailed-v1','crucible-phase4-detailed-v2','crucible-phase4-detailed-v3','crucible-phase4-detailed-v4','crucible-phase4-detailed-v5',DETAIL_VERSION];
export const detailHash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const reject=message=>{throw new PackageError('Detailed test plan rejected: '+message,422,'PLAN_REJECTED');};
const clean=(value,max=800)=>typeof value==='string'&&value.trim().length>0&&value.length<=max&&!/[\x00-\x1f\x7f]/.test(value);
const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
const list=(value,min,max,check)=>Array.isArray(value)&&value.length>=min&&value.length<=max&&value.every(check);
export const TEST_FIELDS=['candidateId','title','question','identity','preconditions','procedure','pass','fail','inconclusive','evidenceToCollect','stopConditions','recovery','rationale'];
export const CONTRACT_TEST_FIELDS=[...TEST_FIELDS,'contract'];
export const PROJECTED_TEST_FIELDS=CONTRACT_TEST_FIELDS.filter(k=>!['pass','fail','inconclusive','recovery'].includes(k));

// Backend operation contracts constrain what the model can plan; these are not generated answers.
export function buildDetailedContext(knowledge,context){
 const code=knowledge.codeContext;
 if(!code?.available||code.runtime?.fileVerification!=='selected_files_exact_match')return null;
 const operationEvidence=code.configuration.operationEvidence;
 if(operationEvidence&&operationEvidence.status!=='verified_selected_source')throw new PackageError('Verify the FUXA operation mapping before detailed planning.',409,'PLANNING_OPERATION_EVIDENCE');
 if(operationEvidence&&context.request.objective==='control_authorization'&&context.request.allowStateChangeProposals&&(!operationEvidence.contracts.some(c=>c.id==='fuxa_control_authorization')||operationEvidence.tagBindings.fillDemand?.type!=='Bool'||!operationEvidence.impactScope.control.every(id=>context.request.targetAssetIds.includes(id))))throw new PackageError('The control route, Bool command binding and complete process impact scope are required.',409,'PLANNING_OPERATION_EVIDENCE');
 const byAsset=new Map(knowledge.assets.map(a=>[a.id,a]));
 const operations=[];
 for(const c of context.candidates){
  const asset=byAsset.get(c.targetAssetId),endpoint=asset?.endpoints.find(e=>e.id===c.endpointId);
  let operation,pathId,requiredActions;
  if(c.action==='assess_read_access'&&endpoint?.protocol.name==='Modbus/TCP'){
   const p=endpoint.protocol;
   if(p.functionCode!==3||!Number.isInteger(p.registerStart)||!Array.isArray(p.registers)||!p.registers.length||p.registers.length>4)continue;
   operation={kind:'modbus_read',endpointId:endpoint.id,port:endpoint.port,unitId:p.unitId,functionCode:3,start:p.registerStart,count:p.registers.length,requestLimitPerIdentity:2,writeAllowed:false};pathId='industrial_read';requiredActions=['record_baseline','verify_policy','send_bounded_read','compare_observations','collect_evidence'];
  }else if(c.action==='assess_read_access'&&c.targetAssetId==='uploaded-application'&&endpoint?.protocol.name==='HTTP'&&code.configuration.tank?.tagIds?.includes('level')){
   operation={kind:'fuxa_tag_read',endpointId:endpoint.id,method:'GET',route:'/api/getTagValue',query:{ids:'["level"]'},tag:'level',requestLimitPerIdentity:2,writeAllowed:false};pathId='http_read';requiredActions=['record_baseline','verify_policy','send_bounded_read','compare_observations','collect_evidence'];
  }else if(c.action==='propose_application_control_test'&&context.request.allowStateChangeProposals){
   operation={kind:'fuxa_control_authorization',endpointId:endpoint.id,method:'POST',route:'/api/setTagValue',bodyShape:{tags:[{id:'fillDemand',value:'approved boolean only'}]},tag:'fillDemand',allowedValues:[false,true],maximumCommands:3,commandBudget:'One request per defined permitted/restricted identity plus one restoration command. Stop if insufficient.',observationRule:'Use the same owner-approved bounded boolean for each identity. Record response and independent fillDemand readback immediately after EACH request; stop and recover on a prohibited effect.',baselineTags:['fillDemand','level'],readOnlyTags:['level'],recoveryContract:'Restore the RECORDED fillDemand boolean through the verified command mapping. level is a readback, not an allowed write target. If inventory moved, use only a separately verified fixture-restoration method or stop as inconclusive.',bindings:code.configuration.tank.bindings.fillDemand,writeAllowed:true};pathId='http_control';requiredActions=['record_baseline','verify_policy','send_restricted_request','send_permitted_request','compare_observations','collect_evidence','restore_baseline'];
  }else if(c.action==='propose_parameter_test'&&context.request.allowStateChangeProposals&&code.configuration.tank?.bindings?.fillDemand){
   operation={kind:'modbus_control_authorization',endpointId:endpoint.id,port:endpoint.port,unitId:endpoint.protocol.unitId,tag:'fillDemand',binding:code.configuration.tank.bindings.fillDemand,allowedValues:[false,true],maximumCommands:2,writeAllowed:true,addressQualification:'Stored FUXA binding; verify zero/one-based coil mapping before any write.'};pathId='native_control';requiredActions=['record_baseline','verify_policy','send_bounded_write','compare_observations','collect_evidence','restore_baseline'];
  }else if(c.action==='propose_link_failure_test'&&context.request.allowDisruptionProposals){
   const link=knowledge.links.find(l=>l.id===c.linkId);if(!link)continue;
   operation={kind:'link_recovery',linkId:link.id,source:link.source,target:link.target,port:link.port,maximumInterruptionSeconds:3,maximumInterruptions:1,method:'A separately reviewed adapter must isolate only this link; do not stop whole services or alter unrelated networks.'};pathId='industrial_read';requiredActions=['record_baseline','verify_policy','interrupt_link','compare_observations','restore_link','collect_evidence'];
  }else if(c.action==='review_link_dependency'){
   const link=knowledge.links.find(l=>l.id===c.linkId);if(!link)continue;
   operation={kind:'observe_communication',linkId:link.id,source:link.source,target:link.target,port:link.port,observationSeconds:5,interruptionAllowed:false,method:'Observe normal communication and freshness with approved read-only observation; do not interrupt the link or infer attacker permission.'};pathId='industrial_read';requiredActions=['record_baseline','verify_policy','observe_link','compare_observations','collect_evidence'];
  }else continue;
  const path=code.paths.find(p=>p.id===pathId);if(!path)continue;
  if(operation.route&&!path.steps.some(s=>s.label===operation.method+' '+operation.route))continue;
  if(operationEvidence&&operation.route&&!operationEvidence.contracts.some(c=>c.route===operation.route&&c.method===operation.method))continue;
  operations.push({candidateId:c.id,action:c.action,targetAssetId:c.targetAssetId,originAssetId:context.request.originAssetId,affectedAssetIds:c.affectedAssetIds||[c.targetAssetId],impact:c.impact,operation,pathId,requiredActions,
   prerequisites:c.prerequisites||(c.prerequisiteRefs||[]).map(id=>context.prerequisiteDefinitions[id]),nodeIds:path.nodeIds});
 }
 const priority=o=>context.request.objective==='communication_resilience'?(o.operation.kind==='link_recovery'?0:o.operation.kind==='observe_communication'?1:2):context.request.objective==='control_authorization'?(o.operation.kind==='fuxa_control_authorization'?0:o.operation.writeAllowed?1:2):o.operation.kind==='fuxa_tag_read'?0:2;
 // One complete focused test per request is the baseline for the laptop's 8K window.
 const selected=operations.sort((a,b)=>priority(a)-priority(b)||a.candidateId.localeCompare(b.candidateId)).slice(0,1);
 if(!selected.length){if(operationEvidence)throw new PackageError('No verified detailed operation is supported from this origin and scope.',409,'PLANNING_OPERATION_EVIDENCE');return null;}
 const nodeIds=new Set(selected.flatMap(o=>o.nodeIds)),facts=[];
 const add=(kind,data)=>{const id='e'+String(facts.length+1).padStart(2,'0');facts.push({id,kind,...data});return id;};
 const snapshot=add('snapshot',{sourceId:code.sourceId,analysisRunId:code.analysisRunId,inputFingerprint:code.inputFingerprint,fileVerification:code.runtime.fileVerification,knowledgeRunId:knowledge.runId,discoveryRunId:knowledge.discovery.runId});
 const config=add('configuration',{tank:code.configuration.tank,settings:code.configuration.settingsFacts,operationMapping:operationEvidence?{status:operationEvidence.status,contracts:operationEvidence.contracts.map(({id,method,route,requestShape})=>({id,method,route,requestShape})),identityEvidence:operationEvidence.identityEvidence,baselineEvidence:operationEvidence.baselineEvidence}:null,qualification:code.configuration.qualification});
 let oracle={policyStatus:'unknown',pass:'With explicit intended policy and verified identities/origins, permitted behavior succeeds and prohibited behavior is rejected without prohibited process effects.',fail:'A repeatable operation expressly forbidden by the established policy succeeds with independently verified access or process effects.',inconclusive:'Policy/identity unknown, request mapping unverified, transport or 5xx error, missing independent readback, or ambiguous behavior. Missing policy evidence is not proof of a missing control.',recovery:'Use the recorded pre-test baseline and a separately verified recovery method; do not assume a false tag value, a particular tank level or an existing reset API.'};
 if(['observe_communication','link_recovery'].includes(selected[0].operation.kind))oracle={family:'communication',pass:'Against documented freshness/recovery expectations, normal data stays timely or the bounded interruption is detected and the link recovers within verified limits.',fail:'A repeatable documented freshness, failure-detection or recovery requirement is violated with independent timestamps/readback.',inconclusive:'Freshness thresholds, interruption/recovery method, baseline or independent timing/readback are unverified. Missing packets alone do not establish a failed link.',recovery:'Restore only the named link with an approved adapter; verify communication and recorded process state. Do not stop unrelated services.'};
 const oracleRef=add('decision_rules',oracle);
 const locations=code.paths.filter(p=>selected.some(o=>o.pathId===p.id)).flatMap(p=>p.provenance.map((reference,i)=>({nodeId:p.steps[i].nodeId,reference})));
 const snippets=code.snippets.filter(s=>nodeIds.has(s.nodeId)).slice(0,6);
 const sourceRefs=locations.map(({nodeId,reference})=>{const snippet=snippets.find(s=>s.nodeId===nodeId);return add('source_location',{nodeId,file:reference.file,fileHash:reference.fileHash,line:reference.startLine,cpgNodeId:reference.cpgNodeId,...(snippet?{snippet:snippet.snippet.slice(0,450)}:{}),qualification:snippet?.certainty||'Static source location; not a complete execution chain.'});});
 const graph=add('joern_relationships',selectJoernEvidence(code,nodeIds));
 for(const o of selected){
  const candidate=context.candidates.find(c=>c.id===o.candidateId);
  const endpoint=byAsset.get(o.targetAssetId)?.endpoints.find(e=>e.id===o.operation.endpointId);
  const link=o.operation.linkId?knowledge.links.find(l=>l.id===o.operation.linkId):null;
  const coverage=knowledge.discoveryEvidence?.coverage,originCoverage=coverage?.origins.find(p=>p.id===o.originAssetId);
  const discoveryCoverage={scope:coverage?.scope||'bounded_candidate_scope',exhaustive:false,origin:originCoverage?{expected:originCoverage.expectedCandidatePaths,reported:originCoverage.reportedPaths,complete:originCoverage.completeWithinCandidateScope}:null,passive:coverage?.passive?{status:coverage.passive.status,count:coverage.passive.observationCount,finishedBeforeActiveProbes:coverage.passive.finishedBeforeActiveProbes}: {status:'coverage_not_recorded',count:null},silenceMeansAbsence:false,authorizationTested:false};
  const runtime=add('runtime',{target:o.targetAssetId,origin:o.originAssetId,observationsAsOf:knowledge.discovery.capturedAt,discoveryCoverage,endpoint:endpoint?{id:endpoint.id,protocol:endpoint.protocol,checkedFrom:endpoint.checkedFrom}:null,link:link?{id:link.id,source:link.source,target:link.target,port:link.port,status:link.status,evidenceKinds:[...new Set(link.evidence.map(e=>e.kind))]}:null});
  o.evidenceRefs=[snapshot,config,oracleRef,...sourceRefs,graph,runtime];o.oracleRef=oracleRef;
  o.securityConditions=knowledge.results.filter(r=>candidate.knowledgeIds.includes(r.id)||r.assetId===o.targetAssetId&&r.status==='insufficient_information').map(r=>({id:r.id,recordId:r.recordId,status:r.status,conditions:r.conditions.map(c=>({label:c.label,status:c.status})),conflict:r.upstream?.versionNote||null}));
  delete o.nodeIds;
 }
 const objective={attack_surface:'Test intended access enforcement for the concrete application or industrial read operation.',control_authorization:'Test whether the concrete control operation enforces established access policy, with independent controller/process observations. Policy verification is a precondition, not the test objective.',communication_resilience:'Test communication freshness or bounded recovery against documented expectations.'}[context.request.objective];
 const result={contextVersion:'phase4-detailed-v1',sandboxId:context.sandboxId,parentContextHash:detailHash(context),request:context.request,objective,operations:selected,facts,
  reviewContractVersion:'2026-12-11',
  policy:{status:'unknown',required:'Obtain owner-approved intended policy and verify available identities/origins before judging authorization. Unknown means not provided in evidence, never proof that a policy or control does not exist.'},
  execution:{approved:false,processLimits:'Record tank baseline and current interlocks; do not assume starting level, flow or alarms. Writes require a safe fixture with no unintended filling, approved bounds and verified restoration. Stop on stale data, unexpected actuator movement or loss of readback.'},
  excludedKnowledge:context.excludedKnowledge,limitations:['Selected verified FUXA server files only; static locations do not prove execution or effective permission.','Only supplied operations are supported. This is a conditional test procedure, not an executed result.','Unknown policy, credentials, request parameters and runtime dispatch must be established before execution.'],
  omissions:{candidateIds:context.candidates.filter(c=>!selected.some(o=>o.candidateId===c.id)).map(c=>c.id),sourceSnippets:code.snippets.length-snippets.length}};
 attachPlanningContracts(result);
 compactDetailedContracts(result);
 if(Buffer.byteLength(JSON.stringify(result))>13500)throw new PackageError('Detailed evidence exceeds the local model budget. Narrow the target scope.',409,'PLANNING_LIMIT');
 return result;
}

export function validateDetailedPlan(raw,context){
 const projected=projectedNarrative(context),fields=projected?PROJECTED_TEST_FIELDS:context.contractVersion?CONTRACT_TEST_FIELDS:TEST_FIELDS;
 if(!exact(raw,['title','summary','tests','limitations'])||!clean(raw.title,120)||!clean(raw.summary,700)||!list(raw.limitations,1,6,s=>clean(s,400))||!list(raw.tests,1,2,t=>exact(t,fields)))reject('invalid test specification structure.');
 const known=new Map(context.operations.map(o=>[o.candidateId,o])),refs=new Set(context.facts.map(e=>e.id)),chosen=new Set();
 const tests=raw.tests.map((test,index)=>{
  const o=known.get(test.candidateId);if(!o||chosen.has(o.candidateId))reject('foreign or duplicate operation.');chosen.add(o.candidateId);
  for(const key of (projected?['title','question','identity','rationale']:['title','question','identity','pass','fail','inconclusive','rationale']))if(!clean(test[key],key==='title'?120:800))reject('missing or oversized '+key+'.');
  for(const key of (projected?['preconditions','evidenceToCollect','stopConditions']:['preconditions','evidenceToCollect','stopConditions','recovery']))if(!list(test[key],1,6,s=>clean(s,500)))reject('missing '+key+'.');
  const procedureFields=context.contractVersion?['action','instruction','evidenceRefs','requestRef','readbackRef']:['action','instruction','evidenceRefs'];
  if(!list(test.procedure,4,8,p=>exact(p,procedureFields)&&o.requiredActions.includes(p.action)&&clean(p.instruction,700)&&list(p.evidenceRefs,1,4,r=>refs.has(r)&&o.evidenceRefs.includes(r))))reject('unsupported procedure or fabricated evidence reference.');
  if(o.requiredActions.some(action=>!test.procedure.some(p=>p.action===action)))reject('procedure omits required operational actions.');
  const actions=test.procedure.map(p=>p.action),active=actions.findIndex(a=>['send_bounded_read','send_bounded_write','send_permitted_request','send_restricted_request','interrupt_link','observe_link'].includes(a));
  if(actions.indexOf('record_baseline')>active||actions.indexOf('verify_policy')>active)reject('baseline and policy must precede active operations.');
  if(o.operation.writeAllowed&&actions.indexOf('restore_baseline')<active||o.operation.kind==='link_recovery'&&actions.indexOf('restore_link')<active)reject('restoration must follow the proposed impact.');
  if(!projected&&(test.pass.toLowerCase()===test.fail.toLowerCase()||test.fail.toLowerCase()===test.inconclusive.toLowerCase()))reject('outcomes must distinguish pass, fail and inconclusive.');
  if(context.policy.status==='unknown'){
   if(!projected&&/5xx|server error|missing policy|lack of policy/i.test(test.pass))reject('errors or unknown policy cannot establish a pass.');
   if(!projected&&/(?:without|missing|absence of|lack of) (?:explicit )?policy (?:evidence|documentation)|no (?:established |explicit )?(?:FUXA control )?policy (?:exists|is present)|any successful write.*(?:fail|gap)/i.test(test.fail+' '+test.rationale+' '+test.preconditions.join(' ')))reject('unknown policy cannot establish absent controls or unauthorized access.');
  }
  if(o.operation.kind==='fuxa_control_authorization'&&!context.contractVersion){
   for(const action of ['record_baseline','compare_observations','restore_baseline'])if(!test.procedure.find(p=>p.action===action).instruction.includes('fillDemand'))reject('control baseline, comparison and recovery must name the allowed fillDemand command.');
   if(/call chain/i.test(test.procedure.find(p=>p.action==='collect_evidence').instruction))reject('static code relationships are not execution evidence.');
   if(context.reviewContractVersion){
    if(/scheduler|e\.g\.|\b(?:admin|guest)\b/i.test(test.identity+' '+test.preconditions.join(' ')))reject('invented account examples or unsupported scheduler prerequisites.');
    for(const action of ['send_restricted_request','send_permitted_request'])if(!/readback/i.test(test.procedure.find(p=>p.action===action).instruction))reject('each identity request must capture its own independent readback.');
   }
  }
  if(/confirmed vulnerability|successfully exploited|already compromised|attack succeeded/i.test(JSON.stringify(test)))reject('a proposed test is described as a completed attack.');
  const contractProjection=context.contractVersion?validateContractSelection(test,context,reject):null;
  return {...test,...(projected?projectOutcomeRecovery(context):{}),...(contractProjection?{contractProjection}:{}),id:'t'+(index+1),...o,readiness:'blocked_pending_prerequisites',executionStatus:'not_executed',executionApproved:false};
 });
 return {title:raw.title,summary:raw.summary,limitations:raw.limitations,tests,
  steps:tests.map((t,i)=>({id:'s'+(i+1),candidateId:t.candidateId,dependsOn:[],rationale:t.rationale,expectedEvidence:t.evidenceToCollect.join(' ').slice(0,500)}))};
}

export function rawDetailedPlan(plan){const c=plan.detailedPlanning.context,fields=projectedNarrative(c)?PROJECTED_TEST_FIELDS:c.contractVersion?CONTRACT_TEST_FIELDS:TEST_FIELDS;return {title:plan.title,summary:plan.overview,limitations:plan.limitations,tests:plan.detailedPlanning.tests.map(t=>Object.fromEntries(fields.map(k=>[k,t[k]])))};}

export function compactDetailedContracts(context){
 // Replace duplicated narrative/AST paths with typed contracts and bounded witnesses.
 const op=context.operations[0].operation;
 for(const key of ['bodyShape','commandBudget','observationRule','recoveryContract'])delete op[key];
 for(const f of context.facts){
  if(f.kind==='decision_rules'){
   for(const key of ['pass','fail','inconclusive','recovery'])delete f[key];
   f.contract='contracts.outcomes';
  }
  if(f.kind==='joern_relationships'){
   f.nodes=f.nodes.map(({id,cpgNodeId,file,line})=>({id,cpgNodeId,file,line}));
   f.edges=f.edges.map(({id,source,target,kind,certainty})=>({id,source,target,kind,certainty}));
   f.qualification='Bounded static Joern witnesses; full graph retained by SHA256. Not execution, permission or a complete call chain.';
  }
  if(f.kind==='source_location'&&f.snippet){f.snippet=f.snippet.slice(0,80);f.snippetLimit=80;}
  if(f.kind==='configuration'&&f.tank?.tagIds){
   const needed=new Set(['level','fillDemand','drawDemand','automatic','fillRunning','drawRunning','highAlarm','trip','lowAlarm','plantOnline','invalidSettings','inflow','outflow','scan','capacity']);
   const kept=f.tank.tagIds.filter(id=>needed.has(id));f.tank={...f.tank,tagIds:kept,omittedTagIds:(f.tank.omittedTagIds||0)+f.tank.tagIds.length-kept.length};
  }
 }
 return context;
}
