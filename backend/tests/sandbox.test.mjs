import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import {mkdtemp, readFile, writeFile, readdir, mkdir, rm} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import JSZip from 'jszip';
import {SandboxService} from '../services/sandbox.service.mjs';
import {createBackend} from '../app.mjs';

const files = {'compose.yaml': 'services:\n  api:\n    image: nginx:alpine\n', 'app/index.html': '<h1>Demo</h1>'};
async function archive(contents = files, options = {}) {
  const zip = new JSZip();for (const [name, text] of Object.entries(contents)) zip.file(name, text);
  return zip.generateAsync({type: 'nodebuffer', ...options});
}
async function temporary(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'crucible-sandbox-test-'));
  t.after(() => rm(root, {recursive: true, force: true}));return root;
}
const input = (bytes, name = 'Demo') => ({name, environment: 'web', archiveBytes: bytes});

test('staging extracts normalized files, persists across restart and reports no running runtime', async t => {
  const directory = await temporary(t), store = new SandboxService(directory);
  const wrapped = Object.fromEntries(Object.entries(files).map(([filename, content]) => ['project/' + filename, content]));
  const result = await store.stage(input(await archive(wrapped)));
  assert.equal(result.alreadyStaged, false);
  assert.equal(result.sandbox.status, 'staged');assert.equal(result.sandbox.runtimeStatus, 'not_provisioned');
  assert.equal(await readFile(path.join(directory, result.sandbox.id, 'app/index.html'), 'utf8'), files['app/index.html']);
  assert.equal((await new SandboxService(directory).list())[0].fingerprint, result.sandbox.fingerprint);
});

test('simultaneous identical requests, renamed ZIPs and recompressed contents return one sandbox', async t => {
  const store = new SandboxService(await temporary(t));
  const bytes = await archive();
  const results = await Promise.all([store.stage(input(bytes)), store.stage(input(bytes)), store.stage(input(await archive(files, {compression: 'DEFLATE'}), 'Renamed application'))]);
  assert.equal(new Set(results.map(result => result.sandbox.id)).size, 1);
  assert.equal(results.filter(result => !result.alreadyStaged).length, 1);
  assert.equal((await store.list()).length, 1);
});

test('same name with different content conflicts and leaves the first sandbox intact', async t => {
  const store = new SandboxService(await temporary(t));
  const saved = await store.stage(input(await archive()));
  await assert.rejects(store.stage(input(await archive({...files, 'app/index.html': 'version two'}), ' demo ')), error => error.status === 409 && error.code === 'NAME_CONFLICT');
  assert.equal((await store.list())[0].id, saved.sandbox.id);
});

test('unsafe ZIP paths, metadata replacement and symlinks are rejected before creating a directory', async t => {
  const directory = await temporary(t), store = new SandboxService(directory);
  for (const filename of ['../outside.txt', '/absolute.txt', 'C:/outside.txt', 'app\\outside.txt', 'sandbox-metadata.json', 'app/.', 'NUL.txt']) {
    await assert.rejects(store.stage(input(await archive({...files, [filename]: 'unsafe'}))), /unsafe|reserved|duplicate/i);
  }
  const zip = new JSZip();zip.file('compose.yaml', files['compose.yaml']);zip.file('link', 'outside', {unixPermissions: 0o120777});
  await assert.rejects(store.stage(input(await zip.generateAsync({type: 'nodebuffer', platform: 'UNIX'}))), /Symbolic links/);
  assert.deepEqual(await readdir(directory), []);
});

test('invalid and missing sandbox identifiers never remove the storage root or adjacent data', async t => {
  const directory = await temporary(t), store = new SandboxService(path.join(directory, 'sandboxes'));
  await store.init();const sentinel = path.join(directory, 'keep.txt');await writeFile(sentinel, 'keep');
  for (const id of ['..', '../outside', '.', 'not-a-uuid']) await assert.rejects(store.remove(id), /identifier/);
  await assert.rejects(store.remove(randomUUID()), error => error.status === 404);
  assert.equal(await readFile(sentinel, 'utf8'), 'keep');
  assert.deepEqual(await readdir(store.model.directory), []);
});

test('legacy duplicates remain visible and their content is reused by a new staging request', async t => {
  const directory = await temporary(t);
  const ids = [randomUUID(), randomUUID()];
  for (const id of ids) {
    await mkdir(path.join(directory, id, 'app'), {recursive: true});
    for (const [filename, content] of Object.entries(files)) await writeFile(path.join(directory, id, filename), content);
    await writeFile(path.join(directory, id, 'sandbox-metadata.json'), JSON.stringify({id, name: 'Legacy', environment: 'web', status: 'staged', files: Object.keys(files), extractedFilesCount: 2, stagedAt: Date.now()}));
  }
  const store = new SandboxService(directory), records = await store.list();
  assert.equal(records.length, 2);assert.equal(records.filter(record => record.duplicateOf).length, 1);
  const reused = await store.stage(input(await archive(), 'New name'));
  assert.equal(reused.alreadyStaged, true);assert.ok(ids.includes(reused.sandbox.id));
  assert.equal((await readdir(directory)).length, 2);
});

test('invalid manifests, environments and sensitive files are checked independently in the backend', async t => {
  const store = new SandboxService(await temporary(t));
  await assert.rejects(store.stage(input(await archive({'README.md': 'No compose'}))), /Required package files/);
  await assert.rejects(store.stage(input(await archive({...files, 'compose.yaml': ' '}))), /readable configuration/);
  await assert.rejects(store.stage({...input(await archive()), environment: 'invalid'}), /environment/);
  await assert.rejects(store.stage(input(await archive({...files, '.env': 'TEST_TOKEN=test'}))), /sensitive-file/);
  const accepted = await store.stage({...input(await archive({...files, '.env': 'TEST_TOKEN=test'})), acknowledgedSecrets: true});
  assert.equal(accepted.sandbox.extractedFilesCount, 3);
});

test('oversized declared ZIP contents fail without expanding the archive or leaving staged files', async t => {
  const directory = await temporary(t), store = new SandboxService(directory);
  const bytes = await archive();const central = bytes.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
  bytes.writeUInt32LE(101 * 1024 * 1024, central + 24);
  await assert.rejects(store.stage(input(bytes)), /exceeds 100 MB/);
  assert.deepEqual(await readdir(directory), []);
});

test('HTTP multipart staging, idempotency, listing and scoped deletion use meaningful status codes', async t => {
  const {app} = await createBackend({sandboxRoot: await temporary(t), logError: error => {throw error;}});
  const server = app.listen(0, '127.0.0.1');await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = 'http://127.0.0.1:' + server.address().port;
  async function post(bytes, name = 'HTTP demo') {
    const form = new FormData();form.set('package', new Blob([bytes]), 'package.zip');form.set('name', name);form.set('environment', 'web');
    return fetch(url + '/api/packages/stage', {method: 'POST', body: form});
  }
  let response = await post(await archive());assert.equal(response.status, 201);const result = await response.json();
  assert.equal(result.sandbox.deploymentMode,'fixed-industrial');
  response = await post(await archive(), 'Renamed');assert.equal(response.status, 200);assert.equal((await response.json()).sandbox.id, result.sandbox.id);
  response = await post(await archive({...files, 'app/index.html': 'Changed'}));assert.equal(response.status, 409);
  assert.equal((await (await fetch(url + '/api/sandboxes')).json()).sandboxes.length, 1);
  response = await post(Buffer.from('not a ZIP'), 'Invalid');assert.equal(response.status, 400);
  response = await fetch(url + '/api/sandboxes/not-a-uuid', {method: 'DELETE'});assert.equal(response.status, 400);
  response = await fetch(url + '/api/sandboxes/' + result.sandbox.id, {method: 'DELETE'});assert.equal(response.status, 200);
  response = await fetch(url + '/api/sandboxes/' + result.sandbox.id, {method: 'DELETE'});assert.equal(response.status, 404);
  response = await fetch(url + '/api/packages/stage', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: '{broken'});assert.equal(response.status, 400);
  response = await fetch(url + '/api/sandboxes', {headers: {Origin: 'https://unrelated.example'}});assert.equal(response.status, 403);
  assert.equal((await (await fetch(url + '/health')).json()).capabilities.provisioning, true);
});

test('base64 compatibility uses the same controller and async failures use the shared error handler', async t => {
  const logged = [];
  const {app, service} = await createBackend({sandboxRoot: await temporary(t), logError: error => logged.push(error)});
  const server = app.listen(0, '127.0.0.1');await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = 'http://127.0.0.1:' + server.address().port;
  const body = JSON.stringify({name: 'Legacy client', environment: 'web', archiveBase64: (await archive()).toString('base64')});
  let response = await fetch(url + '/api/packages/deploy', {method: 'POST', headers: {'Content-Type': 'application/json'}, body});
  assert.equal(response.status, 201);
  response = await fetch(url + '/api/packages/stage', {method: 'POST', headers: {'Content-Type': 'application/json'}, body});
  assert.equal(response.status, 200);
  assert.equal((await response.json()).alreadyStaged, true);
  service.model.findAll = async () => {throw new Error('Private filesystem failure');};
  response = await fetch(url + '/api/sandboxes');
  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), {error: 'The backend could not complete this operation.', code: 'REQUEST_FAILED'});
  assert.equal(logged.length, 1);
});

test('a list waits for a deletion to finish instead of reading partially removed files', async t => {
  const service = new SandboxService(await temporary(t));
  const staged = await service.stage(input(await archive()));
  let finishDelete, deletionStarted;
  const started = new Promise(resolve => {deletionStarted = resolve;});
  const deleteById = service.model.deleteById.bind(service.model);
  service.model.deleteById = async id => {
    deletionStarted();
    await new Promise(resolve => {finishDelete = resolve;});
    return deleteById(id);
  };
  const removal = service.remove(staged.sandbox.id);
  await started;
  let listed = false;
  const listing = service.list().then(records => {listed = true;return records;});
  await Promise.resolve();
  assert.equal(listed, false);
  finishDelete();
  await removal;
  assert.deepEqual(await listing, []);
});

test('sandbox runtime endpoints report runtime state, allow stopping, and handle unknown sandbox identifiers', async t => {
  const {app} = await createBackend({sandboxRoot: await temporary(t)});
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = 'http://127.0.0.1:' + server.address().port;

  const stageRes = await fetch(url + '/api/packages/stage', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({name: 'Runtime App', environment: 'web', archiveBase64: (await archive()).toString('base64')})
  });
  const staged = await stageRes.json();
  const id = staged.sandbox.id;

  // Runtime status query
  const runtimeRes = await fetch(`${url}/api/sandboxes/${id}/runtime`);
  assert.equal(runtimeRes.status, 200);
  const runtimeData = await runtimeRes.json();
  assert.equal(runtimeData.sandboxId, id);
  assert.ok(['not_provisioned', 'stopped'].includes(runtimeData.runtimeStatus));

  // Stop endpoint
  const stopRes = await fetch(`${url}/api/sandboxes/${id}/stop`, { method: 'POST' });
  assert.equal(stopRes.status, 200);
  const stopData = await stopRes.json();
  assert.equal(stopData.success, true);
  assert.equal(stopData.runtimeStatus, 'stopped');

  // Unknown ID returns 404 or 400
  const unknownId = randomUUID();
  const unknownRes = await fetch(`${url}/api/sandboxes/${unknownId}/runtime`);
  assert.equal(unknownRes.status, 404);
});
