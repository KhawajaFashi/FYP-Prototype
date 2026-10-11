import {_electron as electron} from 'playwright';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, readFile, writeFile, readdir, rm} from 'node:fs/promises';
import {once} from 'node:events';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import JSZip from 'jszip';
import {createBackend} from '../../backend/app.mjs';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const temporary = await mkdtemp(path.join(root, '.desktop-test-data-'));
const data = path.join(temporary, 'user-data'), sandboxRoot = path.join(temporary, 'sandboxes');
await mkdir(data);
const env = {...process.env, CRUCIBLE_DATA_DIR: data, CRUCIBLE_TEST_HIDE: '1'};
delete env.ELECTRON_RUN_AS_NODE;
let desktop, server, store;
const errors = [];
async function startBackend() {
  const backend = await createBackend({sandboxRoot});store = backend.store;
  server = backend.app.listen(0, '127.0.0.1');await once(server, 'listening');
  env.CRUCIBLE_BACKEND_URL = 'http://127.0.0.1:' + server.address().port;
}
async function stopBackend() {
  if (server) {await new Promise(resolve => server.close(resolve));server = null;}
}
async function launch() {
  desktop = await electron.launch({args: [root], env, timeout: 45000});
  const page = await desktop.firstWindow();page.setDefaultTimeout(20000);
  page.on('pageerror', error => errors.push(error.message));
  await page.getByRole('heading', {name: 'Applications', exact: true}).waitFor();
  await page.getByText('Backend connected', {exact: true}).waitFor();
  return page;
}
const docs = path.join(root, 'docs');
try {
  await startBackend();
  const existing = new JSZip();existing.file('compose.yaml', 'services: {}');existing.file('app/index.html', '<h1>Existing backend package</h1>');
  await store.stage({name: 'Existing backend package', environment: 'web', archiveBytes: await existing.generateAsync({type: 'nodebuffer'})});
  let page = await launch();
  assert.equal(page.url(), 'crucible://app/index.html');
  assert.equal(await page.evaluate(() => window.crucible.desktop), true);
  assert.equal(await page.evaluate(() => typeof require), 'undefined');
  assert.equal(await page.evaluate(() => typeof process), 'undefined');
  assert.equal(await page.evaluate(async () => (await fetch('crucible://app/package.json')).status), 404);
  const prefs = await desktop.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences());
  assert.equal(prefs.nodeIntegration, false);assert.equal(prefs.contextIsolation, true);assert.equal(prefs.sandbox, true);
  console.log('Native Electron window, shared resources and isolated preload loaded.');

  await page.getByRole('button', {name: /^Sandboxes/}).click();
  await page.getByRole('button', {name: 'Existing backend package', exact: true}).waitFor();
  await page.getByRole('button', {name: /^Applications/}).click();
  await page.getByRole('button', {name: 'Try a sample package'}).click();
  await page.getByRole('button', {name: 'Review package', exact: true}).click();
  await page.getByRole('button', {name: 'Save application', exact: true}).click();
  await page.getByRole('heading', {name: 'Application saved', exact: true}).waitFor();
  assert.equal((await store.list()).length, 1, 'Saving must not automatically stage or deploy a package');
  await page.getByRole('button', {name: 'View application', exact: true}).click();
  const ids = await readdir(path.join(data, 'applications'));assert.equal(ids.length, 1);
  const original = await readFile(path.join(data, 'applications', ids[0], 'package.zip'));
  assert.ok((await JSZip.loadAsync(original)).file('compose.yaml'));

  // Stub dialog selections while real IPC, filesystem and HTTP operations run.
  const exported = path.join(temporary, 'export.zip');
  await desktop.evaluate(({dialog}, output) => {dialog.showSaveDialog = async () => ({canceled: false, filePath: output});}, exported);
  await page.getByRole('button', {name: 'Export package'}).click();
  await page.getByRole('status').filter({hasText: 'Application package exported.'}).waitFor();
  assert.deepEqual(await readFile(exported), original);
  await page.getByRole('button', {name: 'Close application details'}).click();
  await mkdir(docs, {recursive: true});
  await page.evaluate(() => document.querySelector('#toast').classList.remove('visible'));
  await page.screenshot({path: path.join(docs, 'desktop-preview.png'), fullPage: true, animations: 'disabled'});
  console.log('Local save and byte-identical export passed.');

  await page.getByRole('button', {name: 'Add application', exact: true}).click();
  await page.getByRole('button', {name: 'Try a sample package'}).click();
  await page.getByText('This name is already in your library. Choose a unique name.').waitFor();
  assert.equal(await page.getByRole('button', {name: 'Review package', exact: true}).isDisabled(), true);
  await page.locator('#app-name').fill('Renamed demo');
  await page.getByRole('button', {name: 'Review package', exact: true}).click();
  await page.getByRole('button', {name: 'Save application', exact: true}).click();
  await page.getByRole('alert').filter({hasText: 'These files are already saved as'}).waitFor();
  assert.equal((await readdir(path.join(data, 'applications'))).length, 1);
  await page.getByRole('button', {name: 'Cancel', exact: true}).click();
  console.log('UI name checks and content duplicate prevention passed.');

  await page.getByRole('button', {name: 'Demo HMI environment', exact: true}).click();
  await page.getByRole('button', {name: 'Stage package', exact: true}).click();
  await page.getByRole('dialog').getByText('Not provisioned', {exact: true}).waitFor();
  assert.equal((await store.list()).length, 2);
  const staged = (await store.list()).find(record => record.name === 'Demo HMI environment');
  assert.equal(staged.status, 'staged');
  await page.getByRole('button', {name: 'Close sandbox details'}).click();
  const repeated = await page.evaluate(id => Promise.all([window.crucible.applications.stage(id), window.crucible.applications.stage(id)]), ids[0]);
  assert.equal(new Set(repeated.map(result => result.sandbox.id)).size, 1);assert.equal((await store.list()).length, 2);
  await page.evaluate(() => document.querySelector('#toast').classList.remove('visible'));
  await page.screenshot({path: path.join(docs, 'sandboxes-preview.png'), fullPage: true, animations: 'disabled'});
  await page.getByRole('searchbox', {name: 'Search sandboxes'}).fill('not present');
  await page.getByRole('heading', {name: 'No matching results'}).waitFor();
  await page.getByRole('searchbox', {name: 'Search sandboxes'}).fill('');
  await page.locator('#sandbox-filter').selectOption('invalid');
  await page.getByRole('heading', {name: 'No matching results'}).waitFor();
  await page.locator('#sandbox-filter').selectOption('all');
  console.log('Real backend staging, existing sandbox listing, search and idempotency passed.');

  await desktop.close();desktop = null;await stopBackend();await startBackend();page = await launch();
  await page.getByRole('button', {name: 'Demo HMI environment', exact: true}).click();
  await page.getByRole('button', {name: 'View sandbox', exact: true}).waitFor();
  await page.getByRole('button', {name: 'Close application details'}).click();
  console.log('Full Electron and backend restart persistence passed.');

  await page.getByRole('button', {name: 'Add application', exact: true}).click();
  const input = path.join(temporary, 'input.zip');await writeFile(input, original);
  await desktop.evaluate(({dialog}, filename) => {dialog.showOpenDialog = async () => ({canceled: false, filePaths: [filename]});}, input);
  await page.getByRole('button', {name: 'Browse files'}).click();
  await page.getByText('input.zip', {exact: true}).waitFor();
  await page.getByRole('button', {name: 'Remove selected package'}).click();
  const folder = path.join(temporary, 'folder-project');await mkdir(path.join(folder, 'app'), {recursive: true});
  await writeFile(path.join(folder, 'compose.yaml'), 'services: {}');await writeFile(path.join(folder, 'app/index.html'), '<h1>Folder intake</h1>');
  await desktop.evaluate(({dialog}, filename) => {dialog.showOpenDialog = async () => ({canceled: false, filePaths: [filename]});}, folder);
  await page.getByRole('tab', {name: 'Select folder'}).click();await page.getByRole('button', {name: 'Choose folder'}).click();
  await page.getByText('folder-project', {exact: true}).waitFor();
  await page.locator('#app-name').fill('Folder intake');await page.locator('#environment').selectOption('web');
  await page.getByRole('button', {name: 'Review package', exact: true}).click();await page.getByRole('button', {name: 'Save application', exact: true}).click();
  await page.getByRole('button', {name: 'View application', exact: true}).click();
  await page.getByRole('button', {name: 'Close application details'}).click();
  await page.getByLabel('Filter applications by environment').selectOption('web');
  assert.equal(await page.getByRole('button', {name: 'Demo HMI environment', exact: true}).count(), 0);
  await page.getByRole('button', {name: 'Folder intake', exact: true}).waitFor();
  await page.getByLabel('Filter applications by environment').selectOption('all');
  await page.setViewportSize({width: 800, height: 650});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  await page.evaluate(() => document.querySelector('#toast').classList.remove('visible'));
  await page.screenshot({path: path.join(docs, 'desktop-compact-preview.png'), fullPage: true, animations: 'disabled'});
  await page.setViewportSize({width: 1440, height: 920});
  console.log('Native ZIP/folder intake, environment filters and compact layout passed.');

  await page.getByRole('button', {name: 'Package guide', exact: true}).click();
  const sampleExport = path.join(temporary, 'example.zip');
  await desktop.evaluate(({dialog}, filename) => {dialog.showSaveDialog = async () => ({canceled: false, filePath: filename});}, sampleExport);
  await page.getByRole('button', {name: 'Save example ZIP'}).click();
  await page.getByRole('status').filter({hasText: 'Example package saved.'}).waitFor();
  assert.ok((await JSZip.loadAsync(await readFile(sampleExport))).file('scenario.yaml'));
  await page.getByRole('button', {name: 'Close guide', exact: true}).last().click();

  await page.getByRole('button', {name: 'Demo HMI environment', exact: true}).click();
  await page.getByRole('button', {name: 'Remove', exact: true}).click();await page.getByRole('button', {name: 'Yes, remove'}).click();
  assert.equal((await store.list()).length, 2, 'Removing a local package must not remove its staged sandbox');
  await page.getByRole('button', {name: /^Sandboxes/}).click();
  await page.getByRole('button', {name: 'Demo HMI environment', exact: true}).click();
  await page.getByRole('button', {name: 'Remove sandbox', exact: true}).click();await page.getByRole('button', {name: 'Yes, remove'}).click();
  await page.getByRole('status').filter({hasText: 'Staged sandbox removed.'}).waitFor();
  await page.getByRole('button', {name: 'Existing backend package', exact: true}).waitFor();
  assert.equal((await store.list()).length, 1);
  await page.getByText('Backend connected', {exact: true}).waitFor();
  assert.equal(await page.getByRole('alert').count(), 0);
  // A server-side failure is a failed operation, not a lost connection.
  const findAll = store.model.findAll.bind(store.model);
  store.model.findAll = async () => {throw new Error('Simulated storage failure');};
  const failedRefresh = await page.evaluate(() => window.crucible.sandboxes.refresh());
  assert.equal(failedRefresh.status, 500);
  assert.equal(failedRefresh.code, 'REQUEST_FAILED');
  await page.getByRole('button', {name: 'Refresh', exact: true}).click();
  await page.getByRole('alert').filter({hasText: 'The backend could not complete this operation.'}).waitFor();
  await page.getByText('Backend connected', {exact: true}).waitFor();
  store.model.findAll = findAll;
  await page.getByRole('button', {name: 'Refresh', exact: true}).click();
  await page.getByRole('button', {name: 'Existing backend package', exact: true}).waitFor();
  await page.waitForFunction(() => !document.querySelector('[role="alert"]'));
  await stopBackend();await page.getByRole('button', {name: 'Refresh', exact: true}).click();
  await page.getByText('Backend offline', {exact: true}).waitFor();
  await page.getByRole('alert').filter({hasText: 'Showing the last known records.'}).waitFor();
  await page.getByRole('button', {name: 'Existing backend package', exact: true}).waitFor();
  await page.getByRole('button', {name: /^Applications/}).click();
  await page.getByRole('button', {name: 'Folder intake', exact: true}).click();await page.getByRole('button', {name: 'Stage package', exact: true}).click();
  await page.getByText('The backend is unavailable. Start the backend service and try again.', {exact: true}).waitFor();
  assert.equal(await page.getByRole('button', {name: 'Stage package', exact: true}).isEnabled(), true);
  await assert.rejects(page.evaluate(() => window.crucible.sandboxes.remove('../outside')), /identifier/);
  await assert.rejects(page.evaluate(() => window.crucible.applications.save({name: 'Invalid', environment: 'web', archiveBytes: new Uint8Array([1, 2, 3]).buffer})), /ZIP archive/);
  assert.deepEqual(errors, []);
  console.log('PASS: Electron, native intake, disk persistence, duplicate prevention, real staging API, sandbox listing, restart persistence, filters, export, scoped removal, offline recovery, compact layout and no renderer exceptions.');
} finally {
  if (desktop) await desktop.close();await stopBackend();
  if (path.dirname(temporary) === root && path.basename(temporary).startsWith('.desktop-test-data-')) await rm(temporary, {recursive: true, force: true});
}
