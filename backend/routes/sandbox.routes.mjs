import { Router } from 'express';
import multer from 'multer';
import { MAX_BYTES } from '../../shared/package.js';
import { createSandboxController } from '../controllers/sandbox.controller.mjs';

export function createSandboxRouter(service) {
  const router = Router();
  const controller = createSandboxController(service);
  const upload = multer({storage: multer.memoryStorage(), limits: {fileSize: MAX_BYTES, files: 1, fields: 6, fieldSize: 1024}});
  const receivePackage = upload.single('package');
  router.get('/sandboxes', controller.list);
  router.post('/packages/stage', receivePackage, controller.stage);
  // Compatibility for older clients: deploy still only stages files.
  router.post('/packages/deploy', receivePackage, controller.stage);
  router.delete('/sandboxes/:id', controller.remove);
  router.post('/sandboxes/:id/start', controller.start);
  router.post('/sandboxes/:id/stop', controller.stop);
  router.get('/sandboxes/:id/runtime', controller.runtime);
  return router;
}
