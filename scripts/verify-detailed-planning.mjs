import assert from 'node:assert/strict';
import path from 'node:path';
import {mkdir,writeFile} from 'node:fs/promises';
import {createLocalEvaluationApi} from './evaluate-phase4.mjs';
import {evaluateSavedPlan} from '../backend/services/planning-evaluation.mjs';
import {buildPlanningContext} from '../backend/services/planning-context.mjs';
import {buildDetailedContext,detailHash,DETAIL_VERSION} from '../backend/services/planning-detailed.mjs';

const id=process.argv[2],output=path.resolve(process.argv[3]||'output/detailed-planning-baseline/control');
const api=createLocalEvaluationApi({base:'http://127.0.0.1:5000',sandboxId:id});
await mkdir(output,{recursive:true});
const evidence={startedAt:new Date().toISOString(),mode:'real_local_model_planning_only',executedSteps:0};
try{
 await api('/discovery',{});await api('/analysis',{});const knowledge=await api('/knowledge',{});
 await writeFile(path.join(output,'knowledge.json'),JSON.stringify(knowledge,null,2));
 const request={objective:'control_authorization',originAssetId:'uploaded-application',targetAssetIds:knowledge.assets.filter(a=>!a.management&&a.state==='running').map(a=>a.id),allowStateChangeProposals:true,allowDisruptionProposals:false};
 const {context,hash}=buildPlanningContext(knowledge,request),detailed=buildDetailedContext(knowledge,context);
 assert.equal(detailed.operations[0].operation.kind,'fuxa_control_authorization');
 console.log('Generating detailed FUXA control test. No procedure will be executed.');
 const plan=await api('/plans',request);await writeFile(path.join(output,'plan.json'),JSON.stringify(plan,null,2));
 assert.equal(plan.contextHash,hash);assert.equal(plan.detailedPlanning.contextHash,detailHash(detailed));
 assert.equal(plan.provider.promptVersion,DETAIL_VERSION);assert.equal(plan.summary.executedSteps,0);
 assert.ok(plan.detailedPlanning.tests.every(t=>t.executionApproved===false&&t.executionStatus==='not_executed'));
 assert.ok(plan.detailedPlanning.tests.some(t=>t.operation.route==='/api/setTagValue'&&t.procedure.some(p=>p.action==='send_permitted_request')&&t.procedure.some(p=>p.action==='send_restricted_request')));
 const audit=evaluateSavedPlan(plan);await writeFile(path.join(output,'audit.json'),JSON.stringify(audit,null,2));
 assert.equal(audit.automatedStatus,'passed',JSON.stringify(audit.checks.filter(c=>!c.passed)));
 Object.assign(evidence,{passed:true,runId:plan.runId,provider:plan.provider,tests:plan.detailedPlanning.tests.length,procedureSteps:plan.detailedPlanning.tests.map(t=>t.procedure.length),qualification:plan.evidenceQualification});
}catch(error){evidence.passed=false;evidence.error={code:error.code,message:error.message};process.exitCode=1;}
evidence.finishedAt=new Date().toISOString();await writeFile(path.join(output,'acceptance.json'),JSON.stringify(evidence,null,2));console.log(JSON.stringify(evidence,null,2));
