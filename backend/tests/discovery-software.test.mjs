import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeInstalledIdentity,identifyHttpSoftware,combineSoftware,collectInstalledIdentity} from '../services/discovery-software.mjs';
import {compareSets,evaluateDiscovery} from '../services/discovery-accuracy.mjs';

test('installed FUXA package version is independent of image/project versions',()=>{
 const entries=normalizeInstalledIdentity({runtime:{name:'Node.js',version:'22.23.4'},packages:[{name:'fuxa-server',version:'1.3.6-3032',path:'/usr/src/app/FUXA/server/package.json',password:'not exported'}]},'node');
 assert.equal(entries.find(e=>e.kind==='application').version,'1.3.6-3032');
 assert.equal(entries[0].kind,'runtime');assert.equal(entries[1].source,'installed_package_metadata');assert.ok(!JSON.stringify(entries).includes('password'));
});
test('unrelated manifests, malformed versions and unexpected interpreter output are rejected',()=>{
 assert.deepEqual(normalizeInstalledIdentity({runtime:{name:'Python',version:'3.11.2'},packages:[{name:'fuxa-server',version:'latest',path:'/app/package.json'},{name:'secret',version:'1.2.3',path:'/secrets/private.json'}]},'node'),[]);
 assert.deepEqual(normalizeInstalledIdentity({packages:[{name:'other',version:'1.2.3',path:'Python distribution metadata: pymodbus'}]},'python'),[]);
});
test('Pymodbus is a library, not a PLC hardware/vendor identity',()=>{
 const [entry]=normalizeInstalledIdentity({packages:[{name:'pymodbus',version:'3.6.9',path:'Python distribution metadata: pymodbus'}]},'python');
 assert.equal(entry.kind,'library');assert.equal(entry.name,'Pymodbus');
});
test('HTTP banners retain reported provenance and absent versions stay unknown',()=>{
 const entries=identifyHttpSoftware({name:'HTTP',server:'nginx/1.24.0',poweredBy:'Express'});
 assert.equal(entries[0].version,'1.24.0');assert.equal(entries[1].version,null);assert.ok(entries.every(e=>e.confidence==='reported'));
 assert.deepEqual(identifyHttpSoftware({name:'TCP',server:'nginx/1.24.0'}),[]);
});
test('ports, project version, role and image tags never invent software identities',()=>{
 const report=combineSoftware(null,[{id:'502',protocol:{name:'Modbus/TCP'},configuration:{projectVersion:'99.99.99'}}]);
 assert.equal(report.status,'unknown');assert.deepEqual(report.entries,[]);
});
test('different reported versions remain visible rather than silently overwriting evidence',()=>{
 const result=combineSoftware({entries:[{name:'nginx',version:'1.22.0',source:'installed_package_metadata'}]},[{id:'8080',protocol:{name:'HTTP',server:'nginx/1.24.0'}}]);
 assert.equal(result.entries.length,2);assert.notEqual(result.entries[0].version,result.entries[1].version);
});
test('metadata collector uses fixed argv and failure returns unknown without backend error',async()=>{
 const calls=[];const result=await collectInstalledIdentity({runtimeId:'owned-runtime',state:'running'},async(args)=>{calls.push(args);throw Error('unsupported');});
 assert.equal(result.status,'unknown');assert.equal(calls.length,2);assert.ok(calls.every(args=>args[0]==='exec'&&args[2]==='1000:1000'&&args[7]==='owned-runtime'));
 assert.equal((await collectInstalledIdentity({state:'exited'},()=>assert.fail())).status,'unavailable');
});
test('oversized or invalid metadata does not enter the report',async()=>{
 const result=await collectInstalledIdentity({runtimeId:'owned',state:'running'},async()=>({stdout:'x'.repeat(17000)}));
 assert.deepEqual(result.entries,[]);
});
test('accuracy metrics expose both false positives and false negatives with no empty-set 100 percent',()=>{
 const result=compareSets(['a','b'],['a','invented']);assert.equal(result.precision,.5);assert.equal(result.recall,.5);assert.deepEqual(result.missing,['b']);assert.deepEqual(result.unexpected,['invented']);
 assert.equal(compareSets([],[]).precision,null);assert.equal(compareSets(['a'],[]).recall,0);
});
test('accuracy oracle catches wrong software versions and untested prohibited paths',()=>{
 const snapshot={assets:[{id:'a',interfaces:[],endpoints:[],software:{entries:[{name:'FUXA',kind:'application',version:'wrong'}]}}],observations:[]};
 const result=evaluateDiscovery(snapshot,{name:'negative case',assets:['a'],memberships:[],endpoints:[],paths:[{key:'a|b|502',reachable:false}],software:[{asset:'a',name:'FUXA',kind:'application',version:'1.3.6'}]});
 assert.equal(result.passed,false);assert.equal(result.software[0].versionMatches,false);assert.equal(result.pathChecks[0].checked,false);
});
