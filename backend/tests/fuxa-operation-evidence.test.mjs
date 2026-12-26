import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {loadApplicationSource} from '../services/application-analysis.service.mjs';
import {deriveFuxaOperationEvidence} from '../services/fuxa-operation-evidence.mjs';
import {createHash} from 'node:crypto';
const source=await loadApplicationSource({findById:async()=>({fingerprint:'fixture'}),readContents:async()=>new Map()},'fixture');
const project=JSON.parse(await readFile(new URL('../../sandbox/scenarios/petroleum-tank/components/fuxa/project.json',import.meta.url)));
const config={projectHash:'fixture-project',tank:{bindings:Object.fromEntries(['level','fillDemand'].map(id=>{const t=project.devices.tank.tags[id];return [id,{memory:t.memaddress,address:t.address,type:t.type,divisor:t.divisor??null}];}))}};
test('operation evidence proves actual source routes and distinguishes stored tag semantics from authorization',()=>{
 const e=deriveFuxaOperationEvidence(source,config,true);assert.equal(e.status,'verified_selected_source');assert.equal(e.contracts.length,2);assert.equal(e.contracts.find(c=>c.method==='POST').route,'/api/setTagValue');assert.equal(e.contracts.find(c=>c.method==='GET').source.line,76);assert.equal(e.tagBindings.fillDemand.type,'Bool');assert.equal(e.tagBindings.level.divisor,100);assert.equal(e.identityEvidence.rolesVerified,false);assert.equal(e.baselineEvidence.currentTagValues,null);
});
test('changed request shape cannot inherit a supported write operation',()=>{
 const changed=structuredClone(source);changed.files.find(f=>f.path==='api/command/index.js').text=changed.files.find(f=>f.path==='api/command/index.js').text.replaceAll('req.body.tags','req.body.other');const e=deriveFuxaOperationEvidence(changed,config,true);assert.ok(!e.contracts.some(c=>c.method==='POST'));
});
test('unverified runtime and unsupported syntax do not produce verified operation contracts',()=>{
 assert.equal(deriveFuxaOperationEvidence(source,config,false).contracts.length,0);const changed=structuredClone(source),file=changed.files.find(f=>f.path==='api/command/index.js');file.text='not valid source {';assert.equal(deriveFuxaOperationEvidence(changed,config,true).status,'source_bytes_mismatch');file.sha256=createHash('sha256').update(file.text).digest('hex');assert.equal(deriveFuxaOperationEvidence(changed,config,true).status,'unsupported_source_syntax');
});
