import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
const hash=x=>createHash('sha256').update(x).digest('hex');
const notesFile=process.argv[2]||'evaluation/fuxa/baseline-notes-2026-12-11.json';
const notes=JSON.parse(await readFile(notesFile,'utf8'));
const reportFile=path.join(notes.runFolder,'report.json'),source=await readFile(reportFile,'utf8'),report=JSON.parse(source);
if(!report.finishedAt||report.results.some(r=>r.status==='running'))throw Error('Review export requires the completed retained run.');
if(report.baseHash!==notes.expectedBaseHash||report.packHash!==notes.expectedPackHash)throw Error('Review notes belong to different evidence or pack.');
const results=report.results.map(r=>{
 const note=notes.notes[r.id];
 if(!note||note.expectedContextHash!==(r.contextHash||null)||note.expectedResponseHash!==(r.generator?.responseHash||null)||note.expectedStatus!==r.status)throw Error('Review notes are not bound to the retained '+r.id+' response.');
 return {id:r.id,title:r.title,automatedStatus:r.status,contextHash:r.contextHash||null,responseHash:r.generator?.responseHash||null,...note};
});
const review={schemaVersion:1,reportType:'agent_content_review',reviewer:notes.reviewer,independentHumanReview:notes.independentHumanReview,reviewedAt:new Date().toISOString(),sourceReport:reportFile,sourceReportHash:hash(source),sourceNotes:notesFile,sourceNotesHash:hash(await readFile(notesFile,'utf8')),accuracyScore:null,executionApproved:false,executedPlanActions:0,results,qualification:'Implementation-agent judgments about the exact retained responses. Gate outcomes and heuristic flags are not model accuracy or independent human labels. Original model records remain unchanged.'};
await writeFile(path.join(notes.runFolder,'agent-review.json'),JSON.stringify(review,null,2)+'\n');
console.log('Exported response-bound agent review.');
