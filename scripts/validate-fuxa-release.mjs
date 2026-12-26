import {readFile,writeFile} from 'node:fs/promises';import path from 'node:path';import {createHash} from 'node:crypto';import {isDeepStrictEqual} from 'node:util';
import {validateDetailedPlan} from '../backend/services/planning-detailed.mjs';import {validateGeneratedPlan} from '../backend/services/planning-validator.mjs';import {normalizeModelOutput,projectOutcomeRecovery} from '../backend/services/planning-semantics.mjs';
const folder=path.resolve(process.argv[2]||'output/fuxa-consistency-v4-2026-12-13/evaluation');
const raw=await readFile(path.join(folder,'report.json'),'utf8'),report=JSON.parse(raw);if(!report.finishedAt)throw Error('Release validation requires a completed frozen run.');
const hash=x=>createHash('sha256').update(x).digest('hex'),results=[];
for(const row of report.results){
 if(!row.proposal){results.push({id:row.id,generationStatus:row.status,status:row.status,error:row.error||null});continue;}
 const context=JSON.parse(await readFile(path.join(folder,row.id,'context.json'),'utf8')),parent=JSON.parse(await readFile(path.join(folder,row.id,'parent-context.json'),'utf8')),response=JSON.parse(await readFile(path.join(folder,row.id,'response.json'),'utf8'));
 const result={id:row.id,generationStatus:row.status,contextHash:row.contextHash,responseHash:row.generator.responseHash,status:'validation_rejected'};
 try{
  if(hash(response.modelOutput)!==row.generator.responseHash||!isDeepStrictEqual(normalizeModelOutput(response.modelOutput,context),row.proposal))throw Error('Original output/proposal hash binding failed.');
  const checked=validateDetailedPlan(row.proposal,context);validateGeneratedPlan({title:checked.title,summary:checked.summary,steps:checked.steps,limitations:checked.limitations},parent);
  result.status='accepted_for_review';result.validatedTests=checked.tests;result.outcomeRecoveryProjection=projectOutcomeRecovery(context);
 }catch(error){result.error={code:error.code||'RELEASE_REJECTED',message:error.message};}
 results.push(result);
}
const files=['backend/services/planning-contracts.mjs','backend/services/planning-semantics.mjs','backend/services/planning-detailed.mjs','backend/services/planning-validator.mjs'];
const rules=await Promise.all(files.map(async file=>({file,sha256:hash(await readFile(file,'utf8'))})));
const release={schemaVersion:1,reportType:'retained_output_release_validation',validatedAt:new Date().toISOString(),sourceReportHash:hash(raw),rules,originalGenerationStatusesUnchanged:true,modelTextUnchanged:true,noNewInference:true,accuracyScore:null,qualification:'Latest validation rules applied to the exact retained contexts and original responses. Frozen generation results remain unchanged. This is post-run release validation, not a new model run or human accuracy label.',summary:{modelResponses:results.filter(r=>r.responseHash).length,accepted:results.filter(r=>r.status==='accepted_for_review').length,rejected:results.filter(r=>r.responseHash&&r.status==='validation_rejected').length,gates:results.filter(r=>r.status==='expected_gate_verified').length},results};
await writeFile(path.join(folder,'release-validation.json'),JSON.stringify(release,null,2)+'\n');console.log(JSON.stringify(release.summary,null,2));
