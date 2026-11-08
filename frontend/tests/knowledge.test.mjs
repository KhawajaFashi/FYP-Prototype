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
