import test from 'node:test';
import assert from 'node:assert/strict';
import {BackendClient} from '../electron/services/backend-client.mjs';

test('backend error statuses and malformed JSON become visible client errors', async () => {
  const rejected = new BackendClient({fetchImpl: async () => new Response(JSON.stringify({error: 'Name conflict'}), {status: 409})});
  await assert.rejects(rejected.list(), /Name conflict/);
  const broken = new BackendClient({fetchImpl: async () => new Response('not JSON')});
  await assert.rejects(broken.list(), /unreadable response/);
  const invalid = new BackendClient({fetchImpl: async () => Response.json(null)});
  await assert.rejects(invalid.list(), /invalid response/);
  const offline = new BackendClient({fetchImpl: async () => {throw new Error('ECONNREFUSED');}});
  await assert.rejects(offline.list(), /backend is unavailable/);
  const timeout = new BackendClient({fetchImpl: async () => {throw new DOMException('Timeout', 'TimeoutError');}});
  await assert.rejects(timeout.list(), /timed out/);
});

test('desktop package staging sends bounded multipart bytes and checks the server confirmation', async () => {
  let request;
  const client = new BackendClient({fetchImpl: async (url, options) => {request = {url, options};return Response.json({success: true, sandbox: {id: 'sandbox-id'}, alreadyStaged: false});}});
  const result = await client.stage({id: 'app-id', name: 'Demo', environment: 'web', filename: 'demo.zip'}, Buffer.from('zip-bytes'));
  assert.ok(request.url.endsWith('/api/packages/stage'));
  assert.equal(request.options.body.get('name'), 'Demo');
  assert.equal(await request.options.body.get('package').text(), 'zip-bytes');
  assert.ok(request.options.signal instanceof AbortSignal);
  assert.equal(result.sandbox.id, 'sandbox-id');
});

test('a list read recovers after a temporary restart; writes are never automatically repeated', async () => {
  let reads = 0;
  const client = new BackendClient({fetchImpl: async () => {
    if (++reads === 1) throw new Error('ECONNREFUSED');
    return Response.json({sandboxes: []});
  }});
  assert.deepEqual(await client.list(), []);
  assert.equal(reads, 2);
  let writes = 0;
  const offline = new BackendClient({fetchImpl: async () => {writes++;throw new Error('ECONNREFUSED');}});
  await assert.rejects(offline.remove('id'), error => error.code === 'BACKEND_UNAVAILABLE');
  await assert.rejects(offline.stage({filename: 'demo.zip'}, Buffer.from('zip')), error => error.code === 'BACKEND_UNAVAILABLE');
  assert.equal(writes, 2);
});

test('HTTP failures keep their status and code and are not retried', async () => {
  let calls = 0;
  const client = new BackendClient({fetchImpl: async () => {calls++;return Response.json({error: 'Name conflict', code: 'NAME_CONFLICT'}, {status: 409});}});
  await assert.rejects(client.list(), error => error.status === 409 && error.code === 'NAME_CONFLICT');
  assert.equal(calls, 1);
});
