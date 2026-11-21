import path from 'node:path';
import {mkdir,lstat,readFile,writeFile,rename,readdir} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {PackageError} from '../../shared/archive.mjs';
const RUN=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
export class DiscoveryModel {
 constructor(sandboxModel,{collection='discovery'}={}){if(!['discovery','knowledge','planning','analysis'].includes(collection))throw new Error('Unsupported evidence collection.');this.collection=collection;this.sandboxes=sandboxModel;this.root=sandboxModel.directory+'-runtime';}
 errorCode(code){return this.collection==='discovery'?code:code.replace('DISCOVERY',this.collection.toUpperCase());}
 async directory(id,create=false){
  await this.sandboxes.findById(id);this.sandboxes.location(id);
  const steps=[this.root,path.join(this.root,id),path.join(this.root,id,this.collection)];
  for(const directory of steps){
   if(create)await mkdir(directory).catch(error=>{if(error.code!=='EEXIST')throw error;});
   const info=await lstat(directory).catch(error=>{if(error.code==='ENOENT')throw new PackageError(`No ${this.collection==='knowledge'?'security knowledge':this.collection==='planning'?'AI planning':'discovery'} results have been recorded for this environment.`,404,this.errorCode('NO_DISCOVERY'));throw error;});
   if(!info.isDirectory()||info.isSymbolicLink())throw new PackageError('Unsupported discovery storage directory.',409,this.errorCode('DISCOVERY_UNREADABLE'));
  }
  return steps[2];
 }
 async readJSON(file,max){
  const info=await lstat(file);if(!info.isFile()||info.isSymbolicLink()||info.size>max)throw new PackageError('Saved discovery evidence is unreadable.',409,this.errorCode('DISCOVERY_UNREADABLE'));
  try{return JSON.parse(await readFile(file,'utf8'));}catch{throw new PackageError('Saved discovery evidence is unreadable.',409,this.errorCode('DISCOVERY_UNREADABLE'));}
 }
 async save(id,snapshot){
  if(!RUN.test(snapshot.runId)||snapshot.sandboxId!==id||snapshot.schemaVersion!==1)throw new Error('Invalid discovery snapshot.');
  const directory=await this.directory(id,true);const json=JSON.stringify(snapshot,null,2);if(Buffer.byteLength(json)>(this.collection==='analysis'?8:2)*1024*1024)throw new PackageError('Discovery evidence exceeded its storage limit.',409,this.errorCode('DISCOVERY_LIMIT'));
  const destination=path.join(directory,'run-'+snapshot.runId+'.json');
  if(await lstat(destination).then(()=>true).catch(error=>{if(error.code==='ENOENT')return false;throw error;}))throw new PackageError('This discovery run is already recorded.',409,this.errorCode('DISCOVERY_CONFLICT'));
  const temporary=destination+'.'+randomUUID()+'.tmp';await writeFile(temporary,json,{flag:'wx'});await rename(temporary,destination);
  const pointer=path.join(directory,'latest.'+randomUUID()+'.tmp');await writeFile(pointer,JSON.stringify({runId:snapshot.runId}),{flag:'wx'});await rename(pointer,path.join(directory,'latest.json'));
  return snapshot;
 }
 async latest(id){
  const directory=await this.directory(id);let pointer;
  try{pointer=await this.readJSON(path.join(directory,'latest.json'),4096);}catch(error){if(error.code==='ENOENT')throw new PackageError(`No ${this.collection==='knowledge'?'security knowledge':this.collection==='planning'?'AI planning':'discovery'} results have been recorded for this environment.`,404,this.errorCode('NO_DISCOVERY'));throw error;}
  if(!pointer||!RUN.test(pointer.runId))throw new PackageError('Saved discovery reference is invalid.',409,this.errorCode('DISCOVERY_UNREADABLE'));
  const snapshot=await this.readJSON(path.join(directory,'run-'+pointer.runId+'.json'),(this.collection==='analysis'?8:2)*1024*1024);
  if(!snapshot||!Number.isFinite(Date.parse(snapshot.capturedAt))||snapshot.runId!==pointer.runId||snapshot.sandboxId!==id||snapshot.schemaVersion!==1||!Array.isArray(snapshot.assets)||!Array.isArray(snapshot.links))throw new PackageError('Saved discovery evidence is invalid.',409,this.errorCode('DISCOVERY_UNREADABLE'));
  return snapshot;
 }
 async history(id){
  let directory;try{directory=await this.directory(id);}catch(error){if(error.code===this.errorCode('NO_DISCOVERY'))return [];throw error;}
  const files=(await readdir(directory)).filter(name=>name.startsWith('run-')&&RUN.test(name.slice(4,-5))&&name.endsWith('.json'));const summaries=[];
  for(const file of files){try{const run=await this.readJSON(path.join(directory,file),(this.collection==='analysis'?8:2)*1024*1024);if(run.sandboxId===id)summaries.push({runId:run.runId,capturedAt:run.capturedAt,status:run.status,summary:run.summary});}catch{}}
  return summaries.sort((a,b)=>b.capturedAt.localeCompare(a.capturedAt)).slice(0,20);
 }
}
