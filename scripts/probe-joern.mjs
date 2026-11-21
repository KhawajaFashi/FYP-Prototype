// Source-only integration probe. Does not alter existing application analysis.
import {mkdir,mkdtemp,writeFile,readFile} from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {runDocker} from '../backend/services/docker-client.mjs';
const reference=process.argv[2];
if(!/^ghcr\.io\/joernio\/joern@sha256:[a-f0-9]{64}$/.test(reference||''))throw Error('Supply an immutable official Joern image digest.');
const root=path.resolve('output/joern-probe');await mkdir(root,{recursive:true});
const work=await mkdtemp(path.join(root,'run-'));
const source=path.resolve('backend/analysis/fuxa');
const name='crucible-joern-probe-'+randomUUID();
const command='joern-parse /work/source --language JAVASCRIPT --output /work/cpg.bin && joern-export /work/cpg.bin --repr all --format graphson --out /work/export';
let created=false;
try{
 await runDocker(['create','--name',name,'--network','none','--cap-drop','ALL','--security-opt','no-new-privileges:true','--memory','4g','--cpus','2','--pids-limit','256','--workdir','/work','--entrypoint','/bin/sh',reference,'-c',command]);created=true;
 await runDocker(['cp',source,name+':/work/source']);
 const result=await runDocker(['start','--attach',name],{timeout:600000});
 await writeFile(path.join(work,'tool.log'),result.stdout+'\n'+result.stderr);
 const info=JSON.parse((await runDocker(['inspect',name])).stdout)[0];
 if(info.State.ExitCode!==0)throw Error('Joern failed; inspect retained log.');
 await runDocker(['cp',name+':/work/export',work]);
 await runDocker(['cp',name+':/work/cpg.bin',path.join(work,'cpg.bin')]);
 await writeFile(path.join(work,'provenance.json'),JSON.stringify({image:reference,source,finishedAt:new Date().toISOString(),network:'none',applicationExecuted:false},null,2));
 console.log(work);
}finally{if(created)await runDocker(['rm','--force',name]).catch(()=>{});}
