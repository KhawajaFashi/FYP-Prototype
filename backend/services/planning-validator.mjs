import {PackageError} from '../../shared/archive.mjs';
const reject=message=>{throw new PackageError('The AI plan was rejected: '+message,422,'PLAN_REJECTED');};
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&Object.keys(o).every(k=>keys.includes(k));
const text=(s,max)=>typeof s==='string'&&s.trim().length>0&&s.length<=max&&!/[\x00-\x1f\x7f]/.test(s);

export function validateGeneratedPlan(raw,context){
 if(!exact(raw,['title','summary','steps','limitations'])||!text(raw.title,120)||!text(raw.summary,700)||!Array.isArray(raw.steps)||raw.steps.length<1||raw.steps.length>6||!Array.isArray(raw.limitations)||raw.limitations.length>8||raw.limitations.some(s=>!text(s,400)))reject('invalid bounded plan structure.');
 if(/confirmed vulnerability|successfully exploited|already compromised|attack succeeded/i.test([raw.title,raw.summary,...raw.limitations].join(' ')))reject('a proposal is described as an established finding or completed attack.');
 const byId=new Map(context.candidates.map(c=>[c.id,{...c,originAssetId:c.originAssetId??context.candidateDefaults?.originAssetId}])),ids=new Set(),chosen=new Set();
 const steps=raw.steps.map((step,index)=>{
  if(!exact(step,['id','candidateId','dependsOn','rationale','expectedEvidence'])||!/^s[1-6]$/.test(step.id)||ids.has(step.id)||!text(step.rationale,600)||!text(step.expectedEvidence,500)||!Array.isArray(step.dependsOn)||step.dependsOn.some(id=>!ids.has(id))||new Set(step.dependsOn).size!==step.dependsOn.length)reject('invalid step IDs, text or dependency order.');
  const c=byId.get(step.candidateId);if(!c||chosen.has(c.id))reject('unknown, duplicated or out-of-scope candidate.');
  if(!context.request.targetAssetIds.includes(c.targetAssetId)||c.originAssetId!==context.request.originAssetId)reject('target or origin exceeds the selected scope.');
  if(c.impact==='state_change_proposal'&&!context.request.allowStateChangeProposals||c.impact==='disruption_proposal'&&!context.request.allowDisruptionProposals)reject('proposal permission was not granted.');
  if(c.affectedAssetIds?.some(id=>!context.request.targetAssetIds.includes(id)))reject('an affected component is outside scope.');
  if(c.action==='assess_read_access'||c.action==='propose_parameter_test'||c.action==='propose_application_control_test'){
   if(!context.knownReachablePaths.some(p=>p.source===c.originAssetId&&p.target===c.targetAssetId&&p.endpointId===c.endpointId))reject('no direct recorded network path supports this proposed check.');
  }
  if(/confirmed vulnerability|successfully exploited|already compromised|attack succeeded/i.test(step.rationale+' '+step.expectedEvidence))reject('a proposed check is described as an established finding or completed attack.');
  ids.add(step.id);chosen.add(c.id);
  return {...step,sequence:index+1,action:c.action,targetAssetId:c.targetAssetId,originAssetId:c.originAssetId,endpointId:c.endpointId,linkId:c.linkId,knowledgeIds:c.knowledgeIds,sourceIds:c.sourceIds,impact:c.impact,affectedAssetIds:c.affectedAssetIds||[c.targetAssetId],prerequisites:c.prerequisites,
   readiness:['state_change_proposal','disruption_proposal'].includes(c.impact)?'blocked_pending_prerequisites':c.impact==='read_only'?'proposed_read_only_check':'evidence_review_only',executionStatus:'not_executed',prerequisites:c.prerequisites||(c.prerequisiteRefs||[]).map(id=>context.prerequisiteDefinitions[id])};
 });
 return {...raw,steps,validation:{status:'accepted_for_review',executionApproved:false,checks:['schema','scope','grounded_candidates','direct_reachability','proposal_permissions','dependency_order','no_execution_claims']}};
}
