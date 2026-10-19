// Web adapter for CRUCIBLE browser interface (Google Chrome / Web mode)
// Provides full window.crucible parity when running outside Electron.

const BACKEND_URL = (typeof window !== 'undefined' && window.__CRUCIBLE_BACKEND_URL__) || 'http://127.0.0.1:5000';
const DB_NAME = 'crucible_web_library';
const STORE_NAME = 'applications';

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function dbTransaction(mode, callback) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, mode);
    const store = tx.objectStore(STORE_NAME);
    let result;
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error);
    result = callback(store);
  });
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

if (typeof window !== 'undefined' && !window.crucible) {
  window.crucible = {
    desktop: true,
    isWebBrowser: true,
    scenarios: {async stageIndustrial(){const response=await fetch(BACKEND_URL+'/api/scenarios/oil-gas-pipeline/stage',{method:'POST'});const result=await response.json();if(!response.ok)throw new Error(result.error);return result;}},

    applications: {
      async list() {
        const records = [];
        await dbTransaction('readonly', store => {
          const req = store.openCursor();
          req.onsuccess = event => {
            const cursor = event.target.result;
            if (cursor) {
              const { archiveBytes, ...metadata } = cursor.value;
              records.push(metadata);
              cursor.continue();
            }
          };
        });
        return records.sort((a, b) => b.createdAt - a.createdAt);
      },

      async save(input) {
        if (!input || !input.name?.trim()) throw new Error('Use an application name between 1 and 80 characters.');
        const cleanName = input.name.trim();
        const existing = await window.crucible.applications.list();
        if (existing.some(r => r.name.toLowerCase() === cleanName.toLowerCase())) {
          throw new Error(`An application named "${cleanName}" is already saved in your workspace.`);
        }

        const id = crypto.randomUUID();
        const bytes = input.archiveBytes instanceof ArrayBuffer ? input.archiveBytes : input.archiveBytes.buffer;
        const record = {
          id,
          name: cleanName,
          environment: input.environment || 'web',
          filename: input.filename || 'application.zip',
          size: bytes.byteLength,
          entries: input.entries || [],
          createdAt: Date.now(),
          status: 'saved',
          archiveBytes: bytes
        };

        await dbTransaction('readwrite', store => store.put(record));
        const { archiveBytes, ...metadata } = record;
        return metadata;
      },

      async remove(id) {
        await dbTransaction('readwrite', store => store.delete(id));
        return { removed: true };
      },

      async export(id) {
        let record;
        await dbTransaction('readonly', store => {
          const req = store.get(id);
          req.onsuccess = () => { record = req.result; };
        });
        if (!record || !record.archiveBytes) throw new Error('The saved application archive is unavailable.');
        const blob = new Blob([record.archiveBytes], { type: 'application/zip' });
        triggerDownload(blob, record.filename);
        return { cancelled: false };
      },

      async stage(id) {
        let record;
        await dbTransaction('readonly', store => {
          const req = store.get(id);
          req.onsuccess = () => { record = req.result; };
        });
        if (!record || !record.archiveBytes) throw new Error('Application package not found.');

        const formData = new FormData();
        formData.append('name', record.name);
        formData.append('environment', record.environment);
        formData.append('package', new Blob([record.archiveBytes], { type: 'application/zip' }), record.filename);

        const response = await fetch(`${BACKEND_URL}/api/packages/stage`, {
          method: 'POST',
          body: formData
        });

        if (!response.ok) {
          const err = await response.json().catch(() => ({ error: 'Staging failed' }));
          throw new Error(err.error || `Staging returned status ${response.status}`);
        }

        return await response.json();
      }
    },

    sandboxes: {
      async verify(id){const r=await fetch(BACKEND_URL+'/api/sandboxes/'+encodeURIComponent(id)+'/verify',{method:'POST'});const d=await r.json();if(!r.ok)throw new Error(d.error);return d;},
      async reset(id){const r=await fetch(BACKEND_URL+'/api/sandboxes/'+encodeURIComponent(id)+'/reset',{method:'POST'});const d=await r.json();if(!r.ok)throw new Error(d.error);return d;},
      async logs(id){const r=await fetch(BACKEND_URL+'/api/sandboxes/'+encodeURIComponent(id)+'/logs');const d=await r.json();if(!r.ok)throw new Error(d.error);return d;},
      async open(id,service){const r=await fetch(BACKEND_URL+'/api/sandboxes/'+encodeURIComponent(id)+'/runtime');const d=await r.json();const c=d.containers?.find(c=>c.service===service&&service.startsWith('ingress-'));const p=Object.values(c?.publishers||{}).flat().find(p=>p?.HostIp==='127.0.0.1');if(!p)throw new Error('No local endpoint available.');window.open('http://127.0.0.1:'+Number(p.HostPort),'_blank','noopener');},
      async list() {
        const response = await fetch(`${BACKEND_URL}/api/sandboxes`);
        if (!response.ok) {
          const err = await response.json().catch(() => ({ error: 'Backend unreachable' }));
          const error = new Error(err.error || 'The backend could not complete this operation.');
          error.status = response.status;
          error.code = err.code || 'REQUEST_FAILED';
          throw error;
        }
        const data = await response.json();
        return data.sandboxes || [];
      },

      async refresh() {
        try {
          const value = await window.crucible.sandboxes.list();
          return { ok: true, value };
        } catch (error) {
          return { ok: false, error: error.message, status: error.status || 0, code: error.code || 'NETWORK_FAILURE' };
        }
      },

      async remove(id) {
        const response = await fetch(`${BACKEND_URL}/api/sandboxes/${encodeURIComponent(id)}`, {
          method: 'DELETE'
        });
        if (!response.ok) {
          const err = await response.json().catch(() => ({ error: 'Delete failed' }));
          throw new Error(err.error || `Removal returned status ${response.status}`);
        }
        return await response.json();
      },

      async start(id, options = { headless: true }) {
        const response = await fetch(`${BACKEND_URL}/api/sandboxes/${encodeURIComponent(id)}/start`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(options)
        });
        if (!response.ok) {
          const err = await response.json().catch(() => ({ error: 'Execution failed' }));
          throw new Error(err.error || `Start returned status ${response.status}`);
        }
        return await response.json();
      },

      async stop(id) {
        const response = await fetch(`${BACKEND_URL}/api/sandboxes/${encodeURIComponent(id)}/stop`, {
          method: 'POST'
        });
        if (!response.ok) {
          const err = await response.json().catch(() => ({ error: 'Stop failed' }));
          throw new Error(err.error || `Stop returned status ${response.status}`);
        }
        return await response.json();
      },

      async runtime(id) {
        const response = await fetch(`${BACKEND_URL}/api/sandboxes/${encodeURIComponent(id)}/runtime`);
        if (!response.ok) throw new Error(`Status query failed: ${response.status}`);
        return await response.json();
      }
    },

    files: {
      chooseArchive() {
        return new Promise(resolve => {
          const input = document.createElement('input');
          input.type = 'file';
          input.accept = '.zip,application/zip';
          input.style.display = 'none';
          document.body.appendChild(input);

          input.onchange = async () => {
            document.body.removeChild(input);
            if (!input.files || !input.files.length) return resolve({ cancelled: true });
            const file = input.files[0];
            const buffer = await file.arrayBuffer();
            resolve({
              cancelled: false,
              filename: file.name,
              archiveBytes: buffer
            });
          };

          window.addEventListener('focus', () => {
            setTimeout(() => {
              if (input.parentNode) {
                document.body.removeChild(input);
                resolve({ cancelled: true });
              }
            }, 500);
          }, { once: true });

          input.click();
        });
      },

      chooseFolder() {
        return new Promise(resolve => {
          const input = document.createElement('input');
          input.type = 'file';
          input.webkitdirectory = true;
          input.style.display = 'none';
          document.body.appendChild(input);

          input.onchange = async () => {
            document.body.removeChild(input);
            if (!input.files || !input.files.length) return resolve({ cancelled: true });
            const files = [];
            let rootName = '';
            for (const file of input.files) {
              const relPath = file.webkitRelativePath || file.name;
              if (!rootName) rootName = relPath.split('/')[0];
              const bytes = await file.arrayBuffer();
              files.push({ path: relPath, bytes });
            }
            resolve({
              cancelled: false,
              filename: rootName,
              files
            });
          };

          input.click();
        });
      },

      saveArchive(input) {
        try {
          const blob = new Blob([input.archiveBytes], { type: 'application/zip' });
          triggerDownload(blob, input.filename || 'crucible-example.zip');
          return Promise.resolve({ cancelled: false });
        } catch (err) {
          return Promise.reject(err);
        }
      }
    }
  };
}
