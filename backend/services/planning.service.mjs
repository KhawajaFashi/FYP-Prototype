import {randomUUID,createHash} from 'node:crypto';
import {PackageError} from '../../shared/archive.mjs';
import {PlanningModel} from '../models/planning.model.mjs';
import {PlanningClient} from './planning-client.mjs';
import {buildPlanningContext,validatePlanningRequest} from './planning-context.mjs';
import {validateGeneratedPlan} from './planning-validator.mjs';
import {buildDetailedContext,validateDetailedPlan,rawDetailedPlan,detailHash,DETAIL_VERSION} from './planning-detailed.mjs';
import {reviewDetailedAssumptions} from './planning-assumptions.mjs';
import {isDeepStrictEqual} from 'node:util';
import {normalizeModelOutput} from './planning-semantics.mjs';

// Only expiry during inference may yield an explicitly historical proposal. Mutations still reject it.
export function onlyEvidenceAgeChanged(initial,current){
 const a=current.analysisValidation;
 return !!initial.codeContext&&current.runId===initial.runId&&current.catalog.hash===initial.catalog.hash&&current.discovery.runId===initial.discovery.runId&&
  current.discoveryStaleReason==='snapshot_older_than_five_minutes'&&current.staleReasons?.includes('snapshot_older_than_five_minutes')&&
  current.staleReasons.every(r=>['snapshot_older_than_five_minutes','application_analysis_changed'].includes(r))&&
  a?.runId===initial.codeContext.analysisRunId&&a.inputFingerprint===initial.codeContext.inputFingerprint&&
  Array.isArray(a.staleReasons)&&a.staleReasons.length>0&&a.staleReasons.every(r=>r==='discovery_stale');
}

export class PlanningService {
 constructor(model,runtime,knowledge){this.runtime=runtime;this.knowledge=knowledge;this.store=new PlanningModel(model);this.client=new PlanningClient();}
 generate(id,input){const request=validatePlanningRequest(input);return this.runtime.operation(id,'planning',()=>this.generateNow(id,request));}
 async generateNow(id,request){
  const knowledge=structuredClone(await this.knowledge.latest(id));const {context,hash}=buildPlanningContext(knowledge,request);const runId=randomUUID();
  const detailedContext=buildDetailedContext(knowledge,context),providerContext=detailedContext||context,providerHash=detailedContext?detailHash(detailedContext):hash;
  const answer=await this.client.generate({requestId:runId,contextHash:providerHash,context:providerContext});
  if(answer.requestId!==runId||answer.contextHash!==providerHash||answer.attackExecution!==false||answer.generator?.provider!=='ollama'||typeof answer.generator.model!=='string'||!answer.generator.model||!(/^[a-f0-9]{64}$/).test(answer.generator.modelDigest)||answer.generator.promptVersion!==(detailedContext?DETAIL_VERSION:'crucible-phase4-v1')||!(/^[a-f0-9]{64}$/).test(answer.generator.responseHash)||!Number.isFinite(answer.generator.durationMs)||answer.generator.durationMs<0)throw new PackageError('The model response does not match this planning request. No plan was accepted.',422,'PLAN_REJECTED');
  const detail=detailedContext?validateDetailedPlan(answer.proposal,detailedContext):null;
  if(answer.modelOutput!==undefined&&(typeof answer.modelOutput!=='string'||createHash('sha256').update(answer.modelOutput).digest('hex')!==answer.generator.responseHash))throw new PackageError('Original model output does not match its recorded hash.',422,'PLAN_REJECTED');
  if(answer.modelInput!=null&&(typeof answer.modelInput!=='string'||createHash('sha256').update(answer.modelInput).digest('hex')!==answer.generator.modelInputHash))throw new PackageError('Effective model input does not match its recorded hash.',422,'PLAN_REJECTED');
  if(detail&&answer.modelOutput!==undefined){let same=false;try{same=isDeepStrictEqual(normalizeModelOutput(answer.modelOutput,detailedContext),answer.proposal);}catch{}if(!same)throw new PackageError('Normalized proposal differs from the original model output.',422,'PLAN_REJECTED');}
  const validated=validateGeneratedPlan(detail?{title:detail.title,summary:detail.summary,steps:detail.steps,limitations:detail.limitations}:answer.proposal,context);
  const current=await this.knowledge.latest(id);
  const snapshotBased=current.isStale&&onlyEvidenceAgeChanged(knowledge,current);
  if(current.runId!==knowledge.runId||current.isStale&&!snapshotBased||current.catalog.hash!==knowledge.catalog.hash)throw new PackageError('The source context changed or became stale during generation. Refresh it before planning again.',409,'PLANNING_CONTEXT_STALE');
  const report={schemaVersion:1,reportType:'ai_attack_plan',runId,sandboxId:id,capturedAt:new Date().toISOString(),status:'accepted_for_review',aiGenerated:true,
   knowledgeRunId:knowledge.runId,discoveryRunId:knowledge.discovery.runId,catalogHash:knowledge.catalog.hash,contextHash:hash,request,
   codeAnalysisRunId:knowledge.codeContext?.analysisRunId||null,
   assets:knowledge.assets,networks:knowledge.networks,links:knowledge.links,context,provider:answer.generator,...validated,overview:validated.summary,
   ...(detail?{detailedPlanning:{version:DETAIL_VERSION,context:detailedContext,contextHash:providerHash,tests:detail.tests,modelProposal:structuredClone(answer.proposal),modelOutput:answer.modelOutput??null,modelInput:answer.modelInput??null,reviewFlags:reviewDetailedAssumptions(answer.proposal,detailedContext),validation:'structure_scope_operations_citations_and_required_actions_checked',proseAccuracy:'requires_human_review'}}:{}),
   evidenceQualification:{mode:snapshotBased?'snapshot_based':'current_at_generation',observationsAsOf:knowledge.discovery.capturedAt,recheckedAt:new Date().toISOString(),sourceAndDeploymentUnchanged:true},
   boundaries:{aiPlanning:true,attackExecution:false,networkProbing:false,toolsAvailable:[],automaticFallback:false},
   summary:{steps:validated.steps.length,blockedSteps:validated.steps.filter(s=>s.readiness==='blocked_pending_prerequisites').length,executedSteps:0,...(detail?{detailedTests:detail.tests.length,blockedTests:detail.tests.length}: {})},
   notes:[...(detailedContext?.contracts?.narrativeMode?['Outcome and recovery text is backend-rendered from selected contracts; original modelProposal/modelOutput are retained separately.']:[]),...(snapshotBased?['Evidence aged during inference. This is a snapshot-based proposal, not current network evidence; refresh before current decisions or execution.']:[]),...(context.codeContext?['Joern supplies sampled static CPG evidence, not a complete runtime call chain or effective actor permission.']:[]),'This is an AI-generated proposal validated against recorded evidence, not proof of a vulnerability or an approved executable plan.','Natural-language rationale still requires review. The validator establishes structural grounding and scope, not the truth of every model sentence.','No model tool calls, shell commands or attack executor are connected.']};
  await this.store.save(id,report);await this.runtime.recordEvent(id,'plan_generated',{runId,knowledgeRunId:knowledge.runId,contextHash:hash,steps:validated.steps.length,model:answer.generator.model});
  return {...report,isStale:!!snapshotBased,staleReasons:snapshotBased?['evidence_aged_during_generation']:[]};
 }
 async latest(id){
  const plan=await this.store.latest(id);const staleReasons=plan.evidenceQualification?.mode==='snapshot_based'?['evidence_aged_during_generation']:[];
  if(plan.detailedPlanning&&!plan.detailedPlanning.reviewFlags)plan.detailedPlanning={...plan.detailedPlanning,reviewFlags:reviewDetailedAssumptions(rawDetailedPlan(plan),plan.detailedPlanning.context)};
  try{const k=await this.knowledge.latest(id);if(k.runId!==plan.knowledgeRunId)staleReasons.push('newer_security_context');if(k.isStale)staleReasons.push('source_context_stale');if(k.catalog.hash!==plan.catalogHash)staleReasons.push('catalog_changed');}catch{staleReasons.push('source_context_unavailable');}
  return {...plan,isStale:staleReasons.length>0,staleReasons};
 }
 status(){return this.client.status();}
 history(id){return this.store.history(id);}
}
