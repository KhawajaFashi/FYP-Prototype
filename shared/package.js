export const MAX_BYTES = 100 * 1024 * 1024;
export const MAX_FILES = 3000;
export const MAX_METADATA_BYTES = 8 * 1024 * 1024;
export const composeNames = ['compose.yaml', 'compose.yml', 'docker-compose.yaml', 'docker-compose.yml'];

export function normalizeEntries(entries) {
  const files = entries.filter(e => !e.directory);
  for (const e of files) {
    if (typeof e.path !== 'string' || !e.path || e.path.length > 500 || /[\\\x00-\x1f:*?"<>|]/.test(e.path) || e.path.startsWith('/') || e.path.split('/').some(p => !p || p === '..' || p === '.' || /[. ]$/.test(p) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(p))) throw new Error('This package contains an unsafe file path. Repackage it with relative paths.');
  }
  const first = files[0]?.path.split('/')[0];
  const prefix = first && files.every(e => e.path.startsWith(first + '/')) ? first + '/' : '';
  const normalized = files.map(e => ({...e, path: e.path.slice(prefix.length)}));
  if (new Set(normalized.map(e => e.path.normalize('NFC').toLowerCase())).size !== normalized.length) throw new Error('This package contains duplicate file paths.');
  const names = new Set(normalized.map(e => e.path.toLowerCase()));
  if (normalized.some(e => e.path.split('/').slice(0, -1).some((_, i, parts) => names.has(parts.slice(0, i + 1).join('/').toLowerCase())))) throw new Error('A file path conflicts with a package folder.');
  return normalized;
}

export function inspectPackage(entries, environment) {
  const paths = entries.map(e => e.path);
  const compose = composeNames.find(n => paths.includes(n));
  const topology = ['topology.yaml', 'topology.yml'].find(n => paths.includes(n));
  const scenario = ['scenario.yaml', 'scenario.yml'].find(n => paths.includes(n));
  const checks = [
    {label: 'Docker Compose manifest', detail: compose || 'Add compose.yaml or docker-compose.yml at the package root.', ok: Boolean(compose), required: true},
    {label: 'Topology definition', detail: topology || (environment === 'ics' ? 'Add topology.yaml at the package root.' : 'Optional for web applications.'), ok: Boolean(topology), required: environment === 'ics'},
    {label: 'Scenario definition', detail: scenario || (environment === 'ics' ? 'Add scenario.yaml at the package root.' : 'Optional for web applications.'), ok: Boolean(scenario), required: environment === 'ics'},
    {label: 'Application components', detail: paths.some(n => n.includes('/')) ? 'Component folders included.' : 'Include source files if Compose builds local images.', ok: paths.some(n => n.includes('/')), required: false}
  ];
  const secretPaths = paths.filter(n => /(^|\/)(\.env(\..+)?|id_rsa|id_ed25519)$|\.(pem|key)$/i.test(n) && !/\.env\.(example|sample|template)$/i.test(n));
  return {checks, valid: entries.length > 0 && checks.every(c => !c.required || c.ok), secretPaths};
}

export function readableSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
