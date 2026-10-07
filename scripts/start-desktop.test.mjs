import test from 'node:test';
import assert from 'node:assert/strict';
import { launchDesktop } from './start-desktop.mjs';

test('waits for the container stack before opening native Electron', async () => {
  const calls = [];
  const environment = {PATH: 'test-path', ELECTRON_RUN_AS_NODE: '1'};
  await launchDesktop({
    resolveElectron: () => 'electron.exe', platform: 'win32', environment,
    execute: async (...args) => {calls.push(args);}
  });
  assert.equal(calls.length, 2);
  assert.equal(calls[0][0], 'docker.exe');
  assert.deepEqual(calls[0][1], ['compose', 'up', '--build', '--detach', '--wait', '--wait-timeout', '120', '--remove-orphans']);
  assert.equal(calls[1][0], 'electron.exe');
  assert.deepEqual(calls[1][1], [calls[1][2]]);
  assert.equal(calls[1][3].ELECTRON_RUN_AS_NODE, undefined);
  assert.equal(calls[1][3].PATH, 'test-path');
  assert.equal(environment.ELECTRON_RUN_AS_NODE, '1');
});

test('a failed stack startup prevents launching the desktop', async () => {
  const calls = [];
  await assert.rejects(launchDesktop({
    resolveElectron: () => 'electron.exe',
    execute: async (...args) => {calls.push(args);throw new Error('Docker is unavailable');}
  }), /Docker is unavailable/);
  assert.equal(calls.length, 1);
});

test('missing Electron fails before starting containers', async () => {
  let executed = false;
  await assert.rejects(launchDesktop({
    resolveElectron: () => {throw new Error('Missing dependency');},
    execute: async () => {executed = true;}
  }), /npm --prefix frontend ci/);
  assert.equal(executed, false);
});
