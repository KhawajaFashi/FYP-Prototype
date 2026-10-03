import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeEntries, inspectPackage} from '../src/package.js';

const entry = path => ({path,size:10});
test('single project folder is normalized and nested components are preserved',()=>{
  const entries=normalizeEntries(['project/compose.yaml','project/topology.yaml','project/scenario.yaml','project/components/hmi/Dockerfile'].map(entry));
  assert.deepEqual(entries.map(e=>e.path),['compose.yaml','topology.yaml','scenario.yaml','components/hmi/Dockerfile']);
  assert.equal(inspectPackage(entries,'ics').valid,true);
});
test('web package accepts supported Compose filenames without ICS manifests',()=>{
  for(const name of ['compose.yaml','compose.yml','docker-compose.yaml','docker-compose.yml'])assert.equal(inspectPackage([entry(name)],'web').valid,true);
  assert.equal(inspectPackage([entry('Dockerfile')],'web').valid,false);
});
test('industrial package requires both topology and scenario definitions at root',()=>{
  assert.equal(inspectPackage([entry('compose.yaml'),entry('topology.yaml')],'ics').valid,false);
  assert.equal(inspectPackage([entry('compose.yaml'),entry('topology.yaml'),entry('nested/scenario.yaml')],'ics').valid,false);
});
test('archive traversal, absolute and duplicate paths are rejected',()=>{
  for(const path of ['../compose.yaml','project/../compose.yaml','/compose.yaml','C:/compose.yaml','project\\compose.yaml','./compose.yaml'])assert.throws(()=>normalizeEntries([entry(path)]),/unsafe file path/);
  assert.throws(()=>normalizeEntries([entry('compose.yaml'),entry('compose.yaml')]),/duplicate/);
});
test('credential-like files are flagged while documented env templates are allowed',()=>{
  const report=inspectPackage(['compose.yaml','.env','.env.production','tls/server.key','.env.example','.env.sample','.env.template'].map(entry),'web');
  assert.deepEqual(report.secretPaths,['.env','.env.production','tls/server.key']);
});
