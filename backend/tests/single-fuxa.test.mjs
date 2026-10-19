import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {stageScenario} from '../services/scenario.service.mjs';
import {SandboxRuntimeService} from '../services/sandbox-runtime.service.mjs';

test('the built-in demo stages only the uploaded FUXA package in fixed-industrial mode',async()=>{
 let captured;
 const result=await stageScenario('oil-gas-pipeline',{stage:async(input,options)=>{captured={input,options};return {sandbox:{id:'demo'}};}});
 assert.equal(result.sandbox.id,'demo');assert.equal(captured.options.mode,'fixed-industrial');
 const zip=await JSZip.loadAsync(captured.input.archiveBytes);
 const compose=await zip.file('compose.yaml').async('string');
 assert.match(compose,/application:/);assert.doesNotMatch(compose,/^  fuxa:/m);
 assert.equal(JSON.parse(await zip.file('crucible.json').async('string')).verificationAdapter,'fuxa');
 assert.equal(zip.file('components/fuxa/project.json'),null);
});
test('an obsolete standalone built-in scenario cannot silently restart a retired SCADA',async()=>{
 const runtime=new SandboxRuntimeService({directory:'unused',findById:async()=>({deploymentMode:'fixed-baseline'})});
 await assert.rejects(runtime.prepare('unused-id'),error=>error.code==='LEGACY_SCENARIO' && error.status===409);
});

test('upgrade removes only the owned retired reference volume, retaining uploaded data',async()=>{
 const id='11111111-1111-4111-8111-111111111111',project='crucible_sb_'+id.replaceAll('-',''),name=project+'_fuxa-data';let removed=[];
 const runtime=new SandboxRuntimeService({directory:'unused',location:()=>{}},{docker:async args=>{
   if(args[1]==='ls')return {stdout:name+'\n'+project+'_uploaded-appdata'};
   if(args[1]==='inspect')return {stdout:JSON.stringify([{Labels:{'io.crucible.sandbox':id,'com.docker.compose.project':project,'com.docker.compose.volume':'fuxa-data'}}])};
   if(args[1]==='rm')removed.push(args[2]);return {stdout:''};
 }});runtime.recordEvent=async()=>{};
 await runtime.removeRetiredReferenceVolume(id);assert.deepEqual(removed,[name]);
 runtime.docker=async args=>{assert.equal(args[1],'ls');return {stdout:project+'_uploaded-appdata'};};
 await runtime.removeRetiredReferenceVolume(id);assert.deepEqual(removed,[name]);
});
test('upgrade refuses to remove a retired volume with another owner',async()=>{
 const id='11111111-1111-4111-8111-111111111111',name='crucible_sb_'+id.replaceAll('-','')+'_fuxa-data';let removed=false;
 const runtime=new SandboxRuntimeService({directory:'unused',location:()=>{}},{docker:async args=>{
   if(args[1]==='ls')return {stdout:name};
   if(args[1]==='inspect')return {stdout:JSON.stringify([{Labels:{'io.crucible.sandbox':'another-owner'}}])};
   removed=true;return {stdout:''};
 }});
 await assert.rejects(runtime.removeRetiredReferenceVolume(id),error=>error.code==='OWNERSHIP_CONFLICT');assert.equal(removed,false);
});
