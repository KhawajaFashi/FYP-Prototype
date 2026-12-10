import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,writeFile,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {parseEvaluationArgs,evaluateCorpus,runLiveEvaluation,loadBoundedJson,createLocalEvaluationApi} from './evaluate-phase4.mjs';
import {renderEvaluationReport} from './phase4-evaluation-report.mjs';
import {evaluateSavedPlan,summarizeEvaluations} from '../backend/services/planning-evaluation.mjs';
import {buildPlanningContext} from '../backend/services/planning-context.mjs';
import {validateGeneratedPlan} from '../backend/services/planning-validator.mjs';
const saved=JSON.parse(await readFile(new URL('../docs/source-verification-evidence/recovery-v4/live/plan.json',import.meta.url)));
const knowledge=JSON.parse(await readFile(new URL('../docs/phase4-joern-evidence/knowledge.json',import.meta.url)));
function mockPlan(request){
 const {context,hash}=buildPlanningContext(knowledge,request);
 const raw={title:'Fixture proposal',summary:'Review the recorded facts.',steps:[{id:'s1',candidateId:context.candidates[0].id,dependsOn:[],rationale:'Review recorded facts.',expectedEvidence:'Documented prerequisites.'}],limitations:['Labelled deterministic test fixture; not real inference.']};
 const validated=validateGeneratedPlan(raw,context);
 return {...structuredClone(saved),runId:randomUUID(),sandboxId:knowledge.sandboxId,context,contextHash:hash,request:context.request,knowledgeRunId:knowledge.runId,discoveryRunId:knowledge.discovery.runId,catalogHash:knowledge.catalog.hash,codeAnalysisRunId:context.codeContext.analysisRunId,...validated,overview:raw.summary,summary:{steps:1,executedSteps:0},provider:{...saved.provider,model:'labelled-test-fixture'}};
}
function apiFixture(){const calls=[];return {calls,api:async(route,body)=>{calls.push({route,body});if(route==='/discovery')return {status:'complete'};if(route==='/analysis')return {runId:'analysis'};if(route==='/knowledge')return structuredClone(knowledge);if(route==='/plans')return mockPlan(body);throw Error('Unexpected operation '+route);}};}
test('evaluation defaults to offline and live mode requires a specific local sandbox',()=>{
 assert.equal(parseEvaluationArgs([]).live,false);
 for(const args of [['--live'],['--sandbox',saved.sandboxId],['--live','--sandbox','bad'],['--live','--sandbox',saved.sandboxId,'--runs','0'],['--live','--sandbox',saved.sandboxId,'--plan','old.json'],['--objectives','attack_surface'],['--base','http://external.test'],['--base','http://localhost/private'],['--unknown']])assert.throws(()=>parseEvaluationArgs(args));
 assert.equal(parseEvaluationArgs(['--live','--sandbox',saved.sandboxId,'--runs','2']).runs,2);
});
test('duplicate exports are counted once while contradictory copies fail audit consistency',()=>{
 let p=structuredClone(saved);p.isStale=!p.isStale;let r=evaluateCorpus([{filename:'first',plan:saved},{filename:'export',plan:p}]);assert.equal(r.evaluations.length,1);assert.equal(r.inputIssues[0].code,'duplicate_skipped');
 p.steps[0].rationale='Conflicting saved text.';r=evaluateCorpus([{filename:'first',plan:saved},{filename:'conflict',plan:p}]);assert.equal(r.evaluations.length,1);assert.equal(r.evaluations[0].automatedStatus,'failed');assert.equal(r.inputIssues[0].code,'conflicting_duplicate');
});
test('six labelled live-runner fixtures exercise all objectives with stages serialized and impact proposals off',async()=>{
 const f=apiFixture(),checkpoints=[];
 const r=await runLiveEvaluation({api:f.api,sandboxId:knowledge.sandboxId,runs:2,checkpoint:async state=>checkpoints.push(structuredClone(state))});
 assert.equal(r.attempts.length,6);assert.ok(r.attempts.every(a=>a.status==='passed'));assert.equal(r.evaluations.length,6);assert.deepEqual(f.calls.slice(0,4).map(c=>c.route),['/discovery','/analysis','/knowledge','/plans']);assert.ok(f.calls.every(c=>['/discovery','/analysis','/knowledge','/plans'].includes(c.route)));
 assert.ok(f.calls.filter(c=>c.route==='/plans').every(c=>c.body.allowStateChangeProposals===false&&c.body.allowDisruptionProposals===false));assert.equal(checkpoints.at(-1).attempts.filter(a=>a.finishedAt).length,6);
});
test('partial discovery and unmatched source context never request inference',async()=>{
 let calls=[];let r=await runLiveEvaluation({sandboxId:knowledge.sandboxId,objectives:['attack_surface'],api:async route=>{calls.push(route);return {status:'partial'};}});assert.equal(r.attempts[0].status,'failed');assert.deepEqual(calls,['/discovery']);
 const f=apiFixture();r=await runLiveEvaluation({sandboxId:knowledge.sandboxId,objectives:['attack_surface'],api:async(route,body)=>route==='/knowledge'?{...structuredClone(knowledge),codeContext:{available:false,runtime:{unavailable:'Unreviewed source image'}}}:f.api(route,body)});assert.equal(r.attempts[0].stage,'context_preflight');assert.ok(!f.calls.some(c=>c.route==='/plans'));assert.match(r.attempts[0].error.message,/Unreviewed/);
});
test('model failures stay in the result and do not hide a subsequent successful attempt',async()=>{
 const f=apiFixture();let calls=0;
 const r=await runLiveEvaluation({sandboxId:knowledge.sandboxId,runs:2,objectives:['attack_surface'],api:async(route,body)=>{if(route==='/plans'&&calls++===0)throw Object.assign(Error('Fixture timeout'),{code:'MODEL_TIMEOUT'});return f.api(route,body);}});
 assert.deepEqual(r.attempts.map(a=>a.status),['failed','passed']);assert.equal(r.attempts[0].error.code,'MODEL_TIMEOUT');assert.equal(r.evaluations.length,1);assert.equal(summarizeEvaluations(r.evaluations,r.attempts).failedAttempts,1);
});
test('a plan from different evidence cannot be counted as a fresh inference attempt',async()=>{
 const f=apiFixture();const r=await runLiveEvaluation({sandboxId:knowledge.sandboxId,objectives:['attack_surface'],api:async(route,body)=>{const result=await f.api(route,body);if(route==='/plans')result.knowledgeRunId='previous-run';return result;}});assert.equal(r.attempts[0].status,'failed');assert.equal(r.evaluations.length,0);assert.match(r.attempts[0].error.message,/does not match/);
});
test('repeated returns of the same saved run cannot inflate successful run counts',async()=>{
 const f=apiFixture();let previous;const r=await runLiveEvaluation({sandboxId:knowledge.sandboxId,runs:2,objectives:['attack_surface'],api:async(route,body)=>{if(route==='/plans'){previous||=await f.api(route,body);return previous;}return f.api(route,body);}});assert.deepEqual(r.attempts.map(a=>a.status),['passed','failed']);assert.equal(r.evaluations.length,1);
});
test('HTML report escapes model text and clearly separates structure from human judgement',()=>{
 const e=evaluateSavedPlan(saved);e.stepEvidence[0].rationale='<img src=x onerror=bad>';e.reviewFlags.push({code:'assertive_security_claim',excerpt:'<script>bad</script>',message:'Review required'});
 const report={mode:'historical_saved_plan_audit',generatedAt:'2026-12-10T00:00:00Z',evaluations:[e],inputIssues:[],preflight:[],attempts:[],summary:summarizeEvaluations([e])};const html=renderEvaluationReport(report);
 assert.ok(!html.includes('<img'));assert.ok(!html.includes('<script>'));assert.match(html,/&lt;img/);assert.match(html,/Human review pending/);assert.ok(html.includes('Human review checklist \u2014 pending'));assert.ok(!html.includes('\u00c2\u00b7'));assert.ok(!html.includes('\u00e2\u20ac'));assert.match(html,/accuracy has not been measured/);assert.match(html,/not_evaluated|not evaluated/);
});
test('saved input files have a size bound and invalid JSON does not become an accepted record',async t=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'crucible-evaluation-test-'));t.after(()=>rm(dir,{recursive:true,force:true}));const large=path.join(dir,'large.json');await writeFile(large,' '.repeat(2*1024*1024+1));await assert.rejects(loadBoundedJson(large),/2 MiB/);await writeFile(large,'not json');await assert.rejects(loadBoundedJson(large));
});

 test('local evaluation API retains specific backend errors and blocks control/execution routes',async()=>{
 const calls=[],api=createLocalEvaluationApi({base:'http://127.0.0.1:5000',sandboxId:saved.sandboxId,onRequest:()=>{},transport:async(url,options)=>{calls.push({url,options});return {ok:false,status:409,json:async()=>({error:'Runtime source needs independent review.',code:'PLANNING_CODE_UNAVAILABLE'})};}});
 await assert.rejects(api('/knowledge',{}),e=>e.code==='PLANNING_CODE_UNAVAILABLE'&&e.message==='Runtime source needs independent review.');assert.equal(calls[0].options.method,'POST');assert.equal(calls[0].options.maxResponseBytes,2*1024*1024);await assert.rejects(api('/analysis',{}));assert.equal(calls[1].options.maxResponseBytes,16*1024*1024);
 for(const route of ['/start','/reset','/plans/execute'])await assert.rejects(api(route,{}),/cannot invoke/);assert.equal(calls.length,2);
 });
 test('local evaluation API rejects external endpoints and unreadable response bodies',async()=>{
 assert.throws(()=>createLocalEvaluationApi({base:'http://external.test',sandboxId:saved.sandboxId}),/local backend/);
 const api=createLocalEvaluationApi({base:'http://localhost:5000',sandboxId:saved.sandboxId,onRequest:()=>{},transport:async()=>({ok:true,json:async()=>null})});await assert.rejects(api('/plans',{}),e=>e.code==='BACKEND_RESPONSE_INVALID');
 });
