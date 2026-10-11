import test from 'node:test';
import assert from 'node:assert/strict';
import {SandboxState} from '../src/sandbox-state.js';

test('refresh callers await the same operation instead of returning early', async () => {
  let finish, calls = 0;
  const state = new SandboxState(() => {calls++;return new Promise(resolve => {finish = resolve;});});
  const first = state.refresh(), second = state.refresh();
  assert.equal(first, second);
  await Promise.resolve();
  finish({ok: true, value: []});
  await second;
  assert.equal(calls, 1);
  assert.equal(state.connection.status, 'online');
  assert.equal(state.refreshing, false);
});

test('successful deletion remains connected and an older response cannot restore the deleted record', async () => {
  for (const response of [{ok: true, value: [{id: 'deleted'}]}, {ok: false, code: 'BACKEND_UNAVAILABLE', error: 'Unavailable'}]) {
    let finish;
    const state = new SandboxState(() => new Promise(resolve => {finish = resolve;}));
    state.staged({id: 'deleted'});
    const pending = state.refresh();
    await Promise.resolve();
    state.removed('deleted');
    finish(response);
    await pending;
    assert.deepEqual(state.records, []);
    assert.equal(state.connection.status, 'online');
    assert.equal(state.connection.error, '');
  }
});

test('HTTP errors prove connectivity; only connection failures mark the backend offline', async () => {
  let response;
  const state = new SandboxState(async () => response);
  state.staged({id: 'kept'});
  response = {ok: false, status: 500, code: 'REQUEST_FAILED', error: 'Operation failed'};
  await state.refresh();
  assert.equal(state.connection.status, 'online');
  assert.equal(state.connection.error, 'Operation failed');
  assert.equal(state.records[0].id, 'kept');
  response = {ok: false, code: 'BACKEND_TIMEOUT', error: 'Timed out'};
  await state.refresh();
  assert.equal(state.connection.status, 'unknown');
  response = {ok: false, code: 'BACKEND_UNAVAILABLE', error: 'Unavailable'};
  await state.refresh();
  assert.equal(state.connection.status, 'offline');
  response = {ok: true, value: []};
  await state.refresh();
  assert.equal(state.connection.status, 'online');
  assert.equal(state.connection.error, '');
});
