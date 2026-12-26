import {readFile,writeFile} from 'node:fs/promises';import path from 'node:path';import {createHash} from 'node:crypto';import {isDeepStrictEqual} from 'node:util';
import {normalizeModelOutput} from '../backend/services/planning-semantics.mjs';import {detailHash} from '../backend/services/planning-detailed.mjs';
const folder=path.resolve(process.argv[2]||'output/fuxa-control-references-v5-2026-12-15/references'),manifestRaw=await readFile(path.join(folder,'manifest.json'),'utf8'),manifest=JSON.parse(manifestRaw),sha=x=>createHash('sha256').update(x).digest('hex'),cases=[];
for(const row of manifest.cases){
 const context=JSON.parse(await readFile(path.join(folder,row.id,'context.json'),'utf8')),named=structuredClone(row.proposal);
 if(detailHash(context)!==row.contextHash||sha(JSON.stringify(row.proposal))!==row.referenceHash)throw Error('Reference/input binding failed.');
 for(const t of named.tests)t.procedure=Object.fromEntries(t.procedure.map(({action,...step})=>[action,step]));
 const content=JSON.stringify(named,null,2)+'\n';if(!isDeepStrictEqual(normalizeModelOutput(content,context),row.proposal))throw Error('Adapter/reference roundtrip failed.');
 const file=path.join(row.id,'model-format-reference.json');await writeFile(path.join(folder,file),content);cases.push({id:row.id,file,contextHash:row.contextHash,canonicalReferenceHash:row.referenceHash,modelFormatFileHash:sha(content)});
}
await writeFile(path.join(folder,'model-format-manifest.json'),JSON.stringify({schemaVersion:1,authorship:manifest.authorship,independentHumanReview:manifest.independentHumanReview,sourceManifestHash:sha(manifestRaw),format:'adapter_named_procedure_actions',qualification:'Authored expected outputs, not actual model responses or approved training labels. Named-action objects normalize exactly to the validated canonical references. No training performed.',cases},null,2)+'\n');
console.log('Exported three adapter-format references; each roundtrips to the validated canonical plan.');
