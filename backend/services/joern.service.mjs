import {readFile,writeFile,mkdir,mkdtemp,lstat,rename,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {randomUUID} from 'node:crypto';
import {PackageError} from '../../shared/archive.mjs';
import {digest,ANALYSIS_ENGINE_VERSION} from './application-graph.mjs';
import {projectJoernGraph} from './joern-graph.mjs';
export const JOERN_IMAGE='ghcr.io/joernio/joern@sha256:1d16959d367d06e43e804d9b55e436e0acaf6633123b813743b9b665b40d522c';
const runner=new URL('../analysis/joern/runner.py',import.meta.url);
async function bounded(file,max){const s=await lstat(file);if(!s.isFile()||s.isSymbolicLink()||s.size>max)throw new PackageError('Joern evidence file is invalid or exceeds its limit.',409,'JOERN_EVIDENCE');return readFile(file);}
export class JoernService{
 constructor(runtime){this.runtime=runtime;}
 async identity(){return {name:'Joern',image:JOERN_IMAGE,analyzerVersion:ANALYSIS_ENGINE_VERSION,runnerHash:digest(await readFile(runner))};}
 async generate(source,directory){
  const script=await readFile(runner),key=digest({source:source.identity.id,image:JOERN_IMAGE,engine:ANALYSIS_ENGINE_VERSION,runner:digest(script)}),cache=path.join(directory,'joern-'+key);
  let cacheExists=false;
  try{
   const s=await lstat(cache);cacheExists=true;if(!s.isDirectory()||s.isSymbolicLink())throw new PackageError('Invalid Joern cache directory.',409,'JOERN_EVIDENCE');
   const meta=JSON.parse(await bounded(path.join(cache,'metadata.json'),20000)),bytes=await bounded(path.join(cache,'graph.json'),8*1024*1024),cpg=await bounded(path.join(cache,'cpg.bin'),16*1024*1024);
   if(meta.key!==key||meta.image!==JOERN_IMAGE||meta.graphHash!==digest(bytes)||meta.cpgHash!==digest(cpg))throw new PackageError('Joern cache hashes do not match. Review the stored evidence.',409,'JOERN_EVIDENCE');
   return {...JSON.parse(bytes),engine:{...meta.engine,cacheHit:true},resources:meta.resources,artifact:{key,cpgHash:meta.cpgHash,graphHash:meta.graphHash}};
  }catch(error){if(error.code!=='ENOENT')throw error;if(cacheExists)throw new PackageError('Joern cache is incomplete. Review the stored evidence before retrying.',409,'JOERN_EVIDENCE');}
  try{await this.runtime.docker(['image','inspect',JOERN_IMAGE],{timeout:15000});}catch{throw new PackageError('The pinned Joern image is not installed. Run npm run joern:pull, then retry analysis.',409,'JOERN_NOT_READY');}
  const work=await mkdtemp(path.join(os.tmpdir(),'crucible-joern-')),token=randomUUID(),name='crucible_joern_'+token.replaceAll('-','');let created=false;
  try{
   const input=path.join(work,'input');await mkdir(path.join(input,'source'),{recursive:true});await writeFile(path.join(input,'runner.py'),script);
   for(const file of source.files){if(!/^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+$/.test(file.path)||file.path.split('/').includes('..')||Buffer.byteLength(file.text)>350000||digest(file.text)!==file.sha256)throw new PackageError('Invalid source input for Joern.',409,'JOERN_SOURCE');const destination=path.join(input,'source',file.path);await mkdir(path.dirname(destination),{recursive:true});await writeFile(destination,file.text,{flag:'wx'});}
   await this.runtime.docker(['create','--name',name,'--label','io.crucible.analysis.job='+token,'--network','none','--user','1000:1000','--cap-drop','ALL','--security-opt','no-new-privileges:true','--memory','4g','--cpus','2','--pids-limit','256','--workdir','/tmp','--entrypoint','python3',JOERN_IMAGE,'/input/runner.py']);created=true;
   await this.runtime.docker(['cp',input,name+':/input']);
   const started=Date.now();await this.runtime.docker(['start','--attach',name],{timeout:240000});
   const [info]=JSON.parse((await this.runtime.docker(['inspect',name])).stdout);if(info.State.ExitCode!==0||info.State.OOMKilled)throw Error('Joern job failed');
   for(const file of ['facts.json','resources.json','cpg.bin'])await this.runtime.docker(['cp',name+':/tmp/crucible/'+file,path.join(work,file)]);
   const facts=JSON.parse(await bounded(path.join(work,'facts.json'),24*1024*1024)),resources=JSON.parse(await bounded(path.join(work,'resources.json'),20000));
   const graph=projectJoernGraph(facts,source.files,source.identity);const bytes=Buffer.from(JSON.stringify(graph));if(bytes.length>8*1024*1024)throw Error('Projected graph exceeds limit');
   const cpg=await bounded(path.join(work,'cpg.bin'),16*1024*1024),engine={name:'Joern',image:JOERN_IMAGE,version:graph.joernVersion||'Pinned image digest',analyzerVersion:ANALYSIS_ENGINE_VERSION,runnerHash:digest(script),sourceId:source.identity.id,cacheHit:false};
   const meta={key,image:JOERN_IMAGE,graphHash:digest(bytes),cpgHash:digest(cpg),engine,resources:{...resources,totalJobWallSeconds:(Date.now()-started)/1000},createdAt:new Date().toISOString()};
   const staging=await mkdtemp(path.join(directory,'joern-writing-'));await writeFile(path.join(staging,'graph.json'),bytes,{flag:'wx'});await writeFile(path.join(staging,'cpg.bin'),cpg,{flag:'wx'});await writeFile(path.join(staging,'metadata.json'),JSON.stringify(meta),{flag:'wx'});await rename(staging,cache);
   return {...graph,engine,resources:meta.resources,artifact:{key,cpgHash:meta.cpgHash,graphHash:meta.graphHash}};
  }catch(error){if(error instanceof PackageError)throw error;throw new PackageError('Joern analysis could not complete within its resource or time limits. No custom graph was substituted; retry or inspect the analysis service.',409,'JOERN_FAILED');}
  finally{
   if(created)try{const [c]=JSON.parse((await this.runtime.docker(['inspect',name],{timeout:10000})).stdout);if(c.Config?.Labels?.['io.crucible.analysis.job']===token)await this.runtime.docker(['rm','-f',name],{timeout:10000});}catch{}
   if(path.dirname(work)===path.resolve(os.tmpdir())&&path.basename(work).startsWith('crucible-joern-'))await rm(work,{recursive:true,force:true});
  }
 }
}
