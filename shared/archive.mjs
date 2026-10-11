import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import JSZip from 'jszip';
import { MAX_BYTES, MAX_FILES, normalizeEntries, inspectPackage } from './package.js';

export class PackageError extends Error {
  constructor(message, status = 400, code = 'INVALID_PACKAGE') {
    super(message); this.status = status; this.code = code;
  }
}

export function archiveBuffer(bytes) {
  let buffer;
  if (bytes instanceof ArrayBuffer) buffer = Buffer.from(bytes);
  else if (ArrayBuffer.isView(bytes)) buffer = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  else throw new PackageError('The package must contain archive bytes.');
  if (!buffer.length || buffer.length > MAX_BYTES) throw new PackageError('The archive must be nonempty and at most 100 MB.');
  return buffer;
}

export function validateIdentity(input) {
  if (!input || typeof input.name !== 'string' || !input.name.trim() || input.name.trim().length > 80 || /[\x00-\x1f]/.test(input.name)) throw new PackageError('Use an application name between 1 and 80 characters.');
  if (!['ics', 'web'].includes(input.environment)) throw new PackageError('Choose an industrial or web application environment.');
  return {name: input.name.trim(), environment: input.environment};
}

export function contentFingerprint(contents, environment) {
  const digest = createHash('sha256');
  digest.update(JSON.stringify(['crucible-package-v1', environment]) + '\n');
  for (const [filename, content] of [...contents].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)) {
    digest.update(JSON.stringify([filename.normalize('NFC'), content.length]) + '\n');
    digest.update(content);
  }
  return digest.digest('hex');
}

export async function prepareArchive(bytes, environment, acknowledgedSecrets) {
  const buffer = archiveBuffer(bytes);
  let zip;
  try { zip = await JSZip.loadAsync(buffer); }
  catch { throw new PackageError('Choose a valid, unencrypted ZIP archive.'); }
  const files = Object.values(zip.files).filter(file => !file.dir);
  if (!files.length || files.length > MAX_FILES || Object.keys(zip.files).length > MAX_FILES * 4) throw new PackageError('The package must contain between 1 and 3,000 files.');
  let entries;
  try { entries = normalizeEntries(files.map(file => ({path: file.unsafeOriginalName || file.name, size: file._data?.uncompressedSize || 0, source: file}))); }
  catch (error) { throw new PackageError(error.message); }
  if (entries.some(entry => (Number(entry.source.unixPermissions) & 0o170000) === 0o120000)) throw new PackageError('Symbolic links are not supported.');
  if (entries.some(entry => entry.path.toLowerCase() === 'sandbox-metadata.json')) throw new PackageError('sandbox-metadata.json is reserved for the sandbox library.');
  if (entries.some(entry => !Number.isSafeInteger(entry.size) || entry.size < 0) || entries.reduce((sum, entry) => sum + entry.size, 0) > MAX_BYTES) throw new PackageError('The unpacked package exceeds 100 MB.');
  const report = inspectPackage(entries, environment);
  if (!report.valid) throw new PackageError('Required package files are missing: ' + report.checks.filter(check => check.required && !check.ok).map(check => check.label).join(', '));
  if (report.secretPaths.length && acknowledgedSecrets !== true) throw new PackageError('Review the sensitive-file warning before saving this package.');

  const contents = new Map();
  let total = 0;
  for (const entry of entries) {
    const chunks = [];
    let size = 0;
    try {
      for await (const chunk of Readable.wrap(entry.source.nodeStream('nodebuffer'))) {
        size += chunk.length; total += chunk.length;
        if (total > MAX_BYTES) throw new PackageError('The unpacked package exceeds 100 MB.');
        chunks.push(chunk);
      }
    } catch (error) {
      if (error instanceof PackageError) throw error;
      throw new PackageError('This ZIP contains an unreadable file.');
    }
    if (size !== entry.size) throw new PackageError('ZIP file sizes do not match their contents.');
    const content = Buffer.concat(chunks);
    if (/^(compose|docker-compose|topology|scenario)\.ya?ml$/.test(entry.path)) {
      if (!size || size > 1024 * 1024) throw new PackageError(`${entry.path} must be nonempty and smaller than 1 MB.`);
      const text = content.toString('utf8');
      if (!text.trim() || text.includes('\0')) throw new PackageError(`${entry.path} must contain readable configuration text.`);
    }
    contents.set(entry.path, content);
  }
  return {buffer, entries: entries.map(({path, size}) => ({path, size})), contents, fingerprint: contentFingerprint(contents, environment)};
}

export async function checkArchive(bytes, environment, acknowledgedSecrets) {
  return (await prepareArchive(bytes, environment, acknowledgedSecrets)).entries;
}

export class SerialMutations {
  constructor() { this.pending = Promise.resolve(); }
  run(operation) {
    const result = this.pending.then(operation);
    this.pending = result.catch(() => {});
    return result;
  }
}
