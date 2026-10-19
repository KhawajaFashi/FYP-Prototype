import { MAX_BYTES } from '../../shared/package.js';
import { PackageError } from '../../shared/archive.mjs';

function readArchive(req) {
  if (req.file) return req.file.buffer;
  const encoded = req.body?.archiveBase64;
  if (!encoded) throw new PackageError('Provide a package.zip file or archiveBase64 string.');
  if (typeof encoded !== 'string' || encoded.length % 4 !== 0 || encoded.length > Math.ceil(MAX_BYTES / 3) * 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(encoded)) {
    throw new PackageError('The base64 package is invalid or exceeds 100 MB.');
  }
  return Buffer.from(encoded, 'base64');
}

// Express 5 forwards rejected async handlers to the shared error middleware.
export function createSandboxController(service) {
  return {
    async list(_req, res) {
      res.json({sandboxes: await service.list()});
    },
    async stage(req, res) {
      const result = await service.stage({
        name: req.body?.name,
        environment: req.body?.environment || 'web',
        applicationId: req.body?.applicationId,
        archiveBytes: readArchive(req),
        acknowledgedSecrets: req.body?.acknowledgedSecrets === true || req.body?.acknowledgedSecrets === 'true'
      }, {mode:'fixed-industrial'});
      res.status(result.alreadyStaged ? 200 : 201).json({
        success: true, ...result,
        message: result.alreadyStaged ? 'This package is already staged. The existing sandbox was returned.' : 'Application staged for the fixed industrial environment. Start the sandbox to deploy it.'
      });
    },
    async remove(req, res) {
      res.json({success: true, ...await service.remove(req.params.id)});
    },
    async start(req, res) {
      const headless = req.body?.headless !== false;
      const result = await service.start(req.params.id, { headless });
      res.json(result);
    },
    async stop(req, res) {
      const result = await service.stop(req.params.id);
      res.json(result);
    },
    async runtime(req, res) {
      const result = await service.runtimeStatus(req.params.id);
      res.json(result);
    },
    async reset(req, res) { res.json(await service.reset(req.params.id)); },
    async logs(req, res) { res.json(await service.logs(req.params.id)); },
    async verify(req,res) { res.json(await service.verify(req.params.id)); }
  };
}
