import express from 'express';
import { PackageError } from '../shared/archive.mjs';
import { SandboxService } from './services/sandbox.service.mjs';
import { createSandboxRouter } from './routes/sandbox.routes.mjs';
import { createErrorHandler } from './middleware/error-handler.mjs';

// Composition only: build dependencies and connect middleware and routes.
export async function createBackend({sandboxRoot, logError = console.error} = {}) {
  if (!sandboxRoot) throw new Error('A sandbox storage directory is required.');
  const service = new SandboxService(sandboxRoot);
  await service.init();
  const app = express();
  app.disable('x-powered-by');
  app.use((req, _res, next) => next(req.get('origin') ? new PackageError('Browser-origin requests are not accepted by this local API.', 403, 'ORIGIN_REJECTED') : undefined));
  app.use(express.json({limit: '140mb'}));
  app.get('/health', (_req, res) => res.json({status: 'ok', service: 'crucible-backend', capabilities: {staging: true, provisioning: false}, timestamp: new Date().toISOString()}));
  app.use('/api', createSandboxRouter(service));
  app.use(createErrorHandler(logError));
  // Preserve the existing factory API used by integrations.
  return {app, service, store: service};
}
