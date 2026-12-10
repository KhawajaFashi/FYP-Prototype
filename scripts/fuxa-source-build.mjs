import path from 'node:path';
import os from 'node:os';
import {createHash,randomUUID} from 'node:crypto';
import {readFile,writeFile,mkdtemp,lstat,rm,open,rename} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {runDocker} from '../backend/services/docker-client.mjs';

const manifestFile=fileURLToPath(new URL('../backend/analysis/fuxa/manifest.json',import.meta.url));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const imagePattern=/^sha256:[a-f0-9]{64}$/;
const sourceRoot='/usr/src/app/FUXA/server/';
const method='Docker cp from never-started network-none container; exact selected source and reviewed Node executable hashes; no image code executed';

// Only called for the image just built from a maintained local FUXA Dockerfile.
export async function verifyBuiltFuxa(image,{docker=runDocker,manifestPath=manifestFile,evidenceDirectory=fileURLToPath(new URL('../docs/source-verification-evidence/builds/',import.meta.url)),now=()=>new Date()}={}){
 const lockPath=manifestPath+'.review-lock';let lock,temporary,container,pending;
 try{
  try{lock=await open(lockPath,'wx');}catch(error){if(error.code==='EEXIST')throw Error('Another FUXA source review is in progress. Retry after it finishes.');throw error;}
  const original=await readFile(manifestPath,'utf8'),manifest=JSON.parse(original);
  const readerHash=manifest.revision.readerExecutableSha256;
  if(manifest.schemaVersion!==1||manifest.files.length!==12||!(/^[a-f0-9]{64}$/).test(readerHash)||manifest.files.some(f=>!(/^(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+$/).test(f.path)||f.path.split('/').includes('..')||!(/^[a-f0-9]{64}$/).test(f.sha256))||new Set(manifest.files.map(f=>f.path)).size!==12)throw Error('The reviewed FUXA source manifest or reader identity is invalid.');
  const resolved=(await docker(['image','inspect','--format','{{.Id}}',image])).stdout.trim();
  if(!imagePattern.test(resolved))throw Error('Docker did not return an immutable FUXA image identity.');
  temporary=await mkdtemp(path.join(os.tmpdir(),'crucible-fuxa-review-'));
  container=(await docker(['create','--network','none','--entrypoint','/bin/false','--label','io.crucible.source-review='+randomUUID(),resolved])).stdout.trim();
  if(!(/^[a-f0-9]{64}$/).test(container))throw Error('Docker did not return an owned review container identity.');
  const inspected=JSON.parse((await docker(['inspect',container])).stdout)[0];
  if(inspected.Id!==container||inspected.Image!==resolved||inspected.State?.Status!=='created'||inspected.State?.Running)throw Error('Source review requires the exact immutable image in a never-started container.');
  async function copiedHash(source,name,max){
   const destination=path.join(temporary,name);
   await docker(['cp',container+':'+source,destination]);
   const st=await lstat(destination);
   if(!st.isFile()||st.isSymbolicLink()||st.size>max)throw Error('Source verification rejected a nonregular or oversized file: '+source);
   return sha(await readFile(destination));
  }
  const files=[];
  for(const [i,file] of manifest.files.entries()){
   const actual=await copiedHash(sourceRoot+file.path,'source-'+i,350000);
   files.push({path:file.path,expected:file.sha256,actual,matched:actual===file.sha256});
   if(actual!==file.sha256)throw Error('FUXA source verification failed: '+file.path+' differs from the reviewed source. Review/update the source profile and Joern evidence before publishing this image.');
  }
  const actualReader=await copiedHash('/usr/local/bin/node','node',150000000);
  if(actualReader!==readerHash)throw Error('FUXA source verification failed: Node executable differs from the reviewed reader. Review the new runtime before publishing this image.');
  const reviewedAt=now().toISOString(),evidence={imageId:resolved,reviewedAt,method,files,readerExecutableSha256:actualReader,readerMatched:true,passed:true};
  const {mkdir}=await import('node:fs/promises');await mkdir(evidenceDirectory,{recursive:true});
  await writeFile(path.join(evidenceDirectory,resolved.slice(7)+'.json'),JSON.stringify(evidence,null,2)+'\n');
  const known=[manifest.revision.imageId,...(manifest.revision.compatibleImages||[]).map(x=>x.imageId)].includes(resolved);
  // A no-op rebuild does not change manifest fingerprints or invalidate existing reports.
  if(!known){
   manifest.revision.compatibleImages||=[];
   manifest.revision.compatibleImages.push({imageId:resolved,selectedFiles:'All twelve approved file SHA-256 values equal this manifest',readerExecutableSha256:actualReader,method,reviewedAt:reviewedAt.slice(0,10)});
   if(await readFile(manifestPath,'utf8')!==original)throw Error('Source manifest changed during review; retry against the current manifest.');
   pending=manifestPath+'.'+randomUUID()+'.tmp';await writeFile(pending,JSON.stringify(manifest,null,2)+'\n');await rename(pending,manifestPath);pending=null;
  }
  return {...evidence,registered:!known};
 }finally{
  // Never start the review container. Only remove this invocation's created resources.
  try{if(container&&(/^[a-f0-9]{64}$/).test(container))await docker(['rm','-v',container]);}
  finally{
   if(temporary&&path.dirname(temporary)===path.resolve(os.tmpdir())&&path.basename(temporary).startsWith('crucible-fuxa-review-'))await rm(temporary,{recursive:true,force:true});
   if(pending)await rm(pending,{force:true});
   if(lock){await lock.close();await rm(lockPath,{force:true});}
  }
 }
}

export async function buildVerifiedFuxa({tag,context,docker=runDocker,verify=verifyBuiltFuxa,buildArgs=[]}){
 const staging='crucible-fuxa-review:'+randomUUID();
 try{
  const result=await docker(['build','-t',staging,...buildArgs,context],{timeout:600000});
  console.log(result.stderr.slice(-1000));
  const review=await verify(staging,{docker});
  await docker(['tag',review.imageId,tag]);
  console.log('Verified and published '+tag+' ('+review.imageId+'): all 12 server files and Node executable match.');
  return review;
 }finally{await docker(['image','rm',staging]).catch(error=>console.warn('Temporary build tag cleanup: '+error.message));}
}
