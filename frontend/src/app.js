import { MAX_BYTES, MAX_FILES, normalizeEntries, inspectPackage, readableSize } from './package.js';
import { listApplications, saveApplication, removeApplication } from './storage.js';
import { SandboxState } from './sandbox-state.js';

const icons = {
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  box: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="M3 8v9l9 5 9-5V8M12 13v9M7.5 5.5l9 5"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  upload: '<path d="M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5"/>',
  folder: '<path d="M3 7V5h6l2 3h10v11H3V7Z"/>',
  file: '<path d="M14 3H5v18h14V8l-5-5Z"/><path d="M14 3v5h5M8 13h8M8 17h5"/>',
  shield: '<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z"/><path d="m8 12 3 3 5-6"/>',
  book: '<path d="M12 5v16M12 5C9 3 6 3 3 4v15c3-1 6-1 9 2 3-3 6-3 9-2V4c-3-1-6-1-9 1Z"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  download: '<path d="M12 3v13m-5-5 5 5 5-5M4 17v4h16v-4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  trash: '<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>',
  network: '<rect x="9" y="3" width="6" height="5" rx="1"/><rect x="2" y="16" width="6" height="5" rx="1"/><rect x="16" y="16" width="6" height="5" rx="1"/><path d="M12 8v4H5v4M12 12h7v4"/>',
  code: '<path d="m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16"/>'
};
const icon = (name, cls = '') => `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.file}</svg>`;
const escape = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const app = document.querySelector('#app');
let records = [], sandboxes = [], storageError = '', modalReturnFocus;
let view = 'applications', query = '', environmentFilter = 'all', sandboxFilter = 'all';
let connection = {status: 'checking', error: '', updatedAt: null};
let refreshing = false, toastTimer;
const staging = new Set();
let activeSandboxDialog = null;
let activeSandboxId = null;
const provisioningWatchers = new Set();
let state = initialState();

const backendState = new SandboxState(() => window.crucible.sandboxes.refresh(), snapshot => {
  sandboxes = snapshot.records;
  connection = snapshot.connection;
  refreshing = snapshot.refreshing;

  // Auto-resume watcher for any sandbox that is provisioning
  for (const s of sandboxes) {
    if (s.runtimeStatus === 'provisioning') {
      startProvisioningWatcher(s.id);
    }
  }

  // If a sandbox modal is currently open, re-render it with fresh data
  if (activeSandboxDialog && activeSandboxId && activeSandboxDialog.isConnected) {
    const active = sandboxes.find(s => s.id === activeSandboxId);
    if (active) renderSandboxModal(activeSandboxDialog, active);
  }

  if (!state.busy && view !== 'add') shell();
  else updateConnection();
});
const connectionLabel = () => ({online: 'Backend connected', checking: 'Checking backend', offline: 'Backend offline', unknown: 'Connection not confirmed'}[connection.status]);
function initialState() { return {method: 'archive', step: 1, name: '', environment: 'ics', package: null, error: '', busy: false, acknowledged: false}; }
const environmentName = value => value === 'ics' ? 'Industrial IT/OT' : value === 'web' ? 'Web / cloud' : 'Unknown';
const date = value => value && Number.isFinite(Number(value)) ? new Intl.DateTimeFormat('en', {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'}).format(Number(value)) : '—';
const nameConflict = () => records.find(record => record.name.trim().normalize('NFC').toLowerCase() === state.name.trim().normalize('NFC').toLowerCase());
const linkedSandbox = record => sandboxes.find(sandbox => sandbox.applicationId === record.id || (record.fingerprint && sandbox.fingerprint === record.fingerprint && sandbox.environment === record.environment));

function shell() {
  const focused = app.contains(document.activeElement) ? document.activeElement.id : null;
  const cursor = focused ? document.activeElement.selectionStart : null;
  const title = view === 'sandboxes' ? 'Sandboxes' : view === 'add' ? 'Add application' : 'Applications';
  app.innerHTML = `
    <aside class="sidebar">
      <a class="brand" href="#" data-view="applications" aria-label="CRUCIBLE home"><span class="brand-mark">${icon('box')}</span><span>CRUCIBLE</span></a>
      <nav aria-label="Main navigation">
        <button class="nav-link ${view !== 'sandboxes' ? 'active' : ''}" data-view="applications" ${view !== 'sandboxes' ? 'aria-current="page"' : ''}>${icon('grid')}<span>Applications</span><span class="nav-count">${records.length}</span></button>
        <button class="nav-link ${view === 'sandboxes' ? 'active' : ''}" data-view="sandboxes" ${view === 'sandboxes' ? 'aria-current="page"' : ''}>${icon('network')}<span>Sandboxes</span><span class="nav-count">${sandboxes.length}</span></button>
      </nav>
      <div class="sidebar-bottom"><button class="nav-link" data-action="guide">${icon('book')}Package guide</button><div class="workspace-note">Local research workspace<span>CRUCIBLE · Prototype</span></div></div>
    </aside>
    <div class="workspace">
      <header class="topbar"><span class="breadcrumb">Workspace <span>/</span> ${title}</span><button class="connection-status ${connection.status}" data-action="refresh" aria-label="Refresh backend status"><span class="status-dot"></span>${connectionLabel()}</button></header>
      <main>
        <div class="page-heading"><div><h1>${title}</h1><p>${view === 'sandboxes' ? 'Backend packages and their provisioning state.' : view === 'add' ? 'Select your package, review its files, then save it locally.' : 'Your application packages, ready for the next step.'}</p></div><div class="heading-actions">${view === 'add' ? '<button class="secondary-button" data-view="applications" ' + (state.busy ? 'disabled' : '') + '>Cancel</button>' : view === 'sandboxes' ? '<button class="secondary-button" data-action="refresh" ' + (refreshing ? 'disabled' : '') + '>' + icon('clock') + (refreshing ? 'Refreshing…' : 'Refresh') + '</button>' : '<button class="primary-button" data-action="new">' + icon('plus') + 'Add application</button>'}</div></div>
        ${view === 'add' ? intake() : collection()}
      </main>
    </div>`;
  bind();
  const field = focused && document.getElementById(focused);
  if (field) {field.focus({preventScroll: true});if (typeof cursor === 'number' && field.setSelectionRange) field.setSelectionRange(cursor, cursor);}
}

function intake() {
  return `<section class="intake-card" aria-labelledby="intake-title"><div class="card-heading"><h2 id="intake-title">${state.step === 1 ? 'Application package' : 'Review package'}</h2><span class="step-label">${state.step === 1 ? '1 · Files' : '2 · Review'}</span></div>${state.step === 1 ? intakeForm() : reviewForm()}</section>`;
}

function intakeForm() {
  const duplicate = nameConflict();
  return `<div class="form-body"><div class="method-tabs" role="tablist" aria-label="Choose upload method"><button role="tab" aria-selected="${state.method === 'archive'}" data-method="archive" aria-controls="upload-panel">${icon('file')}ZIP archive</button><button role="tab" aria-selected="${state.method === 'folder'}" data-method="folder" aria-controls="upload-panel">${icon('folder')}Select folder</button></div>
    <div id="upload-panel" role="tabpanel" aria-label="${state.method === 'archive' ? 'Upload archive' : 'Select folder'}">${state.package ? `<div class="selected-package"><span class="package-icon">${icon('box')}</span><div><strong>${escape(state.package.filename)}</strong><span>${state.package.entries.length} files · ${readableSize(state.package.size)}</span></div><button class="icon-button" data-action="clear" aria-label="Remove selected package">${icon('close')}</button></div>` : `<div class="dropzone ${state.busy ? 'is-busy' : ''}" id="dropzone"><span class="upload-symbol">${icon(state.method === 'archive' ? 'upload' : 'folder')}</span><h3>${state.busy ? 'Reading package…' : state.method === 'archive' ? 'Drop a ZIP archive here' : 'Select your project folder'}</h3><p>Include your Compose manifest and application files.</p><button class="primary-button" data-action="browse" ${state.busy ? 'disabled' : ''}>${state.method === 'archive' ? 'Browse files' : 'Choose folder'}</button><small>Up to 100 MB · 3,000 files</small></div>`}</div>
    <div class="form-grid"><div class="field"><label for="app-name">Application name</label><input id="app-name" maxlength="80" autocomplete="off" value="${escape(state.name)}" placeholder="e.g. Pipeline monitoring" aria-describedby="name-error" aria-invalid="${Boolean(duplicate)}"><small class="field-error" id="name-error">${duplicate ? 'This name is already in your library. Choose a unique name.' : ''}</small></div><div class="field"><label for="environment">Environment</label><select id="environment"><option value="ics" ${state.environment === 'ics' ? 'selected' : ''}>Industrial IT/OT</option><option value="web" ${state.environment === 'web' ? 'selected' : ''}>Web / cloud</option></select></div></div>
    ${state.error ? `<div class="error-message" role="alert">${escape(state.error)}</div>` : ''}<div class="intake-help"><span>Saved locally. Services are not started.</span><button class="text-button" data-action="guide">Package requirements</button></div>
    </div><div class="card-actions"><button class="text-button" data-action="sample" ${state.busy ? 'disabled' : ''}>Try a sample package</button><button class="primary-button" data-action="review" ${!state.package || state.busy || duplicate ? 'disabled' : ''}>Review package</button></div>`;
}

function reviewForm() {
  const report = inspectPackage(state.package.entries, state.environment);
  return `<div class="form-body"><div class="review-heading"><span class="package-icon">${icon('box')}</span><div><h3>${escape(state.name)}</h3><p>${environmentName(state.environment)} · ${state.package.entries.length} files · ${readableSize(state.package.size)}</p></div></div><div class="check-list">${report.checks.filter(check => check.required || check.ok).map(check => `<div class="check-row"><span class="check-symbol ${check.ok ? 'passed' : 'failed'}">${icon(check.ok ? 'check' : 'close')}</span><div><strong>${escape(check.label)}</strong><small>${escape(check.detail)}</small></div></div>`).join('')}</div>
    ${report.secretPaths.length ? `<div class="warning-message"><strong>Review sensitive files</strong><p>${report.secretPaths.slice(0, 3).map(escape).join(', ')}. Use test credentials.</p><label class="checkbox-label"><input type="checkbox" id="acknowledge" ${state.acknowledged ? 'checked' : ''}>I reviewed these files and want to save them.</label></div>` : ''}
    ${fileDetails(state.package.entries.map(entry => entry.path))}<p class="review-note">File checks do not validate deployment compatibility.</p>${state.error ? `<div class="error-message" role="alert">${escape(state.error)}</div>` : ''}</div><div class="card-actions"><button class="secondary-button" data-action="back" ${state.busy ? 'disabled' : ''}>Back to files</button><button class="primary-button" data-action="save" ${state.busy || !report.valid || nameConflict() || (report.secretPaths.length && !state.acknowledged) ? 'disabled' : ''}>${state.busy ? 'Saving…' : 'Save application'}</button></div>`;
}

function collection() {
  return `${view === 'sandboxes' ? '<div class="context-note">Select an application sandbox below to launch its services and run security attack scenarios.</div>' : ''}${storageError && view === 'applications' ? '<div class="error-message" role="alert">' + escape(storageError) + '</div>' : ''}${view === 'sandboxes' && connection.error ? '<div class="error-message" role="alert">' + escape(connection.error) + (sandboxes.length ? ' Showing the last known records.' : '') + '</div>' : ''}
    <div class="collection-toolbar"><div class="search-field">${icon('search')}<input type="search" id="search" placeholder="${view === 'sandboxes' ? 'Search sandboxes' : 'Search applications'}" aria-label="${view === 'sandboxes' ? 'Search sandboxes' : 'Search applications'}" value="${escape(query)}"></div>${view === 'applications' ? `<select id="environment-filter" aria-label="Filter applications by environment"><option value="all">All environments</option><option value="ics" ${environmentFilter === 'ics' ? 'selected' : ''}>Industrial IT/OT</option><option value="web" ${environmentFilter === 'web' ? 'selected' : ''}>Web / cloud</option></select>` : `<select id="sandbox-filter" aria-label="Filter sandboxes by status"><option value="all">All states</option><option value="running" ${sandboxFilter === 'running' ? 'selected' : ''}>Running (Attack Ready)</option><option value="staged" ${sandboxFilter === 'staged' ? 'selected' : ''}>Staged</option><option value="invalid" ${sandboxFilter === 'invalid' ? 'selected' : ''}>Needs attention</option></select>`}</div><section id="collection-list" aria-label="${view === 'sandboxes' ? 'Sandbox list' : 'Application library'}">${listMarkup()}</section><div class="collection-summary">${view === 'sandboxes' ? sandboxes.length + ' backend record' + (sandboxes.length === 1 ? '' : 's') + (connection.updatedAt ? ' · Updated ' + date(connection.updatedAt) : '') : records.length + ' saved application' + (records.length === 1 ? '' : 's') + ' · Stored on this computer'}</div>`;
}

function listMarkup() {
  const isSandbox = view === 'sandboxes';
  const source = isSandbox ? sandboxes : records;
  const filtered = source.filter(record => (!query || `${record.name} ${record.id}`.toLowerCase().includes(query.toLowerCase())) && (isSandbox ? sandboxFilter === 'all' || (sandboxFilter === 'running' ? record.runtimeStatus === 'running' : record.status === sandboxFilter) : environmentFilter === 'all' || record.environment === environmentFilter));
  if (!filtered.length) {
    const heading = source.length ? 'No matching results' : isSandbox ? connection.status === 'offline' ? 'Backend unavailable' : refreshing ? 'Loading sandboxes…' : connection.error ? 'Unable to refresh sandboxes' : 'No sandboxes yet' : 'No applications yet';
    return `<div class="empty-state"><span class="empty-icon">${icon(isSandbox ? 'network' : 'box')}</span><h2>${heading}</h2><p>${source.length ? 'Try another search or filter.' : isSandbox ? connection.error ? 'Use Refresh to check the sandbox list again.' : 'Stage a saved application to make it available in the backend.' : 'Add a ZIP archive or select a project folder to begin.'}</p>${!source.length && !isSandbox ? '<button class="secondary-button" data-action="sample">Try a sample package</button>' : ''}</div>`;
  }
  return `<div class="table-container"><table><thead><tr><th>${isSandbox ? 'Sandbox' : 'Application'}</th><th>Environment</th><th>State</th><th class="date-column">${isSandbox ? 'Staged' : 'Saved'}</th><th class="action-column"><span class="sr-only">Details</span></th></tr></thead><tbody>${filtered.map(record => {
    const sandbox = isSandbox ? record : linkedSandbox(record);
    const rowStatus = isSandbox ? record.status : sandbox ? 'staged' : 'saved';
    const rowRuntime = isSandbox ? record.runtimeStatus : sandbox?.runtimeStatus;
    return `<tr><td><button class="application-name" ${isSandbox ? 'data-sandbox' : 'data-open'}="${escape(record.id)}">${escape(record.name)}</button><div class="row-meta">${isSandbox ? escape(record.id.slice(0, 8)) + ' · ' + record.extractedFilesCount + ' files' : record.entries.length + ' files · ' + readableSize(record.size)}${record.duplicateOf ? ' · Legacy duplicate' : ''}</div></td><td>${environmentName(record.environment)}</td><td>${statusPill(rowStatus, rowRuntime)}</td><td class="date-column">${date(isSandbox ? record.stagedAt : record.createdAt)}</td><td class="action-column"><button class="icon-button" ${isSandbox ? 'data-sandbox' : 'data-open'}="${escape(record.id)}" aria-label="View ${escape(record.name)}">${icon('chevron')}</button></td></tr>`;
  }).join('')}</tbody></table></div>`;
}

function statusPill(status, runtimeStatus) {
  if (runtimeStatus === 'running') {
    return `<span class="status-pill running"><span class="status-dot"></span>Running (Attack Ready)</span>`;
  }
  if (runtimeStatus === 'provisioning') {
    return `<span class="status-pill provisioning"><span class="status-dot"></span>Starting…</span>`;
  }
  if (runtimeStatus === 'failed') {
    return `<span class="status-pill failed"><span class="status-dot"></span>Failed</span>`;
  }
  if (runtimeStatus === 'stopped') {
    return `<span class="status-pill stopped"><span class="status-dot"></span>Stopped</span>`;
  }
  if (status === 'invalid') {
    return `<span class="status-pill invalid"><span class="status-dot"></span>Needs attention</span>`;
  }
  if (status === 'staged') {
    return `<span class="status-pill staged"><span class="status-dot"></span>Staged</span>`;
  }
  return `<span class="status-pill"><span class="status-dot"></span>Saved locally</span>`;
}
function fileDetails(files) { return `<details class="file-details"><summary>Package contents <span>${files.length} files</span></summary><div class="file-tree">${files.slice(0, 150).map(filename => `<div>${icon('file')}<code>${escape(filename)}</code></div>`).join('')}${files.length > 150 ? '<p>Showing the first 150 files.</p>' : ''}</div></details>`; }

function setView(next) { if (state.busy) return; view = next; query = ''; shell(); if (next === 'sandboxes') refreshSandboxes(); }
const actions = {
  new: () => { if (state.busy) return; state = initialState();setView('add'); },
  browse: chooseFiles,
  clear: () => { if (state.busy) return;state.package = null;state.error = '';shell(); },
  back: () => { if (state.busy) return;state.step = 1;state.error = '';shell(); },
  review: () => { if (!state.name.trim()) {state.error = 'Give your application a name.';shell();document.querySelector('#app-name').focus();return;} if (nameConflict() || state.busy || !state.package) return;state.name = state.name.trim();state.step = 2;state.error = '';shell(); },
  save: saveCurrent,
  sample: () => { if (state.busy) return;view = 'add';return useSample(); },
  guide: openGuide,
  refresh: refreshSandboxes
};

app.addEventListener('click', event => {
  const target = event.target.closest('button, a');
  if (!target || target.disabled) return;
  if (target.dataset.view) {event.preventDefault();setView(target.dataset.view);}
  else if (target.dataset.action) actions[target.dataset.action]?.();
  else if (target.dataset.open) openApplication(target.dataset.open);
  else if (target.dataset.sandbox) openSandbox(target.dataset.sandbox);
  else if (target.dataset.method && !state.busy) {state.method = target.dataset.method;state.package = null;state.error = '';shell();document.querySelector(`[data-method="${state.method}"]`).focus();}
});

function bind() {
  document.querySelector('#app-name')?.addEventListener('input', event => {
    state.name = event.target.value;
    const duplicate = nameConflict();
    event.target.setAttribute('aria-invalid', Boolean(duplicate));
    document.querySelector('#name-error').textContent = duplicate ? 'This name is already in your library. Choose a unique name.' : '';
    document.querySelector('[data-action="review"]').disabled = Boolean(duplicate || !state.package || state.busy);
  });
  document.querySelector('#environment')?.addEventListener('change', event => {state.environment = event.target.value;});
  document.querySelector('#acknowledge')?.addEventListener('change', event => {state.acknowledged = event.target.checked;shell();document.querySelector('#acknowledge').focus();});
  document.querySelector('#search')?.addEventListener('input', event => {query = event.target.value;document.querySelector('#collection-list').innerHTML = listMarkup();});
  document.querySelector('#environment-filter')?.addEventListener('change', event => {environmentFilter = event.target.value;document.querySelector('#collection-list').innerHTML = listMarkup();});
  document.querySelector('#sandbox-filter')?.addEventListener('change', event => {sandboxFilter = event.target.value;document.querySelector('#collection-list').innerHTML = listMarkup();});
  const zone = document.querySelector('#dropzone');
  if (zone && state.method === 'archive') {
    ['dragenter', 'dragover'].forEach(type => zone.addEventListener(type, event => {event.preventDefault();zone.classList.add('dragging');}));
    zone.addEventListener('dragleave', () => zone.classList.remove('dragging'));
    zone.addEventListener('drop', event => {event.preventDefault();zone.classList.remove('dragging');receiveFiles(Array.from(event.dataTransfer.files));});
  }
  const tabs = [...document.querySelectorAll('[data-method]')];
  tabs.forEach((tab, index) => tab.addEventListener('keydown', event => {
    if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {event.preventDefault();tabs[event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + (event.key === 'ArrowLeft' ? -1 : 1) + tabs.length) % tabs.length].click();}
  }));
}

function refreshSandboxes() { return backendState.refresh(); }
function updateConnection() {
  const status = document.querySelector('.connection-status');
  if (status) {status.className = `connection-status ${connection.status}`;status.innerHTML = '<span class="status-dot"></span>' + connectionLabel();}
}

async function chooseFiles() {

  if (state.busy) return;
  try {
    const result = await (state.method === 'archive' ? window.crucible.files.chooseArchive() : window.crucible.files.chooseFolder());
    if (result.cancelled) return;
    if (state.method === 'archive') await receiveFiles([new File([result.archiveBytes], result.filename, { type: 'application/zip' })]);
    else {
      const files = result.files.map(entry => {
        const file = new File([entry.bytes], entry.path.split('/').at(-1));
        Object.defineProperty(file, 'webkitRelativePath', { value: entry.path });
        return file;
      });
      await receiveFiles(files);
    }
  } catch (error) { state.error = error.message; shell(); }
}

async function receiveFiles(files) {
  if (!files.length || state.busy) return;
  state.busy = true; state.error = ''; state.package = null; shell();
  try {
    let entries, blob, filename, size;
    if (state.method === 'archive') {
      if (files.length !== 1 || !files[0].name.toLowerCase().endsWith('.zip')) throw new Error('Choose a single .zip archive, or use Select folder to add a complete project.');
      blob = files[0]; filename = blob.name; size = blob.size;
      if (!size) throw new Error('This archive is empty. Choose a ZIP containing your application.');
      if (size > MAX_BYTES) throw new Error('This package is larger than 100 MB. Remove build outputs or dependencies and try again.');
      let zip;
      try { zip = await JSZip.loadAsync(blob); } catch { throw new Error('This ZIP could not be read. Choose a valid, unencrypted ZIP archive.'); }
      const zipFiles = Object.values(zip.files).filter(e => !e.dir);
      if (zipFiles.length > MAX_FILES) throw new Error('Too many files. Remove dependencies such as node_modules; the limit is 3,000 files.');
      entries = normalizeEntries(zipFiles.map(e => ({ path: e.unsafeOriginalName || e.name, size: e._data?.uncompressedSize || 0, source: e })));
      if (entries.some(e => (Number(e.source.unixPermissions) & 0o170000) === 0o120000)) throw new Error('Symbolic links are not supported. Include the actual files in your package.');
      if (entries.reduce((sum, e) => sum + e.size, 0) > MAX_BYTES) throw new Error('The unpacked contents exceed 100 MB. Choose a smaller package.');
    } else {
      if (files.length > MAX_FILES) throw new Error('Too many files. The limit is 3,000 files.');
      size = files.reduce((sum, f) => sum + f.size, 0);
      if (size > MAX_BYTES) throw new Error('This folder is larger than 100 MB. Remove build outputs or dependencies and try again.');
      filename = (files[0].webkitRelativePath || files[0].name).split('/')[0];
      entries = normalizeEntries(files.map(f => ({ path: f.webkitRelativePath || f.name, size: f.size, source: f })));
      blob = null;
    }
    if (!entries.length) throw new Error('No files found. Include a Compose manifest and your application components.');
    const manifests = entries.filter(e => /^(compose|docker-compose|topology|scenario)\.ya?ml$/.test(e.path));
    for (const entry of manifests) {
      if (!entry.size || entry.size > 1024 * 1024) throw new Error(`${entry.path} must be nonempty and smaller than 1 MB.`);
      const text = await (entry.source.async ? entry.source.async('string') : entry.source.text());
      if (!text.trim() || text.includes('\0')) throw new Error(`${entry.path} must contain readable configuration text.`);
    }
    state.package = { entries, blob, filename, size };
    if (!state.name.trim()) state.name = filename.replace(/\.zip$/i, '').replace(/[-_]/g, ' ').slice(0, 80);
    state.acknowledged = false;
  } catch (error) { state.error = error.message; }
  state.busy = false; shell();
}

async function saveCurrent() {
  if (!state.package || state.busy || nameConflict()) return;
  const report = inspectPackage(state.package.entries, state.environment);
  if (!report.valid || (report.secretPaths.length && !state.acknowledged)) return;
  state.busy = true;state.error = '';shell();
  try {
    let blob = state.package.blob;
    if (!blob) {const zip = new JSZip();for (const entry of state.package.entries) zip.file(entry.path, entry.source);blob = await zip.generateAsync({type: 'blob', compression: 'DEFLATE'});}
    const saved = await saveApplication({name: state.name, environment: state.environment, filename: state.package.filename.replace(/\.zip$/i, '') + '.zip', blob, acknowledgedSecrets: state.acknowledged});
    records = await listApplications();storageError = '';state = initialState();view = 'applications';shell();toast('Application saved locally.');openSuccess(saved);
  } catch (error) {state.busy = false;state.error = error.message;shell();}
}

const sampleFiles = {
  'compose.yaml': 'name: crucible-demo\nservices:\n  hmi:\n    build: ./components/hmi\n    ports:\n      - "8080:80"\n    networks:\n      - control\nnetworks:\n  control:\n    driver: bridge\n',
  'topology.yaml': 'schema_version: 1\nassets:\n  - id: hmi\n    role: HMI\n    zone: control\n    purdue_level: 2\n    service: hmi\n# Illustrative intake schema; final backend schema is pending.\n',
  'scenario.yaml': 'schema_version: 1\nname: Demo HMI scenario\nscope:\n  assets: [hmi]\npolicy:\n  destructive_actions: false\n# This is a packaging example, not a complete industrial testbed.\n',
  'components/hmi/Dockerfile': 'FROM nginx:alpine\nCOPY index.html /usr/share/nginx/html/index.html\n',
  'components/hmi/index.html': '<!doctype html><html lang="en"><title>Demo HMI</title><h1>CRUCIBLE packaging example</h1><p>A static demonstration, with no connected PLC or industrial process.</p></html>\n',
  'README.md': '# CRUCIBLE package example\nAn illustrative package for the frontend intake flow.\nThis is not a complete SCADA or PLC sandbox.\nTopology and scenario schemas are provisional.\n'
};
async function sampleBlob() { const zip = new JSZip(); for (const [path, text] of Object.entries(sampleFiles)) zip.file(path, text); return zip.generateAsync({ type: 'blob' }); }
async function useSample() { if (state.busy) return; state.method = 'archive'; state.environment = 'ics'; state.name = 'Demo HMI environment'; await receiveFiles([new File([await sampleBlob()], 'demo-hmi-environment.zip', { type: 'application/zip' })]); toast('Sample package added. Review it to try the intake flow.'); }
async function saveExamplePackage(blob, name) {
  try {
    const result = await window.crucible.files.saveArchive({ archiveBytes: await blob.arrayBuffer(), filename: name });
    if (!result.cancelled) toast('Example package saved.');
  } catch (error) { toast(error.message); }
}

function toast(message) { const element = document.querySelector('#toast');element.textContent = message;element.classList.add('visible');clearTimeout(toastTimer);toastTimer = setTimeout(() => element.classList.remove('visible'), 5000); }
function showModal(content) {
  modalReturnFocus = document.activeElement;
  const dialog = document.createElement('dialog');dialog.className = 'modal';dialog.innerHTML = content;document.body.append(dialog);
  dialog.addEventListener('close', () => {dialog.remove();if (modalReturnFocus?.isConnected) modalReturnFocus.focus();});
  dialog.addEventListener('click', event => {if (event.target === dialog) dialog.close();});
  dialog.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => dialog.close()));
  const heading = dialog.querySelector('h2');if (heading) {heading.id = 'modal-title';dialog.setAttribute('aria-labelledby', heading.id);}
  dialog.showModal();return dialog;
}

function openGuide() {
  const dialog = showModal(`<div class="modal-heading"><h2>Package guide</h2><button class="icon-button" data-close aria-label="Close guide">${icon('close')}</button></div><p>Choose a ZIP archive or project folder. Keep these files at the package root:</p><ul class="guide-list"><li><strong>Compose manifest</strong><span>compose.yaml or docker-compose.yml</span></li><li><strong>Industrial scenarios</strong><span>topology.yaml and scenario.yaml</span></li><li><strong>Components</strong><span>Source, Dockerfiles and configuration for local builds.</span></li></ul><p>Use test credentials and leave out dependencies and build outputs. Maximum: 100 MB and 3,000 files.</p><div class="context-note">Saving keeps the package on this computer. Staging copies its files to the backend. Runtime provisioning is a separate step that is not connected yet.</div><div class="modal-actions"><button class="secondary-button" data-close>Close guide</button><button class="primary-button" id="save-example">Save example ZIP</button></div>`);
  dialog.querySelector('#save-example').addEventListener('click', async () => saveExamplePackage(await sampleBlob(), 'crucible-example.zip'));
}

function openSuccess(record) {
  const dialog = showModal(`<div class="modal-heading"><h2>Application saved</h2><button class="icon-button" data-close aria-label="Close save confirmation">${icon('close')}</button></div><p><strong>${escape(record.name)}</strong> is now in your local library. Stage it when you want to copy its files to the backend.</p><div class="modal-actions"><button class="secondary-button" id="add-another">Add another</button><button class="primary-button" id="view-saved">View application</button></div>`);
  dialog.querySelector('#add-another').addEventListener('click', () => {dialog.close();actions.new();});
  dialog.querySelector('#view-saved').addEventListener('click', () => {dialog.close();openApplication(record.id);});
}

function openApplication(id) {
  const record = records.find(record => record.id === id);if (!record) return;
  const sandbox = linkedSandbox(record);
  const dialog = showModal(`<div class="modal-heading"><div><h2>${escape(record.name)}</h2><p>${environmentName(record.environment)} · ${readableSize(record.size)}</p></div><button class="icon-button" data-close aria-label="Close application details">${icon('close')}</button></div><div class="detail-meta">${statusPill(sandbox ? 'staged' : 'saved')}<span>Saved ${date(record.createdAt)}</span></div>${fileDetails(record.entries.map(entry => entry.path))}<div id="operation-message" aria-live="polite"></div><div class="modal-actions"><button class="danger-button" id="remove-record">Remove</button><button class="secondary-button" id="export-record">Export package</button><button class="primary-button" id="stage-record" ${staging.has(id) ? 'disabled' : ''}>${staging.has(id) ? 'Staging…' : sandbox ? 'View sandbox' : 'Stage package'}</button></div><div id="delete-confirmation"></div>`);
  dialog.querySelector('#export-record').addEventListener('click', async () => {try {const result = await window.crucible.applications.export(id);if (!result.cancelled) toast('Application package exported.');} catch (error) {toast(error.message);}});
  dialog.querySelector('#stage-record').addEventListener('click', async event => {
    if (sandbox) {dialog.close();setView('sandboxes');openSandbox(sandbox.id);return;}
    if (staging.has(id)) return;
    staging.add(id);event.target.disabled = true;event.target.textContent = 'Staging…';
    dialog.querySelector('#remove-record').disabled = true;
    try {
      const result = await window.crucible.applications.stage(id);
      backendState.staged(result.sandbox);
      dialog.close();setView('sandboxes');openSandbox(result.sandbox.id);
      toast(result.alreadyStaged ? 'Package already staged. Opened the existing sandbox.' : 'Package staged. Runtime services have not been started.');
    } catch (error) {
      if (dialog.isConnected) {dialog.querySelector('#operation-message').textContent = error.message;event.target.disabled = false;event.target.textContent = 'Stage package';dialog.querySelector('#remove-record').disabled = false;}
    } finally {staging.delete(id);}
  });
  dialog.querySelector('#remove-record').addEventListener('click', () => confirmRemoval(dialog, record.name, async () => {await removeApplication(id);records = await listApplications();shell();toast('Application removed from this computer.');}, 'its local package copy'));
}

function startProvisioningWatcher(id) {
  if (provisioningWatchers.has(id)) return;
  provisioningWatchers.add(id);

  const pollInterval = setInterval(async () => {
    try {
      const live = await window.crucible.sandboxes.runtime(id);
      if (!live) return;
      const target = sandboxes.find(s => s.id === id);
      if (target) {
        target.runtimeStatus = live.runtimeStatus;
        target.containers = live.containers || [];
      }

      if (activeSandboxDialog && activeSandboxId === id && activeSandboxDialog.isConnected) {
        renderSandboxModal(activeSandboxDialog, target || { id, ...live });
      }

      const listElem = document.querySelector('#collection-list');
      if (listElem && view === 'sandboxes') listElem.innerHTML = listMarkup();

      if (live.runtimeStatus !== 'provisioning') {
        clearInterval(pollInterval);
        provisioningWatchers.delete(id);
        backendState.refresh();
      }
    } catch {
      // Ignore transient errors while polling
    }
  }, 2000);
}

function openSandbox(id) {
  const sandbox = sandboxes.find(record => record.id === id);
  if (!sandbox) return;
  const dialog = showModal('');
  activeSandboxId = id;
  activeSandboxDialog = dialog;

  dialog.addEventListener('close', () => {
    if (activeSandboxDialog === dialog) {
      activeSandboxDialog = null;
      activeSandboxId = null;
    }
  }, { once: true });

  renderSandboxModal(dialog, sandbox);

  // Immediately sync live Docker status when modal opens
  window.crucible.sandboxes.runtime(id).then(live => {
    if (live && dialog.isConnected) {
      sandbox.runtimeStatus = live.runtimeStatus;
      sandbox.containers = live.containers || [];
      renderSandboxModal(dialog, sandbox);
      if (live.runtimeStatus === 'provisioning') {
        startProvisioningWatcher(id);
      }
    }
  }).catch(() => {});
}

function formatPorts(publishers) {
  if (!publishers) return '';
  if (typeof publishers === 'string') return publishers;
  if (Array.isArray(publishers)) {
    const list = publishers.map(p => {
      if (typeof p === 'string') return p;
      if (p.PublishedPort && p.TargetPort) return `${p.PublishedPort}:${p.TargetPort}${p.Protocol ? `/${p.Protocol}` : ''}`;
      return JSON.stringify(p);
    });
    return [...new Set(list)].join(', ');
  }
  return JSON.stringify(publishers);
}

function renderSandboxModal(dialog, sandbox) {
  const isRunning = sandbox.runtimeStatus === 'running';
  const isStarting = sandbox.runtimeStatus === 'provisioning';
  const runtimeLabel = isRunning ? 'Active & Attack Ready' : isStarting ? 'Starting…' : sandbox.runtimeStatus === 'failed' ? 'Failed' : sandbox.runtimeStatus === 'stopped' ? 'Stopped' : 'Not provisioned';

  dialog.innerHTML = `
    <div class="modal-heading">
      <div>
        <h2>${escape(sandbox.name)}</h2>
        <p>${environmentName(sandbox.environment)}</p>
      </div>
      <button class="icon-button" data-close aria-label="Close sandbox details">${icon('close')}</button>
    </div>
    <div class="detail-meta">
      ${statusPill(sandbox.status, sandbox.runtimeStatus)}
      <span>Staged ${date(sandbox.stagedAt)}</span>
      ${sandbox.startedAt ? `<span>Started ${date(sandbox.startedAt)}</span>` : ''}
    </div>

    <div class="runtime-panel">
      <div class="runtime-panel-header">
        <span class="runtime-panel-title">${icon('network')} Testing Sandbox Runtime</span>
        <span class="status-pill ${isRunning ? 'running' : isStarting ? 'provisioning' : 'stopped'}">
          <span class="status-dot"></span>${isRunning ? 'Attack Ready' : isStarting ? 'Starting…' : 'Idle'}
        </span>
      </div>

      ${isStarting ? `
        <p>Application containers are currently building and starting in the Docker engine…</p>
        <div class="runtime-controls">
          <button class="primary-button" id="start-runtime" disabled>
            ${icon('box')} Starting containers…
          </button>
          <button class="danger-button" id="stop-runtime">
            ${icon('close')} Stop / Cancel
          </button>
          <button class="secondary-button" id="refresh-runtime">
            ${icon('clock')} Check status
          </button>
        </div>
      ` : isRunning ? `
        <p>Application is running inside an isolated sandbox container and ready for attack execution.</p>
        ${(sandbox.containers && sandbox.containers.length) ? `
          <ul class="container-list">
            ${sandbox.containers.map(c => `
              <li class="container-item">
                <div>
                  <span class="container-name">${escape(c.service || c.name)}</span>
                  ${c.publishers ? `<span class="container-ports"> · ${escape(formatPorts(c.publishers))}</span>` : ''}
                </div>
                <span class="container-state">${escape(c.state || 'running')}</span>
              </li>
            `).join('')}
          </ul>
        ` : '<p class="row-meta">Containers active in Docker daemon.</p>'}
        <div class="runtime-controls">
          <button class="danger-button" id="stop-runtime">${icon('close')} Stop sandbox</button>
          <button class="secondary-button" id="refresh-runtime">${icon('clock')} Check status</button>
        </div>
      ` : `
        <p>Run this application in an isolated Docker sandbox to perform vulnerability testing and attack scenarios.</p>
        ${sandbox.runtimeError ? `<div class="error-message" role="alert">Runtime error: ${escape(sandbox.runtimeError)}</div>` : ''}
        <div class="runtime-controls">
          <label class="headless-toggle">
            <input type="checkbox" id="headless-checkbox" ${sandbox.headless !== false ? 'checked' : ''}>
            Run headless (background container)
          </label>
          <button class="primary-button" id="start-runtime">
            ${icon('box')} Run in sandbox
          </button>
        </div>
      `}
      <div id="runtime-error-msg"></div>
    </div>

    <dl class="sandbox-details">
      <div><dt>Sandbox ID</dt><dd>${escape(sandbox.id)}</dd></div>
      <div><dt>Runtime status</dt><dd>${escape(runtimeLabel)}</dd></div>
      <div><dt>Package files</dt><dd>${sandbox.extractedFilesCount || 0}</dd></div>
    </dl>

    ${sandbox.duplicateOf ? '<div class="warning-message">This is an older duplicate of sandbox ' + escape(sandbox.duplicateOf.slice(0, 8)) + '. Existing files have been kept.</div>' : ''}
    ${fileDetails(sandbox.files || [])}

    <div class="context-note">Application sandboxes provide isolated network and process namespaces for security testing.</div>

    <div class="modal-actions">
      <button class="danger-button" id="remove-sandbox" ${sandbox.status === 'invalid' || isRunning ? 'disabled' : ''}>Remove sandbox</button>
      <button class="secondary-button" data-close>Close</button>
    </div>
    <div id="delete-confirmation"></div>
  `;

  // Bind close buttons
  dialog.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => dialog.close()));

  // Bind Start runtime
  dialog.querySelector('#start-runtime')?.addEventListener('click', async event => {
    const headless = dialog.querySelector('#headless-checkbox')?.checked ?? true;
    sandbox.runtimeStatus = 'provisioning';
    sandbox.runtimeError = null;
    sandbox.headless = headless;
    const inList = sandboxes.find(s => s.id === sandbox.id);
    if (inList) {
      inList.runtimeStatus = 'provisioning';
      inList.headless = headless;
    }
    renderSandboxModal(dialog, sandbox);
    const listElem = document.querySelector('#collection-list');
    if (listElem && view === 'sandboxes') listElem.innerHTML = listMarkup();

    startProvisioningWatcher(sandbox.id);

    try {
      const result = await window.crucible.sandboxes.start(sandbox.id, { headless });
      sandbox.runtimeStatus = 'running';
      sandbox.containers = result.containers || [];
      sandbox.startedAt = result.startedAt || Date.now();
      sandbox.runtimeError = null;
      if (inList) {
        inList.runtimeStatus = 'running';
        inList.containers = sandbox.containers;
        inList.startedAt = sandbox.startedAt;
      }
      toast('Sandbox running and ready for attack execution.');
      backendState.refresh();
      if (activeSandboxDialog && activeSandboxId === sandbox.id && activeSandboxDialog.isConnected) {
        renderSandboxModal(activeSandboxDialog, sandbox);
      }
    } catch (err) {
      sandbox.runtimeStatus = 'failed';
      sandbox.runtimeError = err.message;
      if (inList) {
        inList.runtimeStatus = 'failed';
        inList.runtimeError = err.message;
      }
      toast(`Start failed: ${err.message}`);
      backendState.refresh();
      if (activeSandboxDialog && activeSandboxId === sandbox.id && activeSandboxDialog.isConnected) {
        renderSandboxModal(activeSandboxDialog, sandbox);
      }
    }
  });

  // Bind Stop runtime
  dialog.querySelector('#stop-runtime')?.addEventListener('click', async event => {
    event.target.disabled = true;
    event.target.textContent = 'Stopping containers…';
    sandbox.runtimeStatus = 'stopping';
    try {
      await window.crucible.sandboxes.stop(sandbox.id);
      sandbox.runtimeStatus = 'stopped';
      sandbox.containers = [];
      const inList = sandboxes.find(s => s.id === sandbox.id);
      if (inList) {
        inList.runtimeStatus = 'stopped';
        inList.containers = [];
      }
      toast('Sandbox stopped.');
      backendState.refresh();
      if (dialog.isConnected) {
        renderSandboxModal(dialog, sandbox);
      }
    } catch (err) {
      toast(`Stop failed: ${err.message}`);
      if (dialog.isConnected) {
        event.target.disabled = false;
        event.target.innerHTML = `${icon('close')} Stop sandbox`;
      }
    }
  });

  // Bind Refresh runtime
  dialog.querySelector('#refresh-runtime')?.addEventListener('click', async () => {
    try {
      const result = await window.crucible.sandboxes.runtime(sandbox.id);
      sandbox.runtimeStatus = result.runtimeStatus;
      sandbox.containers = result.containers || [];
      renderSandboxModal(dialog, sandbox);
      toast('Status updated.');
    } catch (err) {
      toast(`Refresh failed: ${err.message}`);
    }
  });

  // Bind Remove sandbox
  dialog.querySelector('#remove-sandbox')?.addEventListener('click', () => {
    confirmRemoval(dialog, sandbox.name, async () => {
      await window.crucible.sandboxes.remove(sandbox.id);
      backendState.removed(sandbox.id);
      toast('Staged sandbox removed. The local application was kept.');
    }, 'its staged files from the backend');
  });
}

function confirmRemoval(dialog, name, remove, description) {
  const target = dialog.querySelector('#delete-confirmation');
  target.innerHTML = `<div class="delete-confirmation"><p>Remove <strong>${escape(name)}</strong> and ${description}?</p><div><button class="secondary-button" id="cancel-delete">Keep it</button><button class="danger-button" id="confirm-delete">Yes, remove</button></div><p class="field-error" id="delete-error" role="alert"></p></div>`;
  target.querySelector('#cancel-delete').addEventListener('click', () => target.replaceChildren());
  target.querySelector('#confirm-delete').addEventListener('click', async event => {
    event.target.disabled = true;
    try {await remove();dialog.close();}
    catch (error) {target.querySelector('#delete-error').textContent = error.message;event.target.disabled = false;}
  });
}

if (!window.crucible?.desktop) {
  app.innerHTML = '<main><h1>CRUCIBLE could not initialize.</h1><p>The desktop connection is unavailable. Close and reopen the application.</p></main>';
} else {
  shell();
  try {records = await listApplications();}
  catch {storageError = 'The local library could not be read. Check access to the CRUCIBLE data folder.';}
  shell();refreshSandboxes();
  const refreshTimer = setInterval(() => {if (view === 'sandboxes' && !state.busy) refreshSandboxes();}, 15000);
  window.addEventListener('beforeunload', () => clearInterval(refreshTimer));
}
