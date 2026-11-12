import {createPlanningController} from '../controllers/planning.controller.mjs';
import {createKnowledgeController} from '../controllers/knowledge.controller.mjs';
import { Router } from 'express';
import {createDiscoveryController} from '../controllers/discovery.controller.mjs';
import multer from 'multer';
import { MAX_BYTES } from '../../shared/package.js';
import { createSandboxController } from '../controllers/sandbox.controller.mjs';
import {scenarios, stageScenario} from '../services/scenario.service.mjs';

export function createSandboxRouter(service) {
  const router = Router();
  const controller = createSandboxController(service);
  const discovery = createDiscoveryController(service);
  const knowledge = createKnowledgeController(service);
  const planning = createPlanningController(service);
  const upload = multer({storage: multer.memoryStorage(), limits: {fileSize: MAX_BYTES, files: 1, fields: 6, fieldSize: 1024}});
  const receivePackage = upload.single('package');
  router.get('/scenarios', (_req, res) => res.json({scenarios}));
  router.post('/scenarios/:id/stage', async (req, res) => {
    const result = await stageScenario(req.params.id, service);
    res.status(result.alreadyStaged ? 200 : 201).json({success: true, ...result});
  });
  router.get('/sandboxes', controller.list);
  router.post('/packages/stage', receivePackage, controller.stage);
  // Compatibility for older clients: deploy still only stages files.
  router.post('/packages/deploy', receivePackage, controller.stage);
  router.delete('/sandboxes/:id', controller.remove);
  router.post('/sandboxes/:id/start', controller.start);
  router.post('/sandboxes/:id/stop', controller.stop);
  router.get('/sandboxes/:id/runtime', controller.runtime);
  router.post('/sandboxes/:id/reset', controller.reset);
  router.get('/sandboxes/:id/logs', controller.logs);
  router.post('/sandboxes/:id/verify', controller.verify);
  router.post('/sandboxes/:id/discovery',discovery.run);
  router.get('/sandboxes/:id/discovery/latest',discovery.latest);
  router.get('/sandboxes/:id/discovery/history',discovery.history);
  router.post('/sandboxes/:id/knowledge',knowledge.build);
  router.get('/sandboxes/:id/knowledge/latest',knowledge.latest);
  router.get('/sandboxes/:id/knowledge/history',knowledge.history);
  router.post('/sandboxes/:id/analysis',knowledge.analyze);
  router.get('/sandboxes/:id/analysis/latest',knowledge.analysis);
  router.post('/sandboxes/:id/analysis/retrieve',knowledge.retrieve);
  router.get('/planner/status',planning.status);
  router.post('/sandboxes/:id/plans',planning.generate);
  router.get('/sandboxes/:id/plans/latest',planning.latest);
  router.get('/sandboxes/:id/plans/history',planning.history);
  return router;
}
