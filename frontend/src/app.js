import { MAX_BYTES, MAX_FILES, normalizeEntries, inspectPackage, readableSize } from './package.js';
import { isDesktop, listApplications, saveApplication, removeApplication } from './storage.js';

const icons = {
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
const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const app = document.querySelector('#app');
let records = [], storageError = '', modalReturnFocus;
let state = initialState();
function initialState() { return {method:'archive', step:1, name:'', environment:'ics', package:null, error:'', busy:false, acknowledged:false}; }

function shell() {
  app.innerHTML = `
  <aside class="sidebar">
    <a class="brand" href="#" aria-label="CRUCIBLE home"><span class="brand-mark">${icon('box')}</span><span>CRUCIBLE<span class="brand-caption">SECURITY WORKSPACE</span></span></a>
    <div class="workspace-label">WORKSPACE</div>
    <nav aria-label="Main navigation">
      <a class="nav-link active" href="#intake" aria-current="page">${icon('grid')}<span>Applications</span><span class="nav-count">${records.length}</span></a>
      <button class="nav-link" data-action="new">${icon('plus')}<span>Add application</span></button>
      <button class="nav-link" data-action="guide">${icon('book')}<span>Package guide</span></button>
    </nav>
    <div class="sidebar-bottom">
      <div class="sandbox-emblem">${icon('shield')}</div>
      <h3>Confidence starts<br>in a sandbox.</h3>
      <p>Prepare your environment for isolated IT/OT security testing.</p>
      <div class="prototype-tag">PROTOTYPE · V0.1</div>
      <div class="team"><span class="avatar">C</span><span>Research workspace<small>CRUCIBLE · FYP 2026</small></span></div>
    </div>
  </aside>
  <div class="workspace">
    <header class="topbar"><div class="breadcrumb">Workspace ${icon('chevron')} <strong>Applications</strong></div><div class="topbar-right"><span class="mode-badge">${icon('code')} ${isDesktop?'Desktop workspace':'Browser preview'}</span><button class="help-button" data-action="guide" aria-label="Open package guide">${icon('book')}</button></div></header>
    <main>
      <div class="page-heading"><div><div class="eyebrow"><span></span>APPLICATION INTAKE</div><h1>Great testing starts here.</h1><p>Add your application or industrial scenario. Keep everything ready for the next stage.</p></div><span class="heading-symbol">${icon('box')}</span></div>
      <div class="intake-layout" id="intake">
        <section class="intake-card" aria-labelledby="intake-title">
          <div class="card-heading"><div><h2 id="intake-title">${state.step === 2 ? 'Review your package' : 'Add an application'}</h2><p>${state.step === 2 ? 'Check the details before saving to your workspace.' : 'Your environment, packaged and ready to go.'}</p></div><span class="step-label">STEP ${state.step} OF 3</span></div>
          <ol class="stepper" aria-label="Intake progress">${['Add files','Review package','Save application'].map((label,i)=>`<li class="${state.step === i+1?'current':state.step > i+1?'complete':''}" ${state.step === i+1?'aria-current="step"':''}><span>${state.step > i+1?icon('check'):i+1}</span>${label}</li>`).join('')}</ol>
          ${state.step === 1 ? intakeForm() : reviewForm()}
        </section>
        ${packageGuide()}
      </div>
      <section class="applications-section" aria-labelledby="applications-title" id="applications">
        <div class="section-heading"><div><h2 id="applications-title">Your applications <span>${records.length}</span></h2><p>Saved packages for your next security assessment.</p></div><span class="local-label">${icon('lock')} Stored on ${isDesktop?'this computer':'this browser'}</span></div>
        ${storageError ? `<div class="error-message">${icon('info')} ${escape(storageError)}</div>` : ''}
        ${records.length ? `<div class="application-list">${records.sort((a,b)=>b.createdAt-a.createdAt).map(applicationRow).join('')}</div>` : `<div class="empty-state"><span class="empty-icon">${icon('box')}</span><div><h3>A clean slate. A good place to start.</h3><p>Your saved applications will appear here. Add a package above to get started.</p></div><span class="empty-dash">—</span></div>`}
      </section>
      <footer><span>CRUCIBLE <span class="footer-dot">/</span> AI-assisted security testing for IT/OT environments</span><span>Intake only. Testing is not connected yet.</span></footer>
    </main>
  </div>`;
  bind();
}

function intakeForm() {
  return `<div class="form-body">
    <div class="method-tabs" role="tablist" aria-label="Choose upload method"><button role="tab" aria-selected="${state.method==='archive'}" data-method="archive" aria-controls="upload-panel">${icon('file')}Upload archive<span class="recommended">Recommended</span></button><button role="tab" aria-selected="${state.method==='folder'}" data-method="folder" aria-controls="upload-panel">${icon('folder')}Select folder</button></div>
    <div id="upload-panel" role="tabpanel" aria-label="${state.method==='archive'?'Upload archive':'Select folder'}">
      <input type="file" id="file-input" ${state.method==='archive'?'accept=".zip"':'webkitdirectory directory multiple'} hidden>
      ${state.package ? `<div class="selected-package"><span class="package-icon">${icon(state.method==='archive'?'box':'folder')}</span><div><strong>${escape(state.package.filename)}</strong><span>${state.package.entries.length} files · ${readableSize(state.package.size)} · Ready to review</span></div><button class="icon-button" data-action="clear" aria-label="Remove selected package">${icon('close')}</button></div>` : `<div class="dropzone ${state.busy?'is-busy':''}" id="dropzone"><span class="upload-symbol">${icon('upload')}</span><h3>${state.busy?'Reading your package…':state.method==='archive'?'Drop your application here':'Choose your application folder'}</h3><p>${state.method==='archive'?'A ZIP archive containing your Compose setup and application files.':'Keep your Compose setup and component files together in one folder.'}</p><button class="primary-button browse-button" data-action="browse" ${state.busy?'disabled':''}>${icon(state.method==='archive'?'upload':'folder')}${state.method==='archive'?'Browse files':'Choose folder'}</button><span class="upload-caption">${state.method==='archive'?'ZIP archive':'Folder selection'} · Up to 100 MB · 3,000 files maximum</span></div>`}
    </div>
    ${state.error?`<div class="error-message" role="alert">${icon('info')}<span>${escape(state.error)}</span></div>`:''}
    <div class="sample-row">Starting from scratch? <button class="text-button" data-action="sample" ${state.busy?'disabled':''}>Try a sample package</button>${icon('box')}</div>
    <div class="form-grid"><div class="field"><label for="app-name">Application name <span>*</span></label><input id="app-name" maxlength="80" autocomplete="off" placeholder="e.g. Pipeline monitoring environment" value="${escape(state.name)}" required><small>A name you’ll recognize in your workspace.</small></div><div class="field"><label for="environment">Environment type</label><select id="environment"><option value="ics" ${state.environment==='ics'?'selected':''}>Industrial IT/OT scenario</option><option value="web" ${state.environment==='web'?'selected':''}>Web / cloud application</option></select><small>${state.environment==='ics'?'SCADA, HMI, PLCs & industrial services.':'Containerized web services & APIs.'}</small></div></div>
    <div class="privacy-note">${icon('lock')}<span>Files stay on ${isDesktop?'this computer':'this browser'}. Nothing is deployed or executed.</span></div>
  </div><div class="card-actions"><span>${icon('info')} You can review before saving.</span><button class="primary-button" data-action="review" ${!state.package||state.busy?'disabled':''}>Review package</button></div>`;
}

function reviewForm() {
  const result = inspectPackage(state.package.entries, state.environment);
  return `<div class="form-body review-body"><div class="review-heading"><span class="package-icon">${icon('box')}</span><div><h3>${escape(state.name)}</h3><p>${state.environment==='ics'?'Industrial IT/OT scenario':'Web / cloud application'} · ${state.package.entries.length} files · ${readableSize(state.package.size)}</p></div><span class="status-pill ${result.valid?'':'incomplete'}">${result.valid?'Files checked':'Missing files'}</span></div>
  <div class="check-list">${result.checks.map(c=>`<div class="check-row"><span class="check-symbol ${c.ok?'passed':c.required?'failed':'optional'}">${icon(c.ok?'check':c.required?'close':'info')}</span><div><strong>${c.label}</strong><small>${escape(c.detail)}</small></div><span class="check-requirement">${c.required?'Required':'Optional'}</span></div>`).join('')}</div>
  ${result.secretPaths.length?`<div class="warning-message"><strong>Review sensitive files</strong><p>${result.secretPaths.length} file(s) may contain credentials: ${result.secretPaths.slice(0,3).map(escape).join(', ')}. Use test credentials in your package.</p><label class="checkbox-label"><input type="checkbox" id="acknowledge" ${state.acknowledged?'checked':''}>I have reviewed these files and want to save them locally.</label></div>`:''}
  <details class="file-details"><summary>Package contents <span>${state.package.entries.length} files</span></summary><div class="file-tree">${state.package.entries.slice(0,150).map(e=>`<div>${icon('file')}<code>${escape(e.path)}</code><span>${readableSize(e.size)}</span></div>`).join('')}${state.package.entries.length>150?'<p>Showing the first 150 files.</p>':''}</div></details>
  <p class="review-note">These checks confirm file presence and readable manifests. Deployment compatibility and security validation happen in the future backend.</p>
  ${state.error?`<div class="error-message" role="alert">${escape(state.error)}</div>`:''}
  </div><div class="card-actions"><button class="secondary-button" data-action="back" ${state.busy?'disabled':''}>Back to files</button><button class="primary-button" data-action="save" ${state.busy||!result.valid||(result.secretPaths.length&&!state.acknowledged)?'disabled':''}>${state.busy?'Saving package…':'Save application'}${icon('check')}</button></div>`;
}

function packageGuide() {
  return `<aside class="guide-card"><div class="guide-kicker">A LITTLE PREPARATION GOES A LONG WAY</div><h2>One package.<br>Your whole environment.</h2><p>Include what CRUCIBLE will need to recreate your application in an isolated sandbox.</p><div class="manifest-preview"><div class="manifest-top">${icon('folder')}my-environment/</div><div class="manifest-line"><span>├</span>${icon('file')}compose.yaml<span class="file-tag">REQUIRED</span></div><div class="manifest-line"><span>├</span>${icon('network')}topology.yaml</div><div class="manifest-line"><span>├</span>${icon('file')}scenario.yaml</div><div class="manifest-line"><span>└</span>${icon('folder')}components/</div><div class="manifest-child">Dockerfiles, source & configuration</div></div><div class="guide-note">${icon('info')}<p>For industrial scenarios, include <strong>topology.yaml</strong> and <strong>scenario.yaml</strong> to describe your assets and testing scope.</p></div><button class="guide-link" data-action="guide">${icon('book')}View packaging guide</button><div class="guide-footer">${icon('shield')}Designed for isolated testing</div></aside>`;
}

function applicationRow(record) {
  return `<article class="application-row"><span class="application-icon">${icon(record.environment==='ics'?'network':'box')}</span><div class="application-description"><button class="application-name" data-open="${record.id}">${escape(record.name)}</button><p>${record.environment==='ics'?'Industrial IT/OT':'Web / cloud'}<span>·</span>${record.entries.length} files<span>·</span>${readableSize(record.size)}</p></div><span class="status-pill">${icon('check')}Saved locally</span><time datetime="${new Date(record.createdAt).toISOString()}">${new Intl.DateTimeFormat('en',{month:'short',day:'numeric'}).format(record.createdAt)}</time><button class="icon-button" data-open="${record.id}" aria-label="View ${escape(record.name)}">${icon('chevron')}</button></article>`;
}

function bind() {
  document.querySelectorAll('[data-action]').forEach(el => el.addEventListener('click', () => actions[el.dataset.action]?.()));
  document.querySelectorAll('[data-method]').forEach(el => el.addEventListener('click', () => { if(state.busy)return; state.method=el.dataset.method;state.package=null;state.error='';shell(); document.querySelector(`[data-method="${state.method}"]`).focus(); }));
  document.querySelector('#app-name')?.addEventListener('input', event => { state.name=event.target.value; });
  document.querySelector('#environment')?.addEventListener('change', event => { state.environment=event.target.value;shell();document.querySelector('#environment').focus(); });
  document.querySelector('#file-input')?.addEventListener('change', event => receiveFiles(Array.from(event.target.files)));
  document.querySelector('#acknowledge')?.addEventListener('change', event => { state.acknowledged=event.target.checked;shell();document.querySelector('#acknowledge').focus(); });
  document.querySelectorAll('[data-open]').forEach(el=>el.addEventListener('click',()=>openApplication(el.dataset.open)));
  const zone=document.querySelector('#dropzone');
  if(zone && state.method==='archive') {
    ['dragenter','dragover'].forEach(event=>zone.addEventListener(event,e=>{e.preventDefault();zone.classList.add('dragging');}));
    zone.addEventListener('dragleave',()=>zone.classList.remove('dragging'));
    zone.addEventListener('drop',e=>{e.preventDefault();zone.classList.remove('dragging');if(!state.busy)receiveFiles(Array.from(e.dataTransfer.files));});
  }
  const tabs=Array.from(document.querySelectorAll('[data-method]'));
  tabs.forEach((tab,i)=>tab.addEventListener('keydown',event=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){event.preventDefault();tabs[event.key==='Home'?0:event.key==='End'?tabs.length-1:(i+1)%tabs.length].click();}}));
}

const actions = {
  browse:chooseFiles,
  clear:()=>{state.package=null;state.error='';shell();},
  back:()=>{state.step=1;state.error='';shell();},
  new:()=>{if(state.busy)return;state=initialState();shell();document.querySelector('#intake').scrollIntoView({behavior:'smooth',block:'start'});},
  guide:openGuide,
  sample:()=>useSample(),
  review:()=>{if(!state.name.trim()){state.error='Give your application a name before continuing.';shell();document.querySelector('#app-name').focus();return;}state.name=state.name.trim();state.step=2;state.error='';shell();document.querySelector('#intake').scrollIntoView({behavior:'smooth',block:'start'});},
  save:saveCurrent
};

async function chooseFiles() {
  if (!isDesktop) return document.querySelector('#file-input').click();
  if (state.busy) return;
  try {
    const result = await (state.method === 'archive' ? window.crucible.files.chooseArchive() : window.crucible.files.chooseFolder());
    if (result.cancelled) return;
    if (state.method === 'archive') await receiveFiles([new File([result.archiveBytes], result.filename, {type: 'application/zip'})]);
    else {
      const files = result.files.map(entry => {
        const file = new File([entry.bytes], entry.path.split('/').at(-1));
        Object.defineProperty(file, 'webkitRelativePath', {value: entry.path});
        return file;
      });
      await receiveFiles(files);
    }
  } catch (error) { state.error = error.message; shell(); }
}

async function receiveFiles(files) {
  if(!files.length||state.busy)return;
  state.busy=true;state.error='';state.package=null;shell();
  try {
    let entries, blob, filename, size;
    if(state.method==='archive') {
      if(files.length!==1||!files[0].name.toLowerCase().endsWith('.zip'))throw new Error('Choose a single .zip archive, or use Select folder to add a complete project.');
      blob=files[0]; filename=blob.name; size=blob.size;
      if(!size)throw new Error('This archive is empty. Choose a ZIP containing your application.');
      if(size>MAX_BYTES)throw new Error('This package is larger than 100 MB. Remove build outputs or dependencies and try again.');
      let zip;
      try {zip=await JSZip.loadAsync(blob);} catch {throw new Error('This ZIP could not be read. Choose a valid, unencrypted ZIP archive.');}
      const zipFiles=Object.values(zip.files).filter(e=>!e.dir);
      if(zipFiles.length>MAX_FILES)throw new Error('Too many files. Remove dependencies such as node_modules; the limit is 3,000 files.');
      entries=normalizeEntries(zipFiles.map(e=>({path:e.unsafeOriginalName||e.name,size:e._data?.uncompressedSize||0,source:e})));
      if(entries.some(e=>(Number(e.source.unixPermissions)&0o170000)===0o120000))throw new Error('Symbolic links are not supported. Include the actual files in your package.');
      if(entries.reduce((sum,e)=>sum+e.size,0)>MAX_BYTES)throw new Error('The unpacked contents exceed 100 MB. Choose a smaller package.');
    } else {
      if(files.length>MAX_FILES)throw new Error('Too many files. The limit is 3,000 files.');
      size=files.reduce((sum,f)=>sum+f.size,0);
      if(size>MAX_BYTES)throw new Error('This folder is larger than 100 MB. Remove build outputs or dependencies and try again.');
      filename=(files[0].webkitRelativePath||files[0].name).split('/')[0];
      entries=normalizeEntries(files.map(f=>({path:f.webkitRelativePath||f.name,size:f.size,source:f})));
      blob=null;
    }
    if(!entries.length)throw new Error('No files found. Include a Compose manifest and your application components.');
    const manifests=entries.filter(e=>/^(compose|docker-compose|topology|scenario)\.ya?ml$/.test(e.path));
    for(const entry of manifests) {
      if(!entry.size||entry.size>1024*1024)throw new Error(`${entry.path} must be nonempty and smaller than 1 MB.`);
      const text=await (entry.source.async?entry.source.async('string'):entry.source.text());
      if(!text.trim()||text.includes('\0'))throw new Error(`${entry.path} must contain readable configuration text.`);
    }
    state.package={entries,blob,filename,size};
    if(!state.name.trim())state.name=filename.replace(/\.zip$/i,'').replace(/[-_]/g,' ').slice(0,80);
    state.acknowledged=false;
  } catch(error) { state.error=error.message; }
  state.busy=false;shell();
}

async function saveCurrent() {
  const result=inspectPackage(state.package.entries,state.environment);
  if(!result.valid||state.busy||(result.secretPaths.length&&!state.acknowledged))return;
  state.busy=true;state.error='';shell();
  try {
    let blob=state.package.blob;
    if(!blob) {const zip=new JSZip();for(const entry of state.package.entries)zip.file(entry.path,entry.source);blob=await zip.generateAsync({type:'blob',compression:'DEFLATE'});}
    const record={id:crypto.randomUUID(),name:state.name,environment:state.environment,createdAt:Date.now(),size:blob.size,filename:state.package.filename.replace(/\.zip$/i,'')+'.zip',entries:state.package.entries.map(e=>({path:e.path,size:e.size})),blob,acknowledgedSecrets:state.acknowledged};
    const saved=await saveApplication(record);
    records=await listApplications();storageError='';state=initialState();shell();
    openSuccess(saved);
  } catch(error) {state.busy=false;state.error=isDesktop?error.message:error.name==='QuotaExceededError'?'Browser storage is full. Remove an old package or try a smaller archive.':'This package could not be saved. Check that browser storage is enabled and try again.';shell();}
}

const sampleFiles = {
  'compose.yaml':'name: crucible-demo\nservices:\n  hmi:\n    build: ./components/hmi\n    ports:\n      - "8080:80"\n    networks:\n      - control\nnetworks:\n  control:\n    driver: bridge\n',
  'topology.yaml':'schema_version: 1\nassets:\n  - id: hmi\n    role: HMI\n    zone: control\n    purdue_level: 2\n    service: hmi\n# Illustrative intake schema; final backend schema is pending.\n',
  'scenario.yaml':'schema_version: 1\nname: Demo HMI scenario\nscope:\n  assets: [hmi]\npolicy:\n  destructive_actions: false\n# This is a packaging example, not a complete industrial testbed.\n',
  'components/hmi/Dockerfile':'FROM nginx:alpine\nCOPY index.html /usr/share/nginx/html/index.html\n',
  'components/hmi/index.html':'<!doctype html><html lang="en"><title>Demo HMI</title><h1>CRUCIBLE packaging example</h1><p>A static demonstration, with no connected PLC or industrial process.</p></html>\n',
  'README.md':'# CRUCIBLE package example\nAn illustrative package for the frontend intake flow.\nThis is not a complete SCADA or PLC sandbox.\nTopology and scenario schemas are provisional.\n'
};
async function sampleBlob() {const zip=new JSZip();for(const [path,text] of Object.entries(sampleFiles))zip.file(path,text);return zip.generateAsync({type:'blob'});}
async function useSample() {if(state.busy)return;state.method='archive';state.environment='ics';state.name='Demo HMI environment';await receiveFiles([new File([await sampleBlob()],'demo-hmi-environment.zip',{type:'application/zip'})]);toast('Sample package added. Review it to try the intake flow.');}
async function download(blob,name) {
  if (isDesktop) {
    try { const result=await window.crucible.files.saveArchive({archiveBytes:await blob.arrayBuffer(),filename:name});if(!result.cancelled)toast('Example package saved.'); } catch(error) {toast(error.message);}
    return;
  }
  const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);
}
function toast(message) {const el=document.querySelector('#toast');el.textContent=message;el.classList.add('visible');setTimeout(()=>el.classList.remove('visible'),5000);}

function showModal(content, extraClass='') {
  modalReturnFocus=document.activeElement;
  const dialog=document.createElement('dialog');dialog.className=`modal ${extraClass}`;dialog.innerHTML=content;document.body.append(dialog);
  dialog.addEventListener('close',()=>{dialog.remove();if(modalReturnFocus?.isConnected)modalReturnFocus.focus();});
  dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close();});
  dialog.querySelectorAll('[data-close]').forEach(button=>button.addEventListener('click',()=>dialog.close()));
  const heading=dialog.querySelector('h2');
  if(heading){heading.id='modal-title';dialog.setAttribute('aria-labelledby','modal-title');}
  dialog.showModal();return dialog;
}

function openGuide() {
  const dialog=showModal(`<div class="modal-heading"><div><div class="eyebrow">PACKAGE GUIDE</div><h2>Make your environment portable.</h2></div><button class="icon-button" data-close aria-label="Close guide">${icon('close')}</button></div><p>Start with a ZIP or choose a project folder. Keep the configuration files at the root, alongside your component folders.</p><div class="guide-steps"><div><span>01</span><section><h3>Define your services</h3><p>Include <code>compose.yaml</code> or <code>docker-compose.yml</code>. Add Dockerfiles and source for local builds; prebuilt image references can live in Compose.</p></section></div><div><span>02</span><section><h3>Describe the industrial scenario</h3><p>For IT/OT, add <code>topology.yaml</code> for zones, assets and connections, and <code>scenario.yaml</code> for the scenario and testing scope. The backend schema will be finalized later.</p></section></div><div><span>03</span><section><h3>Keep the package focused</h3><p>Use test credentials. Leave out real production secrets, dependency folders and build outputs. The prototype accepts up to 100 MB and 3,000 files.</p></section></div></div><div class="guide-storage">${icon('lock')}<p>${isDesktop?'Saved packages are stored in CRUCIBLE’s application data folder on this computer. They are available to the Node.js backend after restarting the app. Keep your original packages as a backup.':'Saved files are stored in this browser’s IndexedDB. They are not sent to a server. Clearing browser data can remove them; keep your original package.'}</p></div><p class="review-note">Repository and container-registry imports are planned for backend integration. A production URL alone cannot reproduce your environment.</p><div class="modal-actions"><button class="secondary-button" data-close>Close guide</button><button class="primary-button" id="download-sample">${icon('download')}Download example ZIP</button></div>`);
  dialog.querySelector('#download-sample').addEventListener('click',async()=>download(await sampleBlob(),'crucible-example.zip'));
}

function openSuccess(record) {
  const dialog=showModal(`<div class="success-symbol">${icon('check')}</div><div class="eyebrow">STEP 3 OF 3 · COMPLETE</div><h2>Your application is in.</h2><p><strong>${escape(record.name)}</strong> has been saved with all ${record.entries.length} files.</p><div class="success-detail">${icon('lock')}<div><strong>Saved locally, ready for later</strong><p>Your package is retained ${isDesktop?'on this computer':'in this browser'}. Sandbox deployment and testing will be connected in a future phase.</p></div></div><div class="modal-actions"><button class="secondary-button" id="add-another">Add another</button><button class="primary-button" id="view-saved">View application</button></div>`, 'success-modal');
  dialog.querySelector('#add-another').addEventListener('click',()=>{dialog.close();actions.new();});
  dialog.querySelector('#view-saved').addEventListener('click',()=>{dialog.close();openApplication(record.id);});
}

function openApplication(id) {
  const record=records.find(r=>r.id===id);if(!record)return;
  const dialog=showModal(`<div class="modal-heading"><div><div class="eyebrow">SAVED APPLICATION</div><h2>${escape(record.name)}</h2></div><button class="icon-button" data-close aria-label="Close application details">${icon('close')}</button></div><div class="detail-meta"><span class="status-pill">${icon('check')}Saved locally</span><span>${record.environment==='ics'?'Industrial IT/OT':'Web / cloud'} · ${readableSize(record.size)}</span></div><p>${record.entries.length} files saved on ${new Intl.DateTimeFormat('en',{dateStyle:'medium',timeStyle:'short'}).format(record.createdAt)}.</p><div class="file-tree saved-tree">${record.entries.slice(0,150).map(e=>`<div>${icon('file')}<code>${escape(e.path)}</code><span>${readableSize(e.size)}</span></div>`).join('')}${record.entries.length>150?'<p>Showing the first 150 files.</p>':''}</div><div class="privacy-note">${icon('info')}This application has not been deployed or tested.</div><div class="modal-actions"><button class="danger-button" id="remove-record">${icon('trash')}Remove</button><button class="primary-button" id="download-record">${icon('download')}${isDesktop?'Export package':'Download package'}</button></div><div id="delete-confirmation"></div>`);
  dialog.querySelector('#download-record').addEventListener('click',async()=>{
    if(!isDesktop)return download(record.blob,record.filename);
    try {const result=await window.crucible.applications.export(record.id);if(!result.cancelled)toast('Application package exported.');} catch(error){toast(error.message);}
  });
  dialog.querySelector('#remove-record').addEventListener('click',()=>{
    const target=dialog.querySelector('#delete-confirmation');
    target.innerHTML=`<div class="delete-confirmation"><p>Remove <strong>${escape(record.name)}</strong> and its saved files from ${isDesktop?'this computer':'this browser'}?</p><div><button class="secondary-button" id="cancel-delete">Keep application</button><button class="danger-button" id="confirm-delete">Yes, remove</button></div></div>`;
    target.querySelector('#cancel-delete').addEventListener('click',()=>target.replaceChildren());
    target.querySelector('#confirm-delete').addEventListener('click',async event=>{event.target.disabled=true;try{await removeApplication(id);records=await listApplications();dialog.close();shell();toast(`Application removed from ${isDesktop?'this computer':'this browser'}.`);}catch{toast('Could not remove this application. Please try again.');event.target.disabled=false;}});
  });
}

shell();
try {records=await listApplications();shell();}catch{storageError=isDesktop?'The local application library could not be read. Check access to your CRUCIBLE data folder.':'Browser storage is unavailable. You can review packages, but saving requires IndexedDB access.';shell();}
