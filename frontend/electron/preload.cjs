const { contextBridge, ipcRenderer } = require('electron');

// Each method maps to one specific operation; Node and raw IPC stay in main.
async function invoke(channel, payload) {
  const result = await ipcRenderer.invoke(channel, payload);
  if (!result.ok) throw new Error(result.error);
  return result.value;
}
contextBridge.exposeInMainWorld('crucible', {
  desktop: true,
  planner: {status: () => invoke('planner:status')},
  scenarios: {stageIndustrial: () => invoke('scenarios:stage-industrial')},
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
    reset: id => invoke('sandboxes:reset', id),
    logs: id => invoke('sandboxes:logs', id),
    discover: id => invoke('sandboxes:discover',id),
    discovery: id => invoke('sandboxes:discovery',id),
    exportDiscovery: id => invoke('sandboxes:export-discovery',id),
    generatePlan: (id,request) => invoke('sandboxes:generate-plan',{id,request}),
    plan: id => invoke('sandboxes:plan',id),
    exportPlan: id => invoke('sandboxes:export-plan',id),
    analyzeApplication: id => invoke('sandboxes:analyze',id),
    applicationAnalysis: id => invoke('sandboxes:analysis',id),
    retrieveCode: (id,nodeIds) => invoke('sandboxes:retrieve-code',{id,nodeIds}),
    buildKnowledge: id => invoke('sandboxes:build-knowledge',id),
    knowledge: id => invoke('sandboxes:knowledge',id),
    exportKnowledge: id => invoke('sandboxes:export-knowledge',id),
    verify: id => invoke('sandboxes:verify', id),
    open: (id, service) => invoke('sandboxes:open', {id, service}),
    runtime: id => invoke('sandboxes:runtime', id)
  },
  files: {
    chooseArchive: () => invoke('files:choose-archive'),
    chooseFolder: () => invoke('files:choose-folder'),
    saveArchive: input => invoke('files:save-archive', input)
  }
});
