import { app, BrowserWindow, Menu, dialog, ipcMain, protocol, net } from 'electron';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { copyFile, writeFile, readFile } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { ApplicationStore, archiveBuffer } from './services/application-store.mjs';
import { readSelectedArchive, readSelectedFolder } from './services/file-intake.mjs';
import { BackendClient } from './services/backend-client.mjs';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const startURL = 'crucible://app/index.html';
const resources = new Map(['index.html', 'styles.css', 'favicon.svg', 'vendor/jszip.min.js', 'src/app.js', 'src/sandbox-workspace.js', 'src/storage.js', 'src/package.js', 'src/sandbox-state.js', 'src/discovery.js', 'src/knowledge.js', 'src/analysis-graph.js', 'src/planning.js'].map(resource => [resource, path.join(root, resource)]));
resources.set('shared/package.js', path.join(root, '..', 'shared', 'package.js'));
let window;
let store;
const backend = new BackendClient();
const staging = new Map();

app.setName('CRUCIBLE');
const dataDirectory = path.resolve(process.env.CRUCIBLE_DATA_DIR || path.join(app.getPath('appData'), 'CRUCIBLE'));
mkdirSync(dataDirectory, {recursive: true});
app.setPath('userData', dataDirectory);
protocol.registerSchemesAsPrivileged([{scheme: 'crucible', privileges: {standard: true, secure: true, supportFetchAPI: true}}]);

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (window) { if (window.isMinimized()) window.restore(); window.show(); window.focus(); } });
  app.whenReady().then(async () => {
    store = new ApplicationStore(path.join(app.getPath('userData'), 'applications'));
    await store.init();
    protocol.handle('crucible', request => {
      const url = new URL(request.url);
      const resource = url.pathname.replace(/^\//, '');
      if (url.hostname !== 'app' || !resources.has(resource)) return new Response('Not found', {status: 404});
      return net.fetch(pathToFileURL(resources.get(resource)).toString());
    });
    registerHandlers();
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      {label: 'File', submenu: [{role: 'quit'}]},
      {label: 'Edit', submenu: [{role: 'undo'}, {role: 'redo'}, {type: 'separator'}, {role: 'cut'}, {role: 'copy'}, {role: 'paste'}, {role: 'selectAll'}]},
      {label: 'View', submenu: [{role: 'reload'}, {role: 'toggleDevTools'}, {type: 'separator'}, {role: 'resetZoom'}, {role: 'zoomIn'}, {role: 'zoomOut'}, {role: 'togglefullscreen'}]},
      {label: 'Window', submenu: [{role: 'minimize'}, {role: 'close'}]}
    ]));
    createWindow();
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  }).catch(error => { console.error(error); dialog.showErrorBox('CRUCIBLE could not start', error.message); app.quit(); });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}

function createWindow() {
  window = new BrowserWindow({
    title: 'CRUCIBLE — Security workspace', icon: path.join(root, 'electron/icon.png'), width: 1440, height: 1000, minWidth: 800, minHeight: 650,
    backgroundColor: '#f7f8fa', autoHideMenuBar: true, show: false,
    webPreferences: {preload: path.join(root, 'electron/preload.cjs'), nodeIntegration: false, contextIsolation: true, sandbox: true}
  });
  window.webContents.setWindowOpenHandler(() => ({action: 'deny'}));
  window.webContents.on('will-navigate', (event, url) => { if (url.split('#')[0] !== startURL) event.preventDefault(); });
  window.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  window.once('ready-to-show', () => { if (process.env.CRUCIBLE_TEST_HIDE !== '1') window.show(); });
  window.on('closed', () => { window = null; });
  window.loadURL(startURL);
}

function handle(channel, operation) {
  ipcMain.handle(channel, async (event, payload) => {
    try {
      if (!window || event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame || event.senderFrame.url.split('#')[0] !== startURL) throw new Error('This operation is only available to the CRUCIBLE workspace.');
      return {ok: true, value: await operation(payload)};
    } catch (error) { return {ok: false, error: error.message, code: error.code || 'REQUEST_FAILED', status: error.status || null}; }
  });
}

async function chooseExport(filename) {
  const result = await dialog.showSaveDialog(window, {title: 'Export application package', defaultPath: path.join(app.getPath('downloads'), path.basename(filename)), filters: [{name: 'ZIP archive', extensions: ['zip']}]});
  if (result.canceled || !result.filePath) return null;
  if (!result.filePath.toLowerCase().endsWith('.zip')) throw new Error('Save the package with a .zip extension.');
  return result.filePath;
}

function registerHandlers() {
  handle('applications:list', () => store.list());
  handle('applications:save', input => store.save(input));
  handle('applications:remove', id => store.remove(id));
  handle('applications:export', async id => {
    const archive = await store.archivePath(id);
    const record = (await store.list()).find(record => record.id === id);
    const destination = await chooseExport(record.filename);
    if (!destination) return {cancelled: true};
    if (path.resolve(destination).startsWith(path.resolve(app.getPath('userData')) + path.sep)) throw new Error('Export outside the internal application library.');
    await copyFile(archive, destination);
    return {cancelled: false};
  });
  handle('applications:stage', id => {
    if (staging.has(id)) return staging.get(id);
    const operation = (async () => {
      const archive = await store.archivePath(id);
      const record = (await store.list()).find(record => record.id === id);
      if (!record) throw new Error('This application was not found.');
      return backend.stage(record, await readFile(archive));
    })();
    staging.set(id, operation);
    return operation.finally(() => staging.delete(id));
  });
  handle('sandboxes:list', () => backend.list());
  handle('scenarios:stage-industrial', () => backend.stageIndustrial());
  handle('sandboxes:open', async payload => {
    store.location(payload?.id);
    const live = await backend.runtime(payload.id);
    const container = live.containers.find(item => item.service === payload.service && item.service.startsWith('ingress-'));
    const binding = container && Object.values(container.publishers || {}).flat().find(item => item?.HostIp === '127.0.0.1');
    const port = Number(binding?.HostPort);
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('This service has no available local endpoint.');
    const origin = `http://127.0.0.1:${port}`;
    const target = new BrowserWindow({title: 'CRUCIBLE — Scenario application', parent: window, show: process.env.CRUCIBLE_TEST_HIDE !== '1', width: 1200, height: 850, webPreferences: {nodeIntegration:false,contextIsolation:true,sandbox:true,partition:`target-${payload.id}-${payload.service}`}});
    target.webContents.setWindowOpenHandler(() => ({action:'deny'}));
    target.webContents.session.setPermissionRequestHandler((_c,_p,callback) => callback(false));
    target.webContents.session.webRequest.onBeforeRequest({urls:['<all_urls>']}, (details,callback) => {
      try {const url=new URL(details.url);callback({cancel: !['data:','blob:'].includes(url.protocol) && url.origin.replace(/^ws/, 'http') !== origin});}
      catch {callback({cancel:true});}
    });
    await target.loadURL(origin);
    return {opened:true};
  });
  handle('sandboxes:reset', id => {store.location(id);return backend.reset(id);});
  handle('sandboxes:logs', id => {store.location(id);return backend.logs(id);});
  handle('sandboxes:discover',id=>{store.location(id);return backend.discover(id);});
  handle('sandboxes:discovery',id=>{store.location(id);return backend.discovery(id);});
  handle('sandboxes:export-discovery',async id=>{
    store.location(id);const snapshot=await backend.discovery(id);
    const choice=await dialog.showSaveDialog(window,{title:'Export discovery evidence',defaultPath:path.join(app.getPath('downloads'),'crucible-discovery-'+id.slice(0,8)+'.json'),filters:[{name:'Discovery JSON',extensions:['json']}]});
    if(choice.canceled||!choice.filePath)return {cancelled:true};
    const destination=path.resolve(choice.filePath),internal=path.resolve(app.getPath('userData'));
    if(destination===internal||destination.startsWith(internal+path.sep))throw new Error('Export outside the internal application library.');
    if(!destination.toLowerCase().endsWith('.json'))throw new Error('Save discovery evidence with a .json extension.');
    await writeFile(destination,JSON.stringify(snapshot,null,2));return {cancelled:false};
  });
  handle('planner:status',()=>backend.plannerStatus());
  handle('sandboxes:generate-plan',payload=>{store.location(payload?.id);return backend.generatePlan(payload.id,payload.request);});
  handle('sandboxes:plan',id=>{store.location(id);return backend.plan(id);});
  handle('sandboxes:export-plan',async id=>{
    store.location(id);const report=await backend.plan(id);
    const choice=await dialog.showSaveDialog(window,{title:'Export AI plan',defaultPath:path.join(app.getPath('downloads'),'crucible-plan-'+id.slice(0,8)+'.json'),filters:[{name:'AI plan JSON',extensions:['json']}]});
    if(choice.canceled||!choice.filePath)return {cancelled:true};
    const destination=path.resolve(choice.filePath),internal=path.resolve(app.getPath('userData'));
    if(destination===internal||destination.startsWith(internal+path.sep))throw new Error('Export outside the internal application library.');
    if(!destination.toLowerCase().endsWith('.json'))throw new Error('Save plans with a .json extension.');
    await writeFile(destination,JSON.stringify(report,null,2));return {cancelled:false};
  });
  handle('sandboxes:analyze',id=>{store.location(id);return backend.analyzeApplication(id);});
  handle('sandboxes:analysis',id=>{store.location(id);return backend.applicationAnalysis(id);});
  handle('sandboxes:retrieve-code',payload=>{store.location(payload?.id);return backend.retrieveCode(payload.id,payload.nodeIds);});
  handle('sandboxes:build-knowledge',id=>{store.location(id);return backend.buildKnowledge(id);});
  handle('sandboxes:knowledge',id=>{store.location(id);return backend.knowledge(id);});
  handle('sandboxes:export-knowledge',async id=>{
    store.location(id);const report=await backend.knowledge(id);
    const choice=await dialog.showSaveDialog(window,{title:'Export security context',defaultPath:path.join(app.getPath('downloads'),'crucible-context-'+id.slice(0,8)+'.json'),filters:[{name:'Security context JSON',extensions:['json']}]});
    if(choice.canceled||!choice.filePath)return {cancelled:true};
    const destination=path.resolve(choice.filePath),internal=path.resolve(app.getPath('userData'));
    if(destination===internal||destination.startsWith(internal+path.sep))throw new Error('Export outside the internal application library.');
    if(!destination.toLowerCase().endsWith('.json'))throw new Error('Save context with a .json extension.');
    await writeFile(destination,JSON.stringify(report,null,2));return {cancelled:false};
  });
  handle('sandboxes:verify', id => {store.location(id);return backend.verify(id);});
  handle('sandboxes:remove', id => {
    store.location(id); // Validate the UUID before issuing a backend request.
    return backend.remove(id);
  });
  handle('sandboxes:start', payload => {
    const { id, options } = payload || {};
    store.location(id);
    return backend.start(id, options);
  });
  handle('sandboxes:stop', id => {
    store.location(id);
    return backend.stop(id);
  });
  handle('sandboxes:runtime', id => {
    store.location(id);
    return backend.runtime(id);
  });
  handle('files:choose-archive', async () => {
    const result = await dialog.showOpenDialog(window, {title: 'Choose application archive', properties: ['openFile'], filters: [{name: 'ZIP archive', extensions: ['zip']}]});
    return result.canceled ? {cancelled: true} : {cancelled: false, ...await readSelectedArchive(result.filePaths[0])};
  });
  handle('files:choose-folder', async () => {
    const result = await dialog.showOpenDialog(window, {title: 'Choose application folder', properties: ['openDirectory']});
    return result.canceled ? {cancelled: true} : {cancelled: false, ...await readSelectedFolder(result.filePaths[0])};
  });
  handle('files:save-archive', async input => {
    const buffer = archiveBuffer(input?.archiveBytes);
    const destination = await chooseExport('crucible-example.zip');
    if (!destination) return {cancelled: true};
    if (path.resolve(destination).startsWith(path.resolve(app.getPath('userData')) + path.sep)) throw new Error('Export outside the internal application library.');
    await writeFile(destination, buffer);
    return {cancelled: false};
  });
}

