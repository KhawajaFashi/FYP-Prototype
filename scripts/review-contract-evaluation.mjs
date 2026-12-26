import {readFile,writeFile} from 'node:fs/promises';import path from 'node:path';import {createHash} from 'node:crypto';
import {reviewDetailedAssumptions} from '../backend/services/planning-assumptions.mjs';
const folder=path.resolve(process.argv[2]||'output/fuxa-contracts-v3/evaluation-final');
const raw=await readFile(path.join(folder,'report.json'),'utf8'),report=JSON.parse(raw);
if(!report.finishedAt)throw Error('Supplemental review requires the completed frozen run.');
const hash=x=>createHash('sha256').update(x).digest('hex'),results=[];
for(const row of report.results){
 if(!row.proposal)continue;
 const context=JSON.parse(await readFile(path.join(folder,row.id,'context.json'),'utf8'));
 results.push({id:row.id,contextHash:row.contextHash,responseHash:row.generator.responseHash,originalValidationStatus:row.status,originalFlags:row.reviewFlags||[],supplementalFlags:reviewDetailedAssumptions(row.proposal,context)});
}
const audit={schemaVersion:1,reportType:'supplemental_contract_aware_review',reviewedAt:new Date().toISOString(),sourceReportHash:hash(raw),reviewRulesHash:hash(await readFile('backend/services/planning-assumptions.mjs','utf8')),originalReportUnchanged:true,independentHumanReview:'pending',accuracyScore:null,qualification:'Post-run review recognizes typed readback/outcome bindings and flags narrative contradictions. Original raw proposals, generation checks and frozen flags are not rewritten. Heuristic flags are not accuracy ratings.',results};
await writeFile(path.join(folder,'supplemental-review.json'),JSON.stringify(audit,null,2)+'\n');console.log('Exported supplemental review without modifying frozen generation results.');
