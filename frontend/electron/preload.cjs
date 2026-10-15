const { contextBridge, ipcRenderer } = require('electron');

// Each method maps to one specific operation; Node and raw IPC stay in main.
async function invoke(channel, payload) {
  const result = await ipcRenderer.invoke(channel, payload);
  if (!result.ok) throw new Error(result.error);
  return result.value;
}
contextBridge.exposeInMainWorld('crucible', {
  desktop: true,
  applications: {
    list: () => invoke('applications:list'),
    save: input => invoke('applications:save', input),
    remove: id => invoke('applications:remove', id),
    export: id => invoke('applications:export', id),
    stage: id => invoke('applications:stage', id),
    deploy: id => invoke('applications:stage', id)
  },
  sandboxes: {
    list: () => invoke('sandboxes:list'),
    // Return plain error details for the connection indicator. Electron drops
    // custom properties on thrown Error objects when crossing contextBridge.
    refresh: () => ipcRenderer.invoke('sandboxes:list'),
    remove: id => invoke('sandboxes:remove', id),
    start: (id, options) => invoke('sandboxes:start', { id, options }),
    stop: id => invoke('sandboxes:stop', id),
    runtime: id => invoke('sandboxes:runtime', id)
  },
  files: {
    chooseArchive: () => invoke('files:choose-archive'),
    chooseFolder: () => invoke('files:choose-folder'),
    saveArchive: input => invoke('files:save-archive', input)
  }
});
