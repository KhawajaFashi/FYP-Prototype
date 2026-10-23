import {PackageError} from '../../shared/archive.mjs';
export function createPlanningController(service){return {
 async generate(req,res){if(Object.keys(req.query||{}).length)throw new PackageError('Custom planning query parameters are not accepted.',400,'PLANNING_SCOPE');res.json(await service.planning.generate(req.params.id,req.body));},
 async latest(req,res){res.json(await service.planning.latest(req.params.id));},
 async history(req,res){res.json({runs:await service.planning.history(req.params.id)});},
 async status(_req,res){res.json(await service.planning.status());}
};}
