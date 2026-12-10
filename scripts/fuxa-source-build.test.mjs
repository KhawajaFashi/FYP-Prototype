import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import {mkdtemp,writeFile,readFile,rm,symlink,access} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {verifyBuiltFuxa,buildVerifiedFuxa} from './fuxa-source-build.mjs';
const sha=s=>createHash('sha256').update(s).digest('hex');
const image='sha256:'+('a'.repeat(64)),container='b'.repeat(64);
async function fixture(t){
 const dir=await mkdtemp(path.join(os.tmpdir(),'crucible-fuxa-build-test-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const payloads=Array.from({length:12},(_,i)=>'reviewed source '+i),node='reviewed executable';
 const manifest={schemaVersion:1,revision:{imageId:'sha256:'+('c'.repeat(64)),readerExecutableSha256:sha(node),compatibleImages:[]},files:payloads.map((s,i)=>({path:'file'+i+'.js',sha256:sha(s)}))};
 const manifestPath=path.join(dir,'manifest.json');await writeFile(manifestPath,JSON.stringify(manifest));
 const calls=[],state={badSource:false,badNode:false,running:false,symlink:false};
 const docker=async args=>{
  calls.push(args);
  if(args[0]==='image'&&args[1]==='inspect')return {stdout:image};
  if(args[0]==='create')return {stdout:container};
  if(args[0]==='inspect')return {stdout:JSON.stringify([{Id:container,Image:image,State:{Status:state.running?'running':'created',Running:state.running}}])};
  if(args[0]==='cp'){
   const isNode=args[1].endsWith('/node'),i=Number(args[1].match(/file(\d+)\.js/)?.[1]||0);
   if(state.symlink){const target=path.join(dir,'target');await writeFile(target,'untrusted');await symlink(target,args[2]);}
   else await writeFile(args[2],isNode?(state.badNode?'modified node':node):(state.badSource?'modified source':payloads[i]));
  }
  return {stdout:'',stderr:''};
 };
 return {manifestPath,evidenceDirectory:path.join(dir,'evidence'),docker,calls,state,manifest,dir};
}
test('built FUXA is registered only after copying all source files and the reviewed reader without execution',async t=>{
 const f=await fixture(t),review=await verifyBuiltFuxa('staging',f);
 assert.equal(review.imageId,image);assert.equal(review.registered,true);assert.equal(review.files.length,12);assert.equal(review.readerMatched,true);
 const saved=JSON.parse(await readFile(f.manifestPath));assert.equal(saved.revision.compatibleImages[0].imageId,image);
 assert.equal(f.calls.filter(a=>a[0]==='cp').length,13);assert.ok(!f.calls.some(a=>['start','run','exec'].includes(a[0])));
 const create=f.calls.find(a=>a[0]==='create');assert.ok(create.includes('none'));assert.ok(create.includes('/bin/false'));assert.deepEqual(f.calls.at(-1),['rm','-v',container]);
 await assert.rejects(access(f.manifestPath+'.review-lock'));
});
test('reverification of a known immutable image is idempotent and does not invalidate reports',async t=>{
 const f=await fixture(t);await verifyBuiltFuxa('staging',f);const before=await readFile(f.manifestPath,'utf8');assert.equal((await verifyBuiltFuxa('staging',f)).registered,false);assert.equal(await readFile(f.manifestPath,'utf8'),before);
});
for(const [name,key,message] of [['server source','badSource',/file0.js differs/],['reader executable','badNode',/Node executable differs/]])test('changed '+name+' fails closed with unchanged registry and cleanup',async t=>{
 const f=await fixture(t),before=await readFile(f.manifestPath,'utf8');f.state[key]=true;
 await assert.rejects(verifyBuiltFuxa('staging',f),message);assert.equal(await readFile(f.manifestPath,'utf8'),before);assert.deepEqual(f.calls.at(-1),['rm','-v',container]);await assert.rejects(access(f.manifestPath+'.review-lock'));
});
test('a started review container is rejected before reading files',async t=>{
 const f=await fixture(t);f.state.running=true;await assert.rejects(verifyBuiltFuxa('staging',f),/never-started/);assert.ok(!f.calls.some(a=>a[0]==='cp'));
});
test('concurrent source registry writers fail clearly without disturbing the existing lock',async t=>{
 const f=await fixture(t);await writeFile(f.manifestPath+'.review-lock','owner');await assert.rejects(verifyBuiltFuxa('staging',f),/Another FUXA source review/);assert.equal(f.calls.length,0);assert.equal(await readFile(f.manifestPath+'.review-lock','utf8'),'owner');
});
test('build publishes the verified immutable image after review and cleans its staging tag',async()=>{
 const calls=[],docker=async a=>{calls.push(a);return {stdout:'',stderr:''};};
 await buildVerifiedFuxa({tag:'maintained:fuxa',context:'local-context',docker,verify:async staging=>{assert.equal(calls.length,1);assert.equal(staging,calls[0][2]);return {imageId:image};}});
 assert.equal(calls[0][0],'build');assert.notEqual(calls[0][2],'maintained:fuxa');assert.deepEqual(calls[1],['tag',image,'maintained:fuxa']);assert.deepEqual(calls[2],['image','rm',calls[0][2]]);
});
test('failed source review preserves the previously published tag',async()=>{
 const calls=[],docker=async a=>{calls.push(a);return {stdout:'',stderr:''};};
 await assert.rejects(buildVerifiedFuxa({tag:'maintained:fuxa',context:'local-context',docker,verify:async()=>{throw Error('source changed');}}),/source changed/);
 assert.ok(!calls.some(a=>a[0]==='tag'));assert.equal(calls.at(-1)[1],'rm');
});
test('build failure never attempts source registration or publishing',async()=>{
 const calls=[],docker=async a=>{calls.push(a);if(a[0]==='build')throw Error('build failed');return {stdout:'',stderr:''};};
 await assert.rejects(buildVerifiedFuxa({tag:'maintained:fuxa',context:'local-context',docker,verify:async()=>assert.fail('must not verify')}),/build failed/);assert.ok(!calls.some(a=>a[0]==='tag'));
});
