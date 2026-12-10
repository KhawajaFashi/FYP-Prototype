import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {readFile,writeFile,mkdir,stat} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {evaluateSavedPlan,evaluateObjectivePreflight,summarizeEvaluations} from '../backend/services/planning-evaluation.mjs';
import {OBJECTIVES,buildPlanningContext} from '../backend/services/planning-context.mjs';
import {requestWithDeadline} from '../shared/http-request.mjs';
import {renderEvaluationReport} from './phase4-evaluation-report.mjs';

const root=fileURLToPath(new URL('..',import.meta.url));
export function parseEvaluationArgs(args){
 const options={live:false,runs:1,objectives:Object.keys(OBJECTIVES),plans:[],base:'http://127.0.0.1:5000'};
 const valued=new Map([['--sandbox','sandboxId'],['--runs','runs'],['--objectives','objectives'],['--output','output'],['--knowledge','knowledge'],['--base','base']]);
 for(let i=0;i<args.length;i++){
  const arg=args[i];if(arg==='--live'){options.live=true;continue;}if(arg==='--help'){options.help=true;continue;}
  if(arg==='--plan'){if(!args[i+1]||args[i+1].startsWith('--'))throw Error('--plan requires a file path.');options.plans.push(args[++i]);continue;}
  if(!valued.has(arg)||!args[i+1]||args[i+1].startsWith('--'))throw Error('Unknown or incomplete evaluation option: '+arg);
  options[valued.get(arg)]=args[++i];
 }
 options.runs=Number(options.runs);if(!Number.isInteger(options.runs)||options.runs<1||options.runs>5)throw Error('Choose 1–5 repetitions per objective.');
 if(typeof options.objectives==='string')options.objectives=options.objectives.split(',');
 if(!options.objectives.length||new Set(options.objectives).size!==options.objectives.length||options.objectives.some(o=>!Object.hasOwn(OBJECTIVES,o)))throw Error('Choose distinct supported Phase 4 objectives.');
 const url=new URL(options.base);if(url.protocol!=='http:'||!['127.0.0.1','localhost'].includes(url.hostname)||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw Error('Use a local backend HTTP URL without credentials or paths.');options.base=url.origin;
 if(options.live&&(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(options.sandboxId||'')||options.plans.length||options.knowledge))throw Error('Live evaluation requires --sandbox UUID and cannot mix saved input files.');
 if(!options.live&&(options.sandboxId||args.includes('--runs')||args.includes('--objectives')))throw Error('Sandbox, repetition and objective options require explicit --live mode.');
 if(options.plans.length>100)throw Error('Use at most 100 saved-plan input files.');
 return options;
}

export async function loadBoundedJson(filename){
 const size=(await stat(filename)).size;if(size>2*1024*1024)throw Error('Evaluation input exceeds 2 MiB: '+filename);
 return JSON.parse(await readFile(filename,'utf8'));
}
const immutableView=p=>{p=p||{};return ({runId:p.runId,sandboxId:p.sandboxId,capturedAt:p.capturedAt,title:p.title,overview:p.overview,steps:p.steps,limitations:p.limitations,context:p.context,contextHash:p.contextHash,request:p.request,provider:p.provider,knowledgeRunId:p.knowledgeRunId,discoveryRunId:p.discoveryRunId,catalogHash:p.catalogHash,codeAnalysisRunId:p.codeAnalysisRunId,boundaries:p.boundaries,validation:p.validation,aiGenerated:p.aiGenerated,reportType:p.reportType});};
export function evaluateCorpus(inputs){
 const seen=new Map(),evaluations=[],inputIssues=[];
 for(const {filename,plan} of inputs){
  const key=plan?.runId&&plan?.sandboxId?plan.sandboxId+'|'+plan.runId:filename;
  if(seen.has(key)){
   const prior=seen.get(key);
   if(!isDeepStrictEqual(immutableView(prior.plan),immutableView(plan))){prior.evaluation.automatedStatus='failed';prior.evaluation.checks.push({id:'duplicate_record_consistency',passed:false,reason:'Conflicting copies of the same saved run were supplied.'});inputIssues.push({code:'conflicting_duplicate',message:'Conflicting copies of run '+plan.runId+': '+prior.filename+' and '+filename});}
   else inputIssues.push({code:'duplicate_skipped',message:'Duplicate export skipped: '+filename+' (run '+plan.runId+').'});
   continue;
  }
  const evaluation=evaluateSavedPlan(plan);evaluation.input=filename;evaluations.push(evaluation);seen.set(key,{filename,plan,evaluation});
 }
 return {evaluations,inputIssues};
}

// API operations are serialized. Each attempt refreshes evidence before inference.
// This runner cannot execute steps, restart containers or send pump/valve commands.
export async function runLiveEvaluation({api,sandboxId,runs=1,objectives=Object.keys(OBJECTIVES),checkpoint=async()=>{},save=async()=>{}}){
 const attempts=[],evaluations=[];
 for(const objective of objectives)for(let repetition=1;repetition<=runs;repetition++){
  const attempt={objective,repetition,status:'running',stage:'discovery',startedAt:new Date().toISOString(),stages:[]};attempts.push(attempt);await checkpoint({attempts,evaluations});
  const stage=async(name,fn)=>{attempt.stage=name;await checkpoint({attempts,evaluations});const result=await fn();attempt.stages.push({stage:name,completedAt:new Date().toISOString()});return result;};
  try{
   const discovery=await stage('discovery',()=>api('/discovery',{}));if(discovery.status!=='complete')throw Error('Discovery is incomplete; inference was not requested.');
   await stage('source_analysis',()=>api('/analysis',{}));
   const knowledge=await stage('security_context',()=>api('/knowledge',{}));await save(attempt,'knowledge',knowledge);
   const targets=knowledge.assets.filter(a=>!a.management&&a.state==='running').map(a=>a.id);
   const request={objective,originAssetId:targets.includes('uploaded-application')?'uploaded-application':targets[0],targetAssetIds:targets,allowStateChangeProposals:false,allowDisruptionProposals:false};
   const expected=await stage('context_preflight',async()=>buildPlanningContext(knowledge,request));
   const plan=await stage('inference_and_validation',()=>api('/plans',request));await save(attempt,'plan',plan);
   if(plan.sandboxId!==sandboxId||plan.request?.objective!==objective||plan.knowledgeRunId!==knowledge.runId||plan.discoveryRunId!==knowledge.discovery.runId||plan.contextHash!==expected.hash)throw Error('Backend returned a plan that does not match this attempt and its refreshed evidence.');
   if(evaluations.some(e=>e.runId===plan.runId&&e.sandboxId===plan.sandboxId))throw Error('Backend reused a saved plan instead of returning a new attempt.');
   const evaluation=evaluateSavedPlan(plan);evaluations.push(evaluation);attempt.runId=plan.runId;attempt.contextHash=plan.contextHash;attempt.status=evaluation.automatedStatus==='passed'?'passed':'failed';
   if(attempt.status==='failed')attempt.error={code:'EVALUATION_FAILED',message:'A saved proposal failed the retrospective automated checks.'};
  }catch(error){attempt.status='failed';attempt.error={code:error.code||'EVALUATION_ATTEMPT_FAILED',message:error.message};}
  attempt.finishedAt=new Date().toISOString();await checkpoint({attempts,evaluations});
 }
 return {attempts,evaluations};
}

export function createLocalEvaluationApi({base,sandboxId,transport=requestWithDeadline,onRequest=route=>console.log('Phase 4 evaluation: '+route)}){
 const local=parseEvaluationArgs(['--live','--sandbox',sandboxId,'--base',base]);
 return async(route,body)=>{
  if(!['/discovery','/analysis','/knowledge','/plans'].includes(route))throw Error('Evaluation cannot invoke this backend operation.');
  onRequest(route);
  const response=await transport(local.base+'/api/sandboxes/'+sandboxId+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(route==='/plans'?540000:300000),maxResponseBytes:route==='/analysis'?16*1024*1024:2*1024*1024});
  let data;try{data=await response.json();}catch{throw Object.assign(Error('Backend returned an unreadable evaluation response.'),{code:'BACKEND_RESPONSE_INVALID'});}
  if(!response.ok)throw Object.assign(Error(data?.message||(typeof data?.error==='string'?data.error:data?.error?.message)||'Backend returned '+response.status),{code:data?.code||'BACKEND_ERROR'});
  if(!data||typeof data!=='object'||Array.isArray(data))throw Object.assign(Error('Backend returned an invalid evaluation response.'),{code:'BACKEND_RESPONSE_INVALID'});
  return data;
 };
}

export async function main(args=process.argv.slice(2)){
 const options=parseEvaluationArgs(args);
 if(options.help){console.log('Saved plans: npm run evaluate:phase4 -- [--plan path.json ...] [--knowledge path.json] [--output directory]\nNew inference: npm run evaluate:phase4 -- --live --sandbox UUID [--runs 1..5] [--objectives attack_surface,control_authorization,communication_resilience]\nLive mode refreshes Analysis before each attempt, uses only the local backend, and executes no plan steps.');return;}
 const output=path.resolve(options.output||path.join(root,'docs/phase4-evaluation-evidence',new Date().toISOString().replace(/[:.]/g,'-')+'-'+randomUUID().slice(0,8)));
 await mkdir(output,{recursive:true});
 const report={schemaVersion:1,reportType:'phase4_evaluation',generatedAt:new Date().toISOString(),mode:options.live?'new_live_inference':'historical_saved_plan_audit',evaluations:[],inputIssues:[],preflight:[],attempts:[]};
 async function checkpoint(values={}){Object.assign(report,values);report.summary=summarizeEvaluations(report.evaluations,report.attempts);await writeFile(path.join(output,'report.json'),JSON.stringify(report,null,2)+'\n');await writeFile(path.join(output,'report.html'),renderEvaluationReport(report));}
 if(options.live){
  report.configuration={sandboxId:options.sandboxId,runsPerObjective:options.runs,objectives:options.objectives,base:options.base,impactProposals:false};await checkpoint();
  const api=createLocalEvaluationApi({base:options.base,sandboxId:options.sandboxId});
  await runLiveEvaluation({api,sandboxId:options.sandboxId,runs:options.runs,objectives:options.objectives,checkpoint,save:async(a,name,data)=>{const folder=path.join(output,a.objective+'-'+a.repetition);await mkdir(folder,{recursive:true});await writeFile(path.join(folder,name+'.json'),JSON.stringify(data,null,2)+'\n');}});
 }else{
  const plans=options.plans.length?options.plans:['docs/phase4-joern-evidence/plan.json','docs/planning-workflow-evidence/live/plan.json','docs/source-verification-evidence/recovery-v4/live/plan.json'].map(p=>path.join(root,p));
  const inputs=[];
  for(const filename of plans){try{inputs.push({filename:path.resolve(filename),plan:await loadBoundedJson(filename)});}catch(error){report.inputIssues.push({code:'input_unreadable',message:filename+': '+error.message});}}
  const corpus=evaluateCorpus(inputs);report.evaluations=corpus.evaluations;report.inputIssues.push(...corpus.inputIssues);
  try{const knowledge=await loadBoundedJson(options.knowledge||path.join(root,'docs/phase4-joern-evidence/knowledge.json'));report.preflight=evaluateObjectivePreflight(knowledge);}catch(error){report.inputIssues.push({code:'preflight_input_unreadable',message:error.message});}
 }
 await checkpoint();console.log('Evaluation report: '+path.join(output,'report.html'));console.log(JSON.stringify(report.summary,null,2));
 if(report.summary.automatedFailed||report.summary.failedAttempts||report.inputIssues.some(i=>i.code!=='duplicate_skipped')||report.preflight.some(p=>p.status==='failed'))process.exitCode=1;
 return report;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(error=>{console.error(error.message);process.exitCode=1;});
