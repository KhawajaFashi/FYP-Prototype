import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {JoernService,JOERN_IMAGE} from '../services/joern.service.mjs';
import {digest} from '../services/application-graph.mjs';
const source={identity:{id:'fixture'},files:[{path:'main.js',text:'function sample(){}',sha256:digest('function sample(){}')}]};
async function temporary(fn){const d=await mkdtemp(path.join(os.tmpdir(),'crucible-joern-test-'));try{return await fn(d);}finally{if(path.dirname(d)===path.resolve(os.tmpdir())&&path.basename(d).startsWith('crucible-joern-test-'))await rm(d,{recursive:true,force:true});}}
test('missing pinned Joern image fails explicitly without invoking a custom graph or starting a job',()=>temporary(async directory=>{const calls=[];const service=new JoernService({docker:async args=>{calls.push(args);throw Error('not installed');}});await assert.rejects(service.generate(source,directory),e=>e.code==='JOERN_NOT_READY');assert.equal(calls.length,1);assert.deepEqual(calls[0],['image','inspect',JOERN_IMAGE]);assert.match(JOERN_IMAGE,/@sha256:[a-f0-9]{64}$/);}));
for(const owned of [true,false])test('failed analysis '+(owned?'removes its labelled job':'does not remove a foreign container'),()=>temporary(async directory=>{const calls=[];let token;const runtime={docker:async args=>{calls.push(args);if(args[0]==='create')token=args[args.indexOf('--label')+1].split('=')[1];if(args[0]==='start')throw Error('timeout');if(args[0]==='inspect')return {stdout:JSON.stringify([{Config:{Labels:{'io.crucible.analysis.job':owned?token:'foreign'}}}])};return {stdout:''};}};await assert.rejects(new JoernService(runtime).generate(source,directory),e=>e.code==='JOERN_FAILED');assert.equal(calls.some(a=>a[0]==='rm'),owned);const create=calls.find(a=>a[0]==='create');assert.ok(create.includes('none'));assert.ok(create.includes('--user'));assert.ok(create.includes('--memory'));assert.ok(!create.includes('--privileged'));assert.ok(!create.includes('-v'));}));
