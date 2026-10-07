function applications() {
  if (!window.crucible?.desktop) throw new Error('The CRUCIBLE desktop connection is unavailable. Restart the application.');
  return window.crucible.applications;
}

export const listApplications = () => applications().list();
export const removeApplication = id => applications().remove(id);

export async function saveApplication(application) {
  return applications().save({
    name: application.name,
    environment: application.environment,
    filename: application.filename,
    acknowledgedSecrets: application.acknowledgedSecrets,
    archiveBytes: await application.blob.arrayBuffer()
  });
}
