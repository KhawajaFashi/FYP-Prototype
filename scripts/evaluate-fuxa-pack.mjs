import {readFile,writeFile,mkdir} from 'node:fs/promises';import path from 'node:path';import {randomUUID,createHash} from 'node:crypto';
import {createLocalEvaluationApi} from './evaluate-phase4.mjs';
import {prepareFuxaCase} from './fuxa-evaluation-cases.mjs';
import {renderFuxaEvaluation} from './fuxa-evaluation-report.mjs';
import {validateDetailedPlan,detailHash,DETAIL_VERSION} from '../backend/services/planning-detailed.mjs';
import {validateGeneratedPlan} from '../backend/services/planning-validator.mjs';
import {reviewDetailedAssumptions} from '../backend/services/planning-assumptions.mjs';
import {projectedNarrative,projectOutcomeRecovery,normalizeModelOutput} from '../backend/services/planning-semantics.mjs';
import {isDeepStrictEqual} from 'node:util';
import {requestWithDeadline} from '../shared/http-request.mjs';

const args=process.argv.slice(2),option=name=>{const i=args.indexOf(name);return i<0?null:args[i+1];};
const live=args.includes('--live'),collect=args.includes('--collect'),resume=args.includes('--resume');
const output=path.resolve(option('--output')||'output/fuxa-evaluation-2026-12-11');
const baseFile=path.resolve(option('--base')||'evaluation/fuxa/fixtures/base-knowledge.json');
const pack=JSON.parse(await readFile(option('--pack')||'evaluation/fuxa/pack.json','utf8'));
const identityFixture=option('--identity-fixture')?JSON.parse(await readFile(option('--identity-fixture'),'utf8')):null;
const selectedIds=option('--cases')?.split(',');
if(selectedIds&&selectedIds.some(id=>!pack.cases.some(c=>c.id===id)))throw Error('Unknown --cases ID');
const scenarios=pack.cases.filter(c=>!selectedIds||selectedIds.includes(c.id));
const hash=value=>createHash('sha256').update(typeof value==='string'?value:JSON.stringify(value)).digest('hex');
await mkdir(output,{recursive:true});
if(collect){
 const sandboxId=option('--sandbox');if(!sandboxId)throw Error('--collect requires --sandbox UUID');
 const api=createLocalEvaluationApi({base:'http://127.0.0.1:5000',sandboxId});
 await api('/discovery',{});await api('/analysis',{});const k=await api('/knowledge',{});
 if(k.isStale||k.codeContext?.configuration.operationEvidence?.status!=='verified_selected_source')throw Error('Collect fresh verified operation evidence first.');
 await mkdir(path.dirname(baseFile),{recursive:true});await writeFile(baseFile,JSON.stringify(k,null,2)+'\n');
 console.log('Pinned source evidence: '+baseFile);
}
const base=JSON.parse(await readFile(baseFile,'utf8')),baseHash=hash(base),packHash=hash(pack),adapterSource=await readFile('planner/app.py','utf8'),adapterHash=hash(adapterSource);
const harnessFiles=['scripts/evaluate-fuxa-pack.mjs','scripts/fuxa-evaluation-cases.mjs','scripts/fuxa-evaluation-report.mjs','scripts/build-fuxa-control-references.mjs','evaluation/fuxa/control-reference-specs-v1.json','planner/control_examples.json','planner/control_guidance.py','backend/services/planning-context.mjs','backend/services/planning-budget.mjs','backend/services/planning-code-evidence.mjs','backend/services/planning-detailed.mjs','backend/services/planning-contracts.mjs','backend/services/planning-semantics.mjs','backend/services/planning-assumptions.mjs','backend/services/planning-validator.mjs'];
const harnessSources=await Promise.all(harnessFiles.map(async file=>({file,source:await readFile(file,'utf8')})));
const harnessHash=hash(harnessSources);
const report={schemaVersion:2,packId:pack.id,packHash,baseHash,adapterHash,harnessHash,selectedCaseIds:scenarios.map(c=>c.id),generatedAt:new Date().toISOString(),mode:live?'real_model_on_controlled_fixtures':'preflight_only',fineTuned:false,executedTestActions:0,results:[]};
report.identityFixtureHash=identityFixture?hash(identityFixture):null;
const getStatus=async()=>{const r=await fetch('http://127.0.0.1:8001/v1/status',{signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('Local planner status unavailable');return r.json();};
if(live){report.model=await getStatus();if(!report.model.available)throw Error('Configured local model is unavailable');if(report.model.controlExamplesHash!==hash(await readFile('planner/control_examples.json','utf8')))throw Error('Running reference examples differ from the frozen source bundle.');if(report.model.controlGuidanceHash!==hash(await readFile('planner/control_guidance.py','utf8')))throw Error('Running control guidance differs from frozen source.');}
if(resume){const prior=JSON.parse(await readFile(path.join(output,'report.json'),'utf8'));if(prior.packHash!==packHash||prior.baseHash!==baseHash||prior.adapterHash!==adapterHash||prior.harnessHash!==harnessHash||prior.identityFixtureHash!==report.identityFixtureHash||hash(prior.selectedCaseIds)!==hash(report.selectedCaseIds)||prior.mode!==report.mode||prior.model?.digest!==report.model?.digest)throw Error('Cannot resume across changed pack, evidence, harness, identity fixture, case selection, adapter or model.');report.results=prior.results.filter(r=>r.status!=='running');}
else if(await readFile(path.join(output,'report.json'),'utf8').then(()=>true,()=>false))throw Error('Output already contains a report; use a new directory or --resume.');
async function checkpoint(){
 const rows=report.results;report.summary={total:scenarios.length,completed:rows.filter(r=>r.status!=='running').length,inferenceAttempts:rows.filter(r=>r.inferenceRequested).length,structurallyAccepted:rows.filter(r=>r.status==='accepted_for_review').length,expectedGatesVerified:rows.filter(r=>r.status==='expected_gate_verified').length,rejectedOrFailed:rows.filter(r=>['validation_rejected','provider_failed','unexpected_preflight','unexpected_generation','integrity_failed'].includes(r.status)).length,casesWithReviewFlags:rows.filter(r=>r.reviewFlags?.length).length,humanAccuracyMeasured:false};
 await writeFile(path.join(output,'report.json'),JSON.stringify(report,null,2)+'\n');await writeFile(path.join(output,'report.html'),renderFuxaEvaluation(report));
}
await writeFile(path.join(output,'adapter-source.py'),adapterSource);await writeFile(path.join(output,'pack.json'),JSON.stringify(pack,null,2));await checkpoint();
await writeFile(path.join(output,'harness-sources.json'),JSON.stringify(harnessSources,null,2));
await writeFile(path.join(output,'control_examples.json'),await readFile('planner/control_examples.json','utf8'));
await writeFile(path.join(output,'control_guidance.py'),await readFile('planner/control_guidance.py','utf8'));
await writeFile(path.join(output,'base-knowledge.json'),JSON.stringify(base,null,2));
if(identityFixture)await writeFile(path.join(output,'identity-evidence.json'),JSON.stringify(identityFixture,null,2));
for(const scenario of scenarios){
 if(report.results.some(r=>r.id===scenario.id))continue;
 const row={...scenario,status:'running',startedAt:new Date().toISOString(),inferenceRequested:false};report.results.push(row);await checkpoint();
 const folder=path.join(output,scenario.id);await mkdir(folder,{recursive:true});console.log(scenario.id+' '+scenario.title);
 let prepared;
 try{prepared=prepareFuxaCase(base,scenario,{identityFixture});}catch(error){row.status=scenario.mode==='preflight'&&error.code===scenario.expectedCode?'expected_gate_verified':'unexpected_preflight';row.error={code:error.code,message:error.message};row.finishedAt=new Date().toISOString();await checkpoint();continue;}
 row.contextHash=prepared.contextHash;row.contracts=prepared.context.contracts;await writeFile(path.join(folder,'context.json'),JSON.stringify(prepared.context,null,2));await writeFile(path.join(folder,'parent-context.json'),JSON.stringify(prepared.parent,null,2));
 if(projectedNarrative(prepared.context))row.outcomeRecoveryProjection=projectOutcomeRecovery(prepared.context);
 if(scenario.mode==='preflight'){row.status='unexpected_generation';row.error={message:'Invalid fixture reached model-ready context; no inference sent.'};await checkpoint();continue;}
 if(!live){row.status='context_ready_not_inferred';await checkpoint();continue;}
 try{
  if(hash(await readFile('planner/app.py','utf8'))!==adapterHash)throw Error('Adapter source changed during the frozen evaluation.');
  if(hash(await readFile('planner/control_guidance.py','utf8'))!==report.model.controlGuidanceHash)throw Error('Control guidance changed during frozen evaluation.');
  const status=await getStatus();if(status.digest!==report.model.digest||status.model!==report.model.model||status.detailedPromptVersion!==report.model.detailedPromptVersion||status.detailedPromptHash!==report.model.detailedPromptHash)throw Error('Configured model or adapter prompt changed during evaluation.');
  const request={requestId:randomUUID(),contextHash:prepared.contextHash,context:prepared.context};await writeFile(path.join(folder,'request.json'),JSON.stringify(request,null,2));row.inferenceRequested=true;await checkpoint();
  const response=await requestWithDeadline('http://127.0.0.1:8001/v1/plan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request),signal:AbortSignal.timeout(510000),maxResponseBytes:250000});
  const answer=await response.json();await writeFile(path.join(folder,'response.json'),JSON.stringify(answer,null,2));
  if(!response.ok){row.status='provider_failed';row.error=answer.detail||{message:'Provider returned '+response.status};}
  else{
   row.generator=answer.generator;row.proposal=answer.proposal;
   if(projectedNarrative(prepared.context)){if(typeof answer.modelOutput!=='string'||hash(answer.modelOutput)!==answer.generator.responseHash||!isDeepStrictEqual(normalizeModelOutput(answer.modelOutput,prepared.context),answer.proposal))throw Error('Original model output hash/proposal mismatch.');row.rawModelOutputHashVerified=true;}
   if(prepared.context.operations[0].operation.kind==='fuxa_control_authorization'){
    if(typeof answer.modelInput!=='string'||hash(answer.modelInput)!==answer.generator.modelInputHash||answer.generator.controlGuidance?.sourceHash!==report.model.controlGuidanceHash)throw Error('Effective control input/guidance binding failed.');
    const modelView=JSON.parse(answer.modelInput.split('\n')[1]),expectedView=structuredClone(prepared.context);delete expectedView.operations[0].operation.allowedValues;
    if(!isDeepStrictEqual(modelView,expectedView))throw Error('Control provider view changed facts beyond the declared type-enumeration omission.');
    row.modelInputHashVerified=true;await writeFile(path.join(folder,'model-input.txt'),answer.modelInput);
   }
   if(answer.requestId!==request.requestId||answer.contextHash!==request.contextHash||answer.generator.modelDigest!==report.model.digest||answer.generator.promptVersion!==DETAIL_VERSION||answer.attackExecution!==false)throw Error('Provider binding or version mismatch');
   row.reviewFlags=reviewDetailedAssumptions(answer.proposal,prepared.context);
   try{const checked=validateDetailedPlan(answer.proposal,prepared.context);validateGeneratedPlan({title:checked.title,summary:checked.summary,steps:checked.steps,limitations:checked.limitations},prepared.parent);row.status='accepted_for_review';row.validatedTests=checked.tests;row.operationKind=checked.tests[0].operation.kind;row.procedureActions=checked.tests[0].procedure.map(p=>p.action);}
   catch(error){row.status='validation_rejected';row.error={code:error.code,message:error.message};}
   if(row.operationKind&&row.operationKind!==scenario.expectedOperation)throw Error('Unexpected operation selected');
  }
 }catch(error){row.status=row.inferenceRequested?'provider_failed':'integrity_failed';row.error={code:error.code,message:error.message};}
 row.finishedAt=new Date().toISOString();await writeFile(path.join(folder,'result.json'),JSON.stringify(row,null,2));await checkpoint();console.log(scenario.id+' -> '+row.status+(row.reviewFlags?.length?' / '+row.reviewFlags.length+' review flags':''));
}
report.finishedAt=new Date().toISOString();await checkpoint();console.log(JSON.stringify(report.summary,null,2));
