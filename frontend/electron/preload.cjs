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
    export: id => invoke('applications:export', id)
  },
  files: {
    chooseArchive: () => invoke('files:choose-archive'),
    chooseFolder: () => invoke('files:choose-folder'),
    saveArchive: input => invoke('files:save-archive', input)
  }
});
