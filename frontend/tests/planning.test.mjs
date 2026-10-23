import test from 'node:test';
import assert from 'node:assert/strict';
import {renderPlan} from '../src/planning.js';
const fixture=()=>({title:'Assessment proposal',overview:'Review recorded access conditions.',isStale:false,provider:{model:'local-model',promptVersion:'v1'},request:{originAssetId:'application'},knowledgeRunId:'knowledge',discoveryRunId:'discovery',steps:[{sequence:1,action:'propose_parameter_test',targetAssetId:'plc',readiness:'blocked_pending_prerequisites',rationale:'Check the missing prerequisites.',expectedEvidence:'Verified authorization conditions.',dependsOn:[],prerequisites:['Write permission is unknown'],knowledgeIds:['k1'],sourceIds:['s1'],executionStatus:'not_executed'}],limitations:['No physical impact predicted.'],notes:['Planning only.'],validation:{checks:['scope','direct_reachability']}});
test('plan UI displays blocked proposals and explicitly separates execution',()=>{
 const html=renderPlan(fixture());assert.match(html,/Blocked pending prerequisites/);assert.match(html,/Nothing has been executed/);assert.match(html,/Execution approved: no/);assert.match(html,/Write permission is unknown/);
});
test('model rationale, titles and metadata cannot inject renderer markup',()=>{
 const plan=fixture();plan.title='<script>bad</script>';plan.steps[0].rationale='<img onerror="bad">';plan.provider.model='<iframe>';const html=renderPlan(plan);assert.ok(!html.includes('<script>'));assert.ok(!html.includes('<img'));assert.ok(!html.includes('<iframe>'));assert.match(html,/&lt;script&gt;/);
});
test('historical plans are labelled outdated with their original evidence references',()=>{
 const plan=fixture();plan.isStale=true;const html=renderPlan(plan);assert.match(html,/plan is outdated/);assert.match(html,/Knowledge run: knowledge/);assert.match(html,/Assumed test origin/);
});
