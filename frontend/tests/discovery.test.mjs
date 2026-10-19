import test from 'node:test';
import assert from 'node:assert/strict';
import {renderDiscovery,renderTopology} from '../src/discovery.js';
function fixture(){return {capturedAt:new Date().toISOString(),status:'complete',summary:{assets:1,zones:1,confirmedEndpoints:0,testedPaths:0},assets:[{id:'app',service:'app',name:'Application under test',management:false,state:'running',health:'healthy',image:{reference:'node:22',versionLabel:null},interfaces:[{networkKey:'uploaded-default',ipv4:'172.20.0.2',zone:null}],endpoints:[],deviceConfigurations:[]}],links:[],observations:[],scope:{notes:[]},warnings:[],errors:[]};}
test('private application services are not falsely assigned a Purdue control level',()=>{
 const html=renderTopology(fixture());assert.match(html,/Application · no level assigned/);assert.match(html,/Application under test/);assert.ok(!html.includes('Control · Level 2'));
});
test('untrusted discovery names, images and protocol values are escaped in the native report',()=>{
 const s=fixture();s.assets[0].name='<script>alert(1)</script>';s.assets[0].image.reference='<img onerror="bad">';
 const html=renderDiscovery(s);assert.ok(!html.includes('<script>'));assert.ok(!html.includes('<img'));assert.match(html,/&lt;script&gt;/);
});
test('stale evidence is labelled as a recorded snapshot rather than live discovery',()=>{
 const s=fixture();s.isStale=true;const html=renderDiscovery(s);assert.match(html,/recorded snapshot/);assert.match(html,/discover again/);assert.match(html,/Unknown/);
});

test('software identities show version and provenance while escaping reported metadata',()=>{
 const s=fixture();s.assets[0].software={entries:[{name:'FUXA',version:'1.3.6-3032',kind:'application',source:'installed_package_metadata',confidence:'reported',evidence:'<img onerror="bad">'}]};
 const html=renderDiscovery(s);assert.match(html,/Software and versions/);assert.match(html,/1.3.6-3032/);assert.match(html,/installed_package_metadata/);assert.ok(!html.includes('<img'));
});
