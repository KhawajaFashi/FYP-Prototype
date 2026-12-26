import {readFile,writeFile,mkdir} from 'node:fs/promises';import path from 'node:path';import {createHash} from 'node:crypto';import {pathToFileURL} from 'node:url';
import {prepareFuxaCase} from './fuxa-evaluation-cases.mjs';import {validateDetailedPlan,detailHash} from '../backend/services/planning-detailed.mjs';import {validateGeneratedPlan} from '../backend/services/planning-validator.mjs';
export function controlReference(context,specs,id){
 const s=specs.cases[id];if(!s||context.operations[0].operation.kind!=='fuxa_control_authorization')throw Error('Unsupported control reference.');
 const o=context.operations[0],c=context.contracts,common=specs.common;
 const fact=(kind,file)=>{const f=context.facts.find(f=>f.kind===kind&&(!file||f.file===file));if(!f)throw Error('Missing reference evidence '+kind);return f.id;};
 const config=fact('configuration'),rules=fact('decision_rules'),route=fact('source_location','api/command/index.js'),bridge=fact('source_location','runtime/devices/index.js');
 const citations={record_baseline:[config,rules],verify_policy:[rules,route],send_restricted_request:[route,bridge],send_permitted_request:[route,bridge],compare_observations:[rules,config],collect_evidence:[rules,route],restore_baseline:[config,rules]};
 const procedure=o.requiredActions.map(action=>{const requestRef=action==='send_restricted_request'?'q-restricted':action==='send_permitted_request'?'q-permitted':null;return {action,instruction:s[action]||common[action],evidenceRefs:citations[action],requestRef,readbackRef:requestRef?c.readback.id:null};});
 const proposal={title:s.title,summary:'Conditional application-specific paired control test. '+s.preconditions[0],tests:[{candidateId:o.candidateId,title:s.title,question:common.question,identity:s.identity,preconditions:s.preconditions,procedure,evidenceToCollect:common.evidenceToCollect,stopConditions:common.stopConditions,rationale:s.rationale,contract:{requestRefs:c.requestOrder,readbackRef:c.readback.id,recoveryRef:c.recovery.id,outcomeRules:structuredClone(c.outcomes.expected),evidenceUse:structuredClone(c.evidenceUse),prerequisiteState:c.prerequisiteState}}],limitations:['Authored reference, not AI output or an executed test; independent human review pending.','No deployment policy, current baseline, observer, safe process or executable recovery is established by static evidence.','Hypothetical baseline and isolated identity proof never become live PLC or deployment-account verification.']};
 validateDetailedPlan(proposal,context);return proposal;
}
const hash=x=>createHash('sha256').update(typeof x==='string'?x:JSON.stringify(x)).digest('hex');
export function controlPromptExamples(manifest){
 return {version:manifest.version,authorship:manifest.authorship,independentHumanReview:manifest.independentHumanReview,sourceSpecsHash:manifest.specsHash,qualification:'Worked reference examples only; adapt to supplied contracts, never copy evidence IDs, actors, values or fixture facts into another context.',examples:manifest.cases.map(({id,referenceHash,prerequisiteState,proposal})=>{const t=proposal.tests[0];return {id,referenceHash,prerequisiteState,preconditions:t.preconditions.slice(0,1),procedure:Object.fromEntries(t.procedure.filter(p=>['compare_observations','restore_baseline'].includes(p.action)).map(p=>[p.action,p.instruction])),...(id==='F04'?{blockedInstruction:t.procedure[0].instruction}:{}),stopConditions:t.stopConditions.slice(1,2)};})};
}
export async function buildControlReferences({identityFile='evaluation/fuxa/fixtures/identity-evidence-2026-12-11.json',output='output/fuxa-control-references-v5-2026-12-15/references',writePromptExamples=false}={}){
 const specsFile='evaluation/fuxa/control-reference-specs-v1.json',specsRaw=await readFile(specsFile,'utf8'),specs=JSON.parse(specsRaw),base=JSON.parse(await readFile('evaluation/fuxa/fixtures/base-knowledge.json','utf8')),pack=JSON.parse(await readFile('evaluation/fuxa/pack-consistency-v4.json','utf8')),fixture=JSON.parse(await readFile(identityFile,'utf8'));
 const cases=[];await mkdir(output,{recursive:true});
 for(const id of ['F02','F03','F04']){
  const {context,parent,contextHash}=prepareFuxaCase(base,pack.cases.find(c=>c.id===id),{identityFixture:fixture}),proposal=controlReference(context,specs,id),checked=validateDetailedPlan(proposal,context);
  validateGeneratedPlan({title:checked.title,summary:checked.summary,steps:checked.steps,limitations:checked.limitations},parent);
  const folder=path.join(output,id);await mkdir(folder,{recursive:true});for(const [file,value] of Object.entries({'context.json':context,'parent-context.json':parent,'reference.json':proposal,'validated.json':checked}))await writeFile(path.join(folder,file),JSON.stringify(value,null,2)+'\n');
  cases.push({id,contextHash,parentContextHash:detailHash(parent),referenceHash:hash(proposal),prerequisiteState:context.contracts.prerequisiteState,executionApproved:false,proposal});
 }
 const manifest={schemaVersion:1,version:specs.version,authorship:specs.authorship,independentHumanReview:specs.independentHumanReview,specsFile,specsHash:hash(specsRaw),baseHash:hash(base),packHash:hash(pack),identityFixtureHash:hash(fixture),qualification:specs.qualification,cases};
 await writeFile(path.join(output,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
 const examples=controlPromptExamples(manifest);await writeFile(path.join(output,'control_examples.json'),JSON.stringify(examples,null,2)+'\n');
 if(writePromptExamples)await writeFile('planner/control_examples.json',JSON.stringify(examples,null,2)+'\n');return manifest;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const a=process.argv.slice(2),value=n=>a[a.indexOf(n)+1];const r=await buildControlReferences({...(a.includes('--identity-fixture')?{identityFile:value('--identity-fixture')}:{}),...(a.includes('--output')?{output:value('--output')}: {}),writePromptExamples:a.includes('--write-prompt-examples')});console.log(JSON.stringify(r.cases.map(({id,contextHash,prerequisiteState})=>({id,contextHash,prerequisiteState})),null,2));}
