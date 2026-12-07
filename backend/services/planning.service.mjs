import {randomUUID} from 'node:crypto';
import {PackageError} from '../../shared/archive.mjs';
import {PlanningModel} from '../models/planning.model.mjs';
import {PlanningClient} from './planning-client.mjs';
import {buildPlanningContext,validatePlanningRequest} from './planning-context.mjs';
import {validateGeneratedPlan} from './planning-validator.mjs';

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
  const answer=await this.client.generate({requestId:runId,contextHash:hash,context});
  if(answer.requestId!==runId||answer.contextHash!==hash||answer.attackExecution!==false||answer.generator?.provider!=='ollama'||typeof answer.generator.model!=='string'||!answer.generator.model||!(/^[a-f0-9]{64}$/).test(answer.generator.modelDigest)||answer.generator.promptVersion!=='crucible-phase4-v1'||!(/^[a-f0-9]{64}$/).test(answer.generator.responseHash)||!Number.isFinite(answer.generator.durationMs)||answer.generator.durationMs<0)throw new PackageError('The model response does not match this planning request. No plan was accepted.',422,'PLAN_REJECTED');
  const validated=validateGeneratedPlan(answer.proposal,context);
  const current=await this.knowledge.latest(id);
  const snapshotBased=current.isStale&&onlyEvidenceAgeChanged(knowledge,current);
  if(current.runId!==knowledge.runId||current.isStale&&!snapshotBased||current.catalog.hash!==knowledge.catalog.hash)throw new PackageError('The source context changed or became stale during generation. Refresh it before planning again.',409,'PLANNING_CONTEXT_STALE');
  const report={schemaVersion:1,reportType:'ai_attack_plan',runId,sandboxId:id,capturedAt:new Date().toISOString(),status:'accepted_for_review',aiGenerated:true,
   knowledgeRunId:knowledge.runId,discoveryRunId:knowledge.discovery.runId,catalogHash:knowledge.catalog.hash,contextHash:hash,request,
   codeAnalysisRunId:knowledge.codeContext?.analysisRunId||null,
   assets:knowledge.assets,networks:knowledge.networks,links:knowledge.links,context,provider:answer.generator,...validated,overview:validated.summary,
   evidenceQualification:{mode:snapshotBased?'snapshot_based':'current_at_generation',observationsAsOf:knowledge.discovery.capturedAt,recheckedAt:new Date().toISOString(),sourceAndDeploymentUnchanged:true},
   boundaries:{aiPlanning:true,attackExecution:false,networkProbing:false,toolsAvailable:[],automaticFallback:false},
   summary:{steps:validated.steps.length,blockedSteps:validated.steps.filter(s=>s.readiness==='blocked_pending_prerequisites').length,executedSteps:0},
   notes:[...(snapshotBased?['Evidence aged during inference. This is a snapshot-based proposal, not current network evidence; refresh before current decisions or execution.']:[]),...(context.codeContext?['Joern supplies sampled static CPG evidence, not a complete runtime call chain or effective actor permission.']:[]),'This is an AI-generated proposal validated against recorded evidence, not proof of a vulnerability or an approved executable plan.','Natural-language rationale still requires review. The validator establishes structural grounding and scope, not the truth of every model sentence.','No model tool calls, shell commands or attack executor are connected.']};
  await this.store.save(id,report);await this.runtime.recordEvent(id,'plan_generated',{runId,knowledgeRunId:knowledge.runId,contextHash:hash,steps:validated.steps.length,model:answer.generator.model});
  return {...report,isStale:!!snapshotBased,staleReasons:snapshotBased?['evidence_aged_during_generation']:[]};
 }
 async latest(id){
  const plan=await this.store.latest(id);const staleReasons=plan.evidenceQualification?.mode==='snapshot_based'?['evidence_aged_during_generation']:[];
  try{const k=await this.knowledge.latest(id);if(k.runId!==plan.knowledgeRunId)staleReasons.push('newer_security_context');if(k.isStale)staleReasons.push('source_context_stale');if(k.catalog.hash!==plan.catalogHash)staleReasons.push('catalog_changed');}catch{staleReasons.push('source_context_unavailable');}
  return {...plan,isStale:staleReasons.length>0,staleReasons};
 }
 status(){return this.client.status();}
 history(id){return this.store.history(id);}
}
