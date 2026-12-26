import {readFile,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';import {randomUUID,createHash} from 'node:crypto';
import {runDocker} from '../backend/services/docker-client.mjs';
const output=path.resolve(process.argv[2]||'output/fuxa-contracts-v3/identity-evidence.json');
const target='crucible_sb_5db6f2eb1d4741828e4127c5d5f78286-uploaded-application-1';
const image=JSON.parse((await runDocker(['inspect',target])).stdout)[0].Image;
const manifest=JSON.parse(await readFile('backend/analysis/fuxa/manifest.json','utf8'));
const approved=new Set([manifest.revision.imageId,...manifest.revision.compatibleImages.map(i=>i.imageId)]);
if(!approved.has(image))throw Error('Identity probe requires an explicitly reviewed maintained FUXA image.');
const probe=path.resolve('scripts/fixtures/fuxa-identity-probe.cjs');
const name='crucible_identity_'+randomUUID().replaceAll('-','');
try{
 const result=await runDocker(['run','--rm','--name',name,'--label','crucible.fixture=fuxa-policy-v1','--network','none','--read-only','--tmpfs','/tmp:size=32m','--cap-drop','ALL','--security-opt','no-new-privileges:true','--pids-limit','64','--memory','512m','--mount','type=bind,source='+probe+',target=/tmp/identity-probe.cjs,readonly','--entrypoint','node',image,'/tmp/identity-probe.cjs'],{timeout:90000});
 const evidence=JSON.parse(result.stdout.trim().split('\n').at(-1));evidence.imageId=image;evidence.probeHash=createHash('sha256').update(await readFile(probe)).digest('hex');
 await mkdir(path.dirname(output),{recursive:true});await writeFile(output,JSON.stringify(evidence,null,2)+'\n');console.log('Verified isolated FUXA identities; sanitized evidence: '+output);
}finally{
 const inspection=await runDocker(['inspect',name]).catch(()=>null);
 if(inspection&&JSON.parse(inspection.stdout)[0].Config.Labels?.['crucible.fixture']==='fuxa-policy-v1')await runDocker(['rm','-f',name]);
}
