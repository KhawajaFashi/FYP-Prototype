import test from 'node:test';import assert from 'node:assert/strict';import {runPlanningWorkflow} from '../src/planning.js';
const request={objective:'attack_surface',originAssetId:'app',targetAssetIds:['plc']};
function setup(){const calls=[],k={isStale:false,discovery:{status:'complete',capturedAt:new Date().toISOString()},codeContext:{analysisRunId:'a'},assets:[{id:'app',state:'running'},{id:'plc',state:'running'}]};return {calls,k,api:{discover:async()=>{calls.push('discover');return {status:'complete'};},analyzeApplication:async()=>{calls.push('analyse');return {runId:'a'};},buildKnowledge:async()=>{calls.push('knowledge');return k;},knowledge:async()=>{calls.push('read');return k;},generatePlan:async(id,r)=>{calls.push('plan');assert.deepEqual(r,request);return {executionApproved:false};}}};}
test('refresh and plan runs all stages in order with unchanged requested scope',async()=>{const {calls,api}=setup();await runPlanningWorkflow({api,id:'lab',request,mode:'refresh'});assert.deepEqual(calls,['discover','analyse','knowledge','plan']);});
test('reuse reads current evidence and does not refresh discovery or Joern',async()=>{const {calls,api}=setup();await runPlanningWorkflow({api,id:'lab',request,mode:'reuse'});assert.deepEqual(calls,['read','plan']);});
test('reuse cannot bypass stale evidence and partial discovery never starts a model',async()=>{let x=setup();x.k.isStale=true;await assert.rejects(runPlanningWorkflow({api:x.api,id:'lab',request,mode:'reuse'}),/outdated/);assert.deepEqual(x.calls,['read']);x=setup();x.api.discover=async()=>({status:'partial'});await assert.rejects(runPlanningWorkflow({api:x.api,id:'lab',request,mode:'refresh'}),/did not finish/);assert.deepEqual(x.calls,[]);});
test('changed or removed target assets stop the workflow before inference',async()=>{const {calls,k,api}=setup();k.assets[1].state='exited';await assert.rejects(runPlanningWorkflow({api,id:'lab',request,mode:'refresh'}),/assets changed/);assert.ok(!calls.includes('plan'));});
test('closing during refresh prevents later stages and model generation',async()=>{const x=setup();let active=true;x.api.discover=async()=>{active=false;return {status:'complete'};};await assert.rejects(runPlanningWorkflow({api:x.api,id:'lab',request,mode:'refresh',isActive:()=>active}),/closed/);assert.equal(x.calls.length,0);});

test('a refreshed Analysis result is handed back to the workspace before planning',async()=>{const x=setup();let result;await runPlanningWorkflow({api:x.api,id:'lab',request,mode:'refresh',onAnalysisUpdated:value=>{result=value;assert.ok(!x.calls.includes('plan'));}});assert.equal(result.report,x.k);assert.equal(result.analysis.runId,'a');});

 test('refresh preserves the specific source-check failure and never starts inference',async()=>{
 const x=setup();x.k.codeContext={...x.k.codeContext,available:false,runtime:{unavailable:'Runtime image needs source review; repeating discovery will not resolve this.'}};
 await assert.rejects(runPlanningWorkflow({api:x.api,id:'lab',request,mode:'refresh'}),/repeating discovery will not resolve/);
 assert.deepEqual(x.calls,['discover','analyse','knowledge']);
 });
 test('incomplete refreshed analysis directs to evidence instead of a refresh loop',async()=>{
 const x=setup();x.k.isStale=true;
 await assert.rejects(runPlanningWorkflow({api:x.api,id:'lab',request,mode:'refresh'}),/Open Analysis > Evidence/);
 assert.ok(!x.calls.includes('plan'));
 });
