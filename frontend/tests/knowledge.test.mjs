import test from 'node:test';
import assert from 'node:assert/strict';
import {renderKnowledge} from '../src/knowledge.js';
function fixture(){return {discovery:{runId:'test-run',capturedAt:new Date().toISOString(),status:'complete'},catalog:{revision:'test',reviewedAt:'2026-11-26'},summary:{conditions_verified:0,potentially_relevant:1,not_applicable:0,insufficient_information:0},results:[{title:'Parameter context',status:'potentially_relevant',assetId:'plc',identifiers:['T0836'],summary:'Context only',reasons:['Read does not prove write'],conditions:[{label:'Write authorization',status:'unknown',evidence:[]}],possibleConsequence:'Simulated values could change',verification:'Not tested',sourceIds:['source']}],sources:[{title:'Source',publisher:'Publisher',reviewedAt:'2026-11-26',url:'https://example.test/'}],limitations:['Not exhaustive'],unmatchedRecords:[]};}
test('knowledge UI distinguishes possible context from confirmed vulnerabilities and execution',()=>{
 const html=renderKnowledge(fixture());assert.match(html,/Potentially relevant/);assert.match(html,/does not confirm vulnerabilities/);assert.match(html,/Attack execution: separate phase/);assert.match(html,/Write authorization/);assert.match(html,/Unknown/);
});
test('untrusted source and asset text is escaped in the security context view',()=>{
 const r=fixture();r.results[0].title='<script>bad</script>';r.results[0].conditions[0].evidence=[{name:'<img onerror="bad">'}];r.sources[0].url='javascript:<script>bad</script>';
 const html=renderKnowledge(r);assert.ok(!html.includes('<script>'));assert.ok(!html.includes('<img'));assert.match(html,/&lt;script&gt;/);assert.ok(!html.includes('href="javascript:'));
});
test('stale and overdue knowledge are clearly labelled',()=>{
 const r=fixture();r.isStale=true;r.sourceReviewOverdue=true;const html=renderKnowledge(r);assert.match(html,/Historical or incomplete/);assert.match(html,/review is overdue/);
});
test('no matched records is not presented as proof of security',()=>{
 const r=fixture();r.results=[];const html=renderKnowledge(r);assert.match(html,/does not establish that the environment is secure/);
});
test('review coverage and version-excluded prerequisites stay distinct and source notes are escaped',()=>{
 const r=fixture();r.catalog.reviewCoverage={reviewed:29,advisories:29,versionConflicts:['GHSA-test']};
 r.results[0].upstream={versionNote:'<script>bad</script>',evidenceNote:'<img onerror="bad">'};
 r.results[0].conditions[0].evaluation='not_evaluated_version_excluded';
 const html=renderKnowledge(r);assert.match(html,/29\/29/);assert.match(html,/Not evaluated: version excluded/);assert.ok(!html.includes('<script>'));assert.ok(!html.includes('<img'));assert.match(html,/&lt;script&gt;/);
});


import {openKnowledge,contextRefreshMessage} from '../src/knowledge.js';
test('fresh discovery with old analysis requests a rebuild rather than another scan',()=>{
 const r=fixture();r.isStale=true;r.staleReasons=['application_analysis_changed'];assert.match(contextRefreshMessage(r),/Build security context/);assert.ok(!contextRefreshMessage(r).includes('Run discovery'));
 r.staleReasons=['newer_discovery'];assert.match(contextRefreshMessage(r),/another scan is not needed/);
 r.staleReasons=['snapshot_older_than_five_minutes'];assert.match(contextRefreshMessage(r),/five minutes/);
});
test('limited source context exposes its concrete runtime verification remedy safely',()=>{
 const r=fixture();r.codeContext={available:false,runtime:{unavailable:'Unreviewed image <script>bad</script>'}};const html=renderKnowledge(r);assert.match(html,/Unreviewed image/);assert.ok(!html.includes('<script>'));
});
test('building knowledge refreshes its graph and ignores the delayed initial graph',async()=>{
 const elements=new Map();const element=()=>({disabled:false,innerHTML:'',textContent:'',listeners:{},addEventListener(name,fn){this.listeners[name]=fn;}});
 const dialog={isConnected:true,classList:{add(){}},setAttribute(){},querySelector(id){if(!elements.has(id))elements.set(id,element());return elements.get(id);},close(){}};
 let resolveOldGraph;const oldGraph=new Promise(r=>resolveOldGraph=r);let reads=0;
 const graph=(id)=>({runId:id,status:'supported',source:{id,version:'1.3.6',origin:'retained_pinned_image_source'},runtime:{fileVerification:'selected_files_exact_match'},summary:{matchedFiles:12},graph:{nodes:[],edges:[]},paths:[],correlations:[],configuration:{},limitations:[]});
 const fresh={...fixture(),codeContext:{available:true,analysisRunId:'new',sourceId:'new'}};
 globalThis.window={crucible:{sandboxes:{applicationAnalysis:async()=>++reads===1?oldGraph:graph('new'),knowledge:async()=>fixture(),buildKnowledge:async()=>fresh}}};
 try{openKnowledge({sandbox:{id:'sandbox',name:'FUXA'},showModal:()=>dialog});await new Promise(r=>setImmediate(r));await elements.get('#build-knowledge').listeners.click();resolveOldGraph(graph('old'));await new Promise(r=>setImmediate(r));assert.match(elements.get('#application-analysis').innerHTML,/Revision: new/);assert.ok(!elements.get('#application-analysis').innerHTML.includes('Revision: old'));assert.match(elements.get('#knowledge-results').innerHTML,/matching selected source available/);}finally{delete globalThis.window;}
});
