import test from 'node:test';
import assert from 'node:assert/strict';
import {renderApplicationGraph} from '../src/knowledge.js';
const fixture=()=>({isStale:false,status:'supported',source:{version:'1.3.6-3032',origin:'retained_pinned_image_source',id:'source-hash'},runtime:{fileVerification:'selected_files_exact_match'},summary:{matchedFiles:12},graph:{nodes:[{id:'node',label:'client.writeRegister',kind:'communication',certainty:'static',provenance:{file:'runtime/devices/modbus/index.js',startLine:650,endLine:652}}],edges:[]},paths:[{title:'Native FUXA control request',status:'reviewed_static_path',nodeIds:['node'],relationships:'Inferred dispatch, not an attacker pivot',unresolved:['Actor authorization']}],correlations:[{source:'uploaded-application',target:'modbus-conduit',port:502,status:'observed_connection',evidence:[{kind:'passive_zeek'}],qualification:'Observed flow only'}],configuration:{qualification:'Stored configuration, not effective authorization'},limitations:['Bounded server source only']});
test('focused graph shows source locations, runtime evidence and explicit uncertainty',()=>{
 const html=renderApplicationGraph(fixture());assert.match(html,/Matching source verified/);assert.match(html,/runtime\/devices\/modbus\/index.js:650/);assert.match(html,/Actor authorization/);assert.match(html,/passive_zeek/);assert.match(html,/Inspect code reference/);
});
test('source and graph text cannot inject markup or link actions',()=>{
 const f=fixture();f.source.origin='<script>bad</script>';f.graph.nodes[0].label='<img onerror="bad">';f.graph.nodes[0].id='" onclick="bad';const html=renderApplicationGraph(f);assert.ok(!html.includes('<script>'));assert.ok(!html.includes('<img'));assert.match(html,/&lt;script&gt;/);
});
test('limited and stale analysis is labelled instead of being presented as verified',()=>{
 const f=fixture();f.status='limited';assert.match(renderApplicationGraph(f),/Limited analysis/);f.isStale=true;assert.match(renderApplicationGraph(f),/Outdated analysis/);
});

test('Joern engine provenance and recorded resource measurements are visible without implying a new job',()=>{
 const f=fixture();f.graph.engine={name:'Joern',version:'4.0.702',cacheHit:true};f.graph.coverage={rawNodes:29552,rawEdges:221061};f.graph.resources={wallSeconds:42.3,containerCpuSeconds:74.5,containerPeakBytes:1284341760};const html=renderApplicationGraph(f);assert.match(html,/Graph engine: Joern 4.0.702/);assert.match(html,/Reused matching source graph/);assert.match(html,/core-seconds/);assert.match(html,/cache reads do not rerun Joern/);
});
