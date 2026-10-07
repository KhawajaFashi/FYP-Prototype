import { _electron as electron } from 'playwright';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const temporary = await mkdtemp(path.join(root, '.desktop-test-data-'));
const data = path.join(temporary, 'user-data');
await mkdir(data);
const env = {...process.env, CRUCIBLE_DATA_DIR: data, CRUCIBLE_TEST_HIDE: '1'};
delete env.ELECTRON_RUN_AS_NODE;
let desktop;
const errors = [];
async function launch() {
  desktop = await electron.launch({args: [root], env, timeout: 45000});
  const page = await desktop.firstWindow();
  page.setDefaultTimeout(20000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') console.error('Renderer:', message.text()); });
  await page.getByRole('heading', {name: 'Great testing starts here.'}).waitFor();
  return page;
}

try {
  let page = await launch();
  console.log('Desktop window and preload loaded.');
  assert.equal(page.url(), 'crucible://app/index.html');
  assert.equal(await page.evaluate(() => window.crucible.desktop), true);
  assert.equal(await page.evaluate(() => typeof require), 'undefined');
  assert.equal(await page.evaluate(() => typeof process), 'undefined');
  assert.equal(await page.evaluate(async () => (await fetch('crucible://app/package.json')).status), 404);
  const preferences = await desktop.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences());
  assert.equal(preferences.nodeIntegration, false);assert.equal(preferences.contextIsolation, true);assert.equal(preferences.sandbox, true);
  await page.getByText('Desktop workspace', {exact: true}).waitFor();
  await page.getByRole('button', {name: 'Try a sample package'}).click();
  await page.getByRole('button', {name: 'Review package', exact: true}).click();
  await page.getByRole('button', {name: 'Save application', exact: true}).click();
  await page.getByRole('heading', {name: 'Your application is in.'}).waitFor();
  await page.getByRole('button', {name: 'View application', exact: true}).click();
  const ids = await readdir(path.join(data, 'applications'));
  assert.equal(ids.length, 1);
  const original = await readFile(path.join(data, 'applications', ids[0], 'package.zip'));
  const savedZip = await JSZip.loadAsync(original);
  assert.ok(savedZip.file('compose.yaml'));assert.ok(savedZip.file('components/hmi/Dockerfile'));

  // Native dialog results are stubbed; IPC handlers and filesystem operations are real.
  const exported = path.join(temporary, 'export.zip');
  await desktop.evaluate(({dialog}, output) => {dialog.showSaveDialog = async () => ({canceled: false, filePath: output});}, exported);
  await page.getByRole('button', {name: 'Export package'}).click();
  await page.getByRole('status').filter({hasText: 'Application package exported.'}).waitFor();
  assert.deepEqual(await readFile(exported), original);
  await page.getByRole('button', {name: 'Close application details'}).click();
  const docs = path.join(root, 'docs');await mkdir(docs, {recursive: true});
  await page.evaluate(() => {window.scrollTo(0, 0);document.querySelector('#toast').classList.remove('visible');});
  await page.screenshot({path: path.join(docs, 'desktop-preview.png'), fullPage: true});
  console.log('Disk save and byte-identical export passed. Restarting.');
  await desktop.close();
  page = await launch();
  await page.getByRole('button', {name: 'Demo HMI environment', exact: true}).waitFor();
  console.log('Full restart persistence passed.');

  await page.getByRole('button', {name: 'Demo HMI environment', exact: true}).click();
  await page.getByRole('button', {name: 'Remove', exact: true}).click();
  await page.getByRole('button', {name: 'Yes, remove'}).click();
  await page.getByRole('heading', {name: 'A clean slate. A good place to start.'}).waitFor();
  assert.deepEqual(await readdir(path.join(data, 'applications')), []);
  console.log('Record removal passed. Checking native archive intake.');

  const input = path.join(temporary, 'input.zip');await writeFile(input, original);
  await desktop.evaluate(({dialog}, input) => {dialog.showOpenDialog = async () => ({canceled: false, filePaths: [input]});}, input);
  await page.getByRole('button', {name: 'Browse files'}).click();
  await page.getByText('input.zip', {exact: true}).waitFor().catch(async error => {console.error(await page.locator('main').innerText());throw error;});
  console.log('Native archive intake passed.');
  await page.getByRole('button', {name: 'Remove selected package'}).click();
  const folder = path.join(temporary, 'folder-project');await mkdir(path.join(folder, 'app'), {recursive: true});
  await writeFile(path.join(folder, 'compose.yaml'), 'services:\n  web:\n    image: nginx:alpine\n');await writeFile(path.join(folder, 'app/index.html'), '<h1>Folder intake test</h1>');
  await desktop.evaluate(({dialog}, input) => {dialog.showOpenDialog = async () => ({canceled: false, filePaths: [input]});}, folder);
  await page.getByRole('tab', {name: 'Select folder'}).click();
  await page.getByRole('button', {name: 'Choose folder'}).click();
  await page.getByText('folder-project', {exact: true}).waitFor();
  console.log('Native folder selection passed.');
  await page.locator('#environment').selectOption('web');
  await page.getByRole('button', {name: 'Review package', exact: true}).click();
  await page.getByRole('button', {name: 'Save application', exact: true}).click();
  await page.getByRole('button', {name: 'View application', exact: true}).click();
  const folderID = (await readdir(path.join(data, 'applications')))[0];
  const folderZip = await JSZip.loadAsync(await readFile(path.join(data, 'applications', folderID, 'package.zip')));
  assert.equal(await folderZip.file('app/index.html').async('string'), '<h1>Folder intake test</h1>');
  await page.getByRole('button', {name: 'Close application details'}).click();
  await page.getByRole('button', {name: 'Package guide', exact: true}).click();
  const sampleExport = path.join(temporary, 'example.zip');
  await desktop.evaluate(({dialog}, output) => {dialog.showSaveDialog = async () => ({canceled: false, filePath: output});}, sampleExport);
  await page.getByRole('button', {name: 'Save example ZIP'}).click();
  await page.getByRole('status').filter({hasText: 'Example package saved.'}).waitFor();
  assert.ok((await JSZip.loadAsync(await readFile(sampleExport))).file('scenario.yaml'));
  await page.getByRole('button', {name: 'Close guide', exact: true}).last().click();
  await assert.rejects(page.evaluate(() => window.crucible.applications.remove('../outside')), /Invalid application identifier/);
  await assert.rejects(page.evaluate(() => window.crucible.applications.save({name: 'Invalid', environment: 'web', archiveBytes: new Uint8Array([1, 2, 3]).buffer})), /ZIP archive/);
  assert.deepEqual(errors, []);
  console.log('PASS: Electron window, isolated IPC bridge, native archive/folder intake, disk storage, full restart persistence, byte-identical export, sample export, removal, protocol allowlist, main-side validation, and no renderer errors.');
} finally {
  if (desktop) await desktop.close();
  if (path.dirname(temporary) === root && path.basename(temporary).startsWith('.desktop-test-data-')) await rm(temporary, {recursive: true, force: true});
}
