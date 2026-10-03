export const isDesktop = Boolean(window.crucible?.desktop);
let database;
async function db() {
  if (database) return database;
  database = await new Promise((resolve, reject) => {
    const request = indexedDB.open('crucible-workspace', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('applications', {keyPath: 'id'});
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return database;
}
async function transaction(mode, run) {
  const database = await db();
  return new Promise((resolve, reject) => {
    const tx = database.transaction('applications', mode);
    const request = run(tx.objectStore('applications'));
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Storage operation was cancelled.'));
  });
}
export const listApplications = () => isDesktop ? window.crucible.applications.list() : transaction('readonly', store => store.getAll());
export async function saveApplication(application) {
  if (isDesktop) {
    return window.crucible.applications.save({name: application.name, environment: application.environment, filename: application.filename, acknowledgedSecrets: application.acknowledgedSecrets, archiveBytes: await application.blob.arrayBuffer()});
  }
  await transaction('readwrite', store => store.add(application));
  return application;
}
export const removeApplication = id => isDesktop ? window.crucible.applications.remove(id) : transaction('readwrite', store => store.delete(id));
