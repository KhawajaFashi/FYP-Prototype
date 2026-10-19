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
  const defaultOrigins = new Set(['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:5000', 'http://127.0.0.1:5000']);
  app.use((req, res, next) => {
    const origin = req.get('origin');
    if (!origin) return next();
    if (defaultOrigins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      if (req.method === 'OPTIONS') return res.sendStatus(204);
      return next();
    }
    return next(new PackageError('Browser-origin requests are not accepted by this local API.', 403, 'ORIGIN_REJECTED'));
  });
  app.use(express.json({limit: '140mb'}));
  app.get('/health', (_req, res) => res.json({status: 'ok', service: 'crucible-backend', capabilities: {staging: true, provisioning: true, reset: true, logs: true, fixedInfrastructureUploads:true, connectionVerification:true, discovery:true, topology:true, securityKnowledge:true, aiPlanning:false, attackExecution:false, industrialScenario: 'oil-gas-pipeline'}, timestamp: new Date().toISOString()}));
  app.use('/api', createSandboxRouter(service));
  app.use(createErrorHandler(logError));
  // Preserve the existing factory API used by integrations.
  return {app, service, store: service};
}
