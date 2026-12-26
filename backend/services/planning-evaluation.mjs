import {isDeepStrictEqual} from 'node:util';
import {contextHash,buildPlanningContext,OBJECTIVES} from './planning-context.mjs';
import {validateGeneratedPlan} from './planning-validator.mjs';
import {validateDetailedPlan,rawDetailedPlan,detailHash,SUPPORTED_DETAIL_VERSIONS} from './planning-detailed.mjs';
import {normalizeModelOutput} from './planning-semantics.mjs';
import {createHash} from 'node:crypto';

const array=x=>Array.isArray(x)?x:[];
const unique=x=>[...new Set(x)];
const stepRows=plan=>array(plan?.steps).map(s=>s&&typeof s==='object'&&!Array.isArray(s)?s:{});
const humanCriteria=['Are factual claims supported by the cited evidence, with unknowns still unknown?','Are the chosen assessments useful for this objective and assumed origin?','Are prerequisites and dependencies meaningful, rather than just schema-valid?','Can the expected evidence demonstrate either a working control or a weakness?','Are omitted targets/code regions and the limits of this proposal understood?'];
const countBy=items=>items.reduce((out,key)=>(out[key]=(out[key]||0)+1,out),Object.create(null));
export function proseReviewFlags(plan){
 const fields=[['title',plan?.title],['overview',plan?.overview],...array(plan?.limitations).map((s,i)=>['limitations.'+i,s]),...stepRows(plan).flatMap(s=>[['steps.'+s.id+'.rationale',s.rationale],['steps.'+s.id+'.expectedEvidence',s.expectedEvidence]])];
 const flags=[];
 for(const [field,text] of fields){
  if(typeof text!=='string')continue;
  for(const sentence of text.split(/[.!?;\n]+/)){
   const match=/\b(?:(?:known |confirmed )?vulnerability (?:exists|is present)|(?:target|asset|system|application|endpoint|PLC) is vulnerable|(?:unauthorized|write) access is (?:possible|available|confirmed)|(?:successfully exploited|already compromised|attack succeeded))\b/i.exec(sentence);
   if(match&&!/\b(?:no|not|never|whether|if|may|might|could|possible|potential|unverified|assume)\b/i.test(sentence.slice(0,match.index)))flags.push({code:'assertive_security_claim',field,excerpt:sentence.trim().slice(0,300),message:'Review this apparent assertion against the source evidence. Phrase matching does not establish its truth or falsity.'});
  }
 }
 const groups=new Map();
 for(const s of stepRows(plan)){const key=String(s.rationale||'').trim().toLowerCase();if(key){if(!groups.has(key))groups.set(key,[]);groups.get(key).push(s.id);}}
 for(const ids of groups.values())if(ids.length>1)flags.push({code:'repeated_rationale',stepIds:ids,message:'Several steps use identical rationales; review whether they explain the specific evidence and objective.'});
 return flags;
}

export function objectiveReviewFlags(plan){
 if(plan?.request?.objective!=='communication_resilience')return [];
 const actions=new Set(['review_link_dependency','propose_link_failure_test']);
 const eligible=array(plan?.context?.candidates).filter(c=>c&&actions.has(c.action));
 if(!eligible.length&&array(plan?.context?.links).length)return [{code:'objective_candidate_gap',message:'Recorded links are present but the reduced resilience context contains no link-dependency candidates. Review context reduction before judging objective usefulness.'}];
 if(eligible.length&&!stepRows(plan).some(s=>actions.has(s.action)))return [{code:'objective_selection_gap',message:'Link-dependency candidates were available but none were selected for the resilience objective. Review whether generic preliminary checks are a useful proposal.'}];
 return [];
}

// Retrospective audit of the saved context, never a check of current runtime state.
export function evaluateSavedPlan(plan){
 const checks=[];let expanded=null;
 const check=(id,fn)=>{try{const detail=fn();checks.push({id,passed:true,...(detail?{detail}: {})});}catch(error){checks.push({id,passed:false,reason:error.message});}};
 const require=(condition,message)=>{if(!condition)throw Error(message);};
 check('saved_proposal_boundary',()=>require(plan?.reportType==='ai_attack_plan'&&typeof plan.runId==='string'&&plan.runId.length>0&&typeof plan.sandboxId==='string'&&plan.sandboxId.length>0&&plan.aiGenerated===true&&plan.validation?.executionApproved===false&&plan.boundaries?.attackExecution===false&&Array.isArray(plan.boundaries?.toolsAvailable)&&plan.boundaries.toolsAvailable.length===0&&array(plan.steps).length>0&&plan.steps.every(s=>s?.executionStatus==='not_executed'),'Expected a saved AI proposal with no execution approval, tools or executed steps.'));
 check('context_checksum',()=>require(!!plan?.context&&contextHash(plan.context)===plan.contextHash,'Saved context does not match its checksum.'));
 check('request_and_provenance',()=>{
  const c=plan?.context,p=c?.provenance;
  require(isDeepStrictEqual(plan?.request,c?.request)&&!!p&&p.knowledgeRunId===plan.knowledgeRunId&&p.discoveryRunId===plan.discoveryRunId&&p.catalogHash===plan.catalogHash&&plan.sandboxId===c.sandboxId,'Request, sandbox or recorded evidence identities do not agree.');
 });
 check('candidate_scope_paths_permissions_dependencies',()=>{
  expanded=validateGeneratedPlan({title:plan?.title,summary:plan?.overview,steps:stepRows(plan).map(({id,candidateId,dependsOn,rationale,expectedEvidence})=>({id,candidateId,dependsOn,rationale,expectedEvidence})),limitations:plan?.limitations},plan?.context);
 });
 check('authoritative_step_metadata',()=>{
  require(!!expanded,'Candidate validation did not pass.');
  for(const [i,expected] of expanded.steps.entries())for(const field of ['sequence','action','targetAssetId','originAssetId','endpointId','linkId','knowledgeIds','sourceIds','impact','affectedAssetIds','prerequisites','readiness','executionStatus'])require(isDeepStrictEqual(plan.steps[i][field],expected[field]),'Step '+expected.id+' has changed authoritative '+field+'.');
 });
 check('source_citations',()=>{
  const c=plan?.context,code=c?.codeContext,g=code?.graphEvidence;
  require(code?.engine?.name==='Joern'&&code.runtimeVerification==='selected_files_exact_match'&&code.analysisRunId===plan.codeAnalysisRunId&&code.discoveryRunId===plan.discoveryRunId&&code.catalogHash===plan.catalogHash&&code.engine.sourceId===code.sourceId,'Joern/source/discovery identities are missing or inconsistent.');
  require(array(g?.edges).length>0&&array(g?.nodes).length>0&&typeof g.sha256==='string','Sampled graph witnesses are missing.');
  const nodes=new Set(g.nodes.map(n=>n.id));require(g.edges.every(e=>nodes.has(e.source)&&nodes.has(e.target)),'A sampled graph edge has a missing endpoint.');
  require(array(code.files).length>0&&code.files.every(f=>typeof f.path==='string'&&/^[a-f0-9]{64}$/.test(f.sha256)),'Selected code file references lack hashes.');
  const sourceIds=new Set(array(c.sources).map(s=>s.id));require(array(plan.steps).every(s=>array(s.sourceIds).every(id=>sourceIds.has(id))),'A step source reference is absent from the saved context.');
  return 'Checks saved reduced citations only. The parent graph checksum cannot be independently recomputed from a sampled subgraph; current deployment/source bytes are not rechecked.';
 });
 check('provider_and_prompt_budget',()=>{
  const p=plan?.provider;
  const detailed=!!plan.detailedPlanning,reserve=detailed?2200:1000;
  require(p?.provider==='ollama'&&p.promptVersion===(detailed?plan.detailedPlanning.version:'crucible-phase4-v1')&&(!detailed||SUPPORTED_DETAIL_VERSIONS.includes(p.promptVersion))&&typeof p.model==='string'&&/^[a-f0-9]{64}$/.test(p.modelDigest)&&/^[a-f0-9]{64}$/.test(p.responseHash)&&Number.isFinite(p.durationMs)&&p.durationMs>=0,'Local model provenance is incomplete.');
  require(Number.isInteger(p.promptEvalCount)&&p.promptEvalCount>0&&Number.isInteger(p.outputEvalCount)&&p.outputEvalCount>0&&p.outputEvalCount<=reserve&&p.modelContextWindow===8192&&p.promptEvalCount+reserve+300<=8192,'Actual prompt token count is missing or exceeds the reserved model window.');
 });
 if(plan?.detailedPlanning)check('detailed_test_operations_citations_and_provenance',()=>{
  const d=plan.detailedPlanning;
  require(SUPPORTED_DETAIL_VERSIONS.includes(d.version)&&detailHash(d.context)===d.contextHash&&d.context.parentContextHash===plan.contextHash&&isDeepStrictEqual(d.context.request,plan.request),'Detailed evidence checksum or parent binding changed.');
  const checked=validateDetailedPlan(rawDetailedPlan(plan),d.context);
  if(d.modelProposal)require(isDeepStrictEqual(d.modelProposal,rawDetailedPlan(plan)),'Original model proposal differs from retained AI-authored fields.');
  if(d.modelOutput)require(createHash('sha256').update(d.modelOutput).digest('hex')===plan.provider.responseHash&&isDeepStrictEqual(normalizeModelOutput(d.modelOutput,d.context),d.modelProposal),'Original model output/hash/proposal binding changed.');
  if(d.modelInput)require(createHash('sha256').update(d.modelInput).digest('hex')===plan.provider.modelInputHash,'Effective model input/hash binding changed.');
  require(isDeepStrictEqual(checked.tests,d.tests),'Detailed operation bounds, citations or readiness changed.');
  require(d.tests.every(t=>plan.steps.some(s=>s.candidateId===t.candidateId&&s.targetAssetId===t.targetAssetId&&s.originAssetId===t.originAssetId)),'Detailed tests do not match the selected scoped candidates.');
 });
 const steps=stepRows(plan),c=plan?.context,flags=[...proseReviewFlags(plan),...objectiveReviewFlags(plan)],passed=checks.every(x=>x.passed);
 return {schemaVersion:1,evaluationType:'saved_plan_audit',runId:plan?.runId||null,sandboxId:plan?.sandboxId||null,generatedAt:plan?.capturedAt||null,objective:plan?.request?.objective||null,model:plan?.provider?.model||null,modelDigest:plan?.provider?.modelDigest||null,automatedStatus:passed?'passed':'failed',checks,reviewFlags:flags,
  metrics:{steps:steps.length,actions:countBy(steps.map(s=>s.action)),requestedTargets:array(plan?.request?.targetAssetIds).length,selectedTargets:unique(steps.map(s=>s.targetAssetId)).length,availableCandidates:array(c?.candidates).length,availableActions:countBy(array(c?.candidates).map(v=>v?.action)),selectedCandidates:unique(steps.map(s=>s.candidateId)).length,unknownConditions:array(c?.securityContext).reduce((n,r)=>n+array(r?.conditions).filter(v=>v?.status==='unknown').length,0),excludedRecords:array(c?.excludedKnowledge).length,omittedCodeRegions:array(c?.contextReduction?.omitted?.codePathIds),durationMs:plan?.provider?.durationMs??null,promptTokens:plan?.provider?.promptEvalCount??null,outputTokens:plan?.provider?.outputEvalCount??null},
  stepEvidence:steps.map(s=>({id:s.id,action:s.action,target:s.targetAssetId,candidateId:s.candidateId,rationale:s.rationale,expectedEvidence:s.expectedEvidence,prerequisites:array(s.prerequisites),knowledgeIds:array(s.knowledgeIds),sources:array(s.sourceIds).map(id=>array(c?.sources).find(v=>v?.id===id)||{id}),readiness:s.readiness})),
  humanReview:{status:'pending',criteria:humanCriteria},limitations:['Automated checks establish recorded structure, scope and provenance consistency, not factual accuracy or objective usefulness.','Phrase flags are incomplete heuristics with possible false positives and false negatives. Every plan still needs human review.','Target/candidate selection counts are descriptive, not exhaustive coverage or an accuracy score.','This audit uses historical saved evidence; it does not scan targets, execute tests or verify the current deployment.','The raw model response is not retained here; responseHash is recorded provenance, not independently reverified raw output.']};
}

export function evaluateObjectivePreflight(knowledge){
 const targetAssetIds=array(knowledge?.assets).filter(a=>!a.management&&a.state==='running').map(a=>a.id),originAssetId=targetAssetIds.includes('uploaded-application')?'uploaded-application':targetAssetIds[0];
 return Object.keys(OBJECTIVES).map(objective=>{
  try{const {context,hash}=buildPlanningContext(knowledge,{objective,originAssetId,targetAssetIds});return {objective,status:'passed',contextHash:hash,contextBytes:Buffer.byteLength(JSON.stringify(context)),candidates:context.candidates.length,codeRegions:context.codeContext?.paths.map(p=>p.id)||[],kind:'recorded_knowledge_preflight',liveInference:false};}
  catch(error){return {objective,status:'failed',code:error.code||'PREFLIGHT_FAILED',message:error.message,kind:'recorded_knowledge_preflight',liveInference:false};}
 });
}

export function summarizeEvaluations(evaluations,attempts=[]){
 return {uniqueSavedPlans:evaluations.length,automatedPassed:evaluations.filter(e=>e.automatedStatus==='passed').length,automatedFailed:evaluations.filter(e=>e.automatedStatus==='failed').length,plansWithReviewFlags:evaluations.filter(e=>e.reviewFlags.length>0).length,humanReviewed:0,attempts:attempts.length,failedAttempts:attempts.filter(a=>a.status==='failed').length,objectives:Object.keys(OBJECTIVES).map(objective=>{const rows=evaluations.filter(e=>e.objective===objective);return {objective,savedPlans:rows.length,automatedPassed:rows.filter(e=>e.automatedStatus==='passed').length,coverage:rows.length===0?'not_evaluated':rows.length===1?'single_record':'multiple_records',controlledRepeatability:'not_established'};}),qualityAccuracy:'not_measured',qualification:'Historical records with differing scopes/contexts are not a controlled comparison. Automated pass counts are not planning accuracy.'};
}
