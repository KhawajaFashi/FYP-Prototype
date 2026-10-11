import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import {mkdtemp, mkdir, writeFile, rm} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';

const require = createRequire(import.meta.url);

test('sandbox writes and deletion do not restart Nodemon; backend source edits do', {timeout: 20000}, async t => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'crucible-watch-test-'));
  for (const folder of ['backend', 'shared', 'sandboxes/demo']) await mkdir(path.join(directory, folder), {recursive: true});
  await writeFile(path.join(directory, 'index.js'), 'console.log("WATCH_TEST_READY");setInterval(() => {}, 1000);');
  await writeFile(path.join(directory, 'backend/app.mjs'), '// original source');
  const config = fileURLToPath(new URL('../../nodemon.json', import.meta.url));
  const child = spawn(process.execPath, [require.resolve('nodemon/bin/nodemon.js'), '-L', '--config', config, 'index.js'], {cwd: directory, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe']});
  let output = '', failure;
  child.stdout.on('data', chunk => {output += chunk;});
  child.stderr.on('data', chunk => {output += chunk;});
  child.on('error', error => {failure = error;});
  t.after(async () => {
    // Stop only the process tree started by this test, including its Node child.
    if (process.platform === 'win32') {
      await new Promise(resolve => {
        const stop = spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], {windowsHide: true, stdio: 'ignore'});
        stop.on('error', resolve);stop.on('exit', resolve);
      });
    } else {
      await new Promise(resolve => {child.once('exit', resolve);if (!child.kill('SIGINT')) resolve();});
    }
    await rm(directory, {recursive: true, force: true});
  });
  const starts = () => (output.match(/WATCH_TEST_READY/g) || []).length;
  async function waitForStart(count) {
    for (let i = 0; i < 100; i++) {
      if (failure) throw failure;
      if (starts() >= count) return;
      await delay(50);
    }
    assert.fail('Nodemon did not start as expected: ' + output);
  }
  await waitForStart(1);
  await delay(1000); // Allow polling watchers to initialize.
  await writeFile(path.join(directory, 'sandboxes/demo/sandbox-metadata.json'), '{}');
  await writeFile(path.join(directory, 'sandboxes/demo/uploaded-app.js'), '// uploaded application');
  await delay(1500);
  assert.equal(starts(), 1, output);
  await rm(path.join(directory, 'sandboxes/demo'), {recursive: true});
  await delay(1500);
  assert.equal(starts(), 1, output);
  await writeFile(path.join(directory, 'backend/app.mjs'), '// changed backend source');
  await waitForStart(2);
});
